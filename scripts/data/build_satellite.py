"""Build the offline VIIRS comparison pack. Run with Python 3 and Pillow."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from io import BytesIO
import json
from pathlib import Path
import urllib.request
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2] / 'apps/web/public/data/national'
OUT = ROOT / 'viirs'
OUT.mkdir(exist_ok=True)
base = 'https://gibs.earthdata.nasa.gov'
width, height = 1000, 2000
layers = {'ndvi': 'VIIRS_NOAA20_L3_NDVI_Monthly', 'flood': 'VIIRS_Combined_Flood_3-Day'}
anchor = date.fromisoformat(json.loads((ROOT/'predictions.json').read_bytes())['anchor_date'])
layers['cover'] = 'MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual'
dates = [(anchor - timedelta(days=n)).isoformat() for n in (4, 36, 100, 112, 152)]
months = []
cursor = anchor.replace(day=1)
for _ in range(36):
    cursor = (cursor-timedelta(days=1)).replace(day=1)
    months.append(cursor.isoformat())
CACHE = ROOT.parents[4]/'data/cache/national/gibs'
CACHE.mkdir(parents=True,exist_ok=True)
features = json.loads((ROOT/'myanmar-districts.geojson').read_bytes())['features']
mask = Image.new('L', (width, height))
ids = [None]
for i, f in enumerate(features, start=1):
    ids.append(f['properties']['id'])
    g = f['geometry']
    area = Image.new('1', mask.size)
    for poly in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates']):
        for j, ring in enumerate(poly):
            ImageDraw.Draw(area).polygon([((x-92)*width/10,(29-y)*height/20) for x,y in ring], fill=int(j==0))
    mask.paste(i, mask=area)
assert all(mask.histogram()[1:len(ids)])

def palette(product):
    url = base + '/colormaps/v1.3/MODIS_' + product + '.xml'
    xml = ET.fromstring(urllib.request.urlopen(url, timeout=30).read())
    colors = {}
    for e in xml.iter('ColorMapEntry'):
        if e.get('transparent')!='false':
            continue
        if product == 'L3_NDVI':
            a,b = map(float,e.get('value')[1:-1].split(','))
            colors[e.get('rgb')] = round((a+b)/2,5)
        else:
            colors[e.get('rgb')] = int(e.get('sourceValue'))
    return colors

def fetch(task):
    kind, day = task
    url = (base+'/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0'
           f'&LAYERS={layers[kind]}&CRS=EPSG:4326&BBOX=9,92,29,102&WIDTH={width}&HEIGHT={height}'
           f'&FORMAT=image/png&TRANSPARENT=TRUE&TIME={day}')
    path = CACHE / f'{layers[kind]}-{day}.png'
    if not path.exists():
        for attempt in range(6):
            try:
                data = urllib.request.urlopen(url, timeout=40).read()
                Image.open(BytesIO(data)).verify()
                break
            except Exception:
                if attempt==5:
                    raise
        assert data.startswith(b'\x89PNG')
        path.write_bytes(data)
    data = path.read_bytes()
    im = Image.open(BytesIO(data)).convert('RGBA')
    assert im.size == mask.size and im.getbbox()
    print(kind, day, len(data))
    return (f'{kind}-{day}.png',data)

meta = dict(ids=ids, layers=layers, dates=dates, months=months, ndvi=palette('L3_NDVI'), flood=palette('Flood'))
assert len(meta['ndvi'])>100 and set(meta['flood'].values())=={1,2,3,255}
cover_day = '2024-01-01'
tasks = [('cover',cover_day)] + [('flood',d) for d in dates] + [('ndvi',d) for d in months]
with ThreadPoolExecutor(3) as pool:
    files = dict(pool.map(fetch,tasks))

# Area-weighted cropland NDVI time series by district. Match NASA's
# IGBP Croplands class only, excluding mixed natural vegetation mosaics.
def colors(data):
    arr = np.array(Image.open(BytesIO(data)).convert('RGB'),dtype=np.int32)
    return (arr[:,:,0]<<16)+(arr[:,:,1]<<8)+arr[:,:,2]

def rgb(s):
    return int.from_bytes(bytes(map(int,s.split(','))), 'big')

lookup = np.full(1<<24,np.nan,dtype=np.float32)
for color,val in meta['ndvi'].items():
    lookup[rgb(color)] = val
meta['cover'] = cover_day
meta['series'] = []
crop = (colors(files['cover-'+cover_day+'.png'])==rgb('250,239,115')) & (np.array(mask)>0)
assert crop.any()
idx = np.array(mask)[crop]
weights = np.cos(np.deg2rad(29-(np.nonzero(crop)[0]+0.5)*20/height))
for day in months:
    values = lookup[colors(files['ndvi-'+day+'.png'])[crop]]
    good = np.isfinite(values)
    sums = np.bincount(idx[good], weights=weights[good]*values[good],minlength=len(ids))
    counts = np.bincount(idx[good],weights=weights[good],minlength=len(ids))
    meta['series'].append([[round(a,4),round(b,4)] for a,b in zip(sums,counts)])

# Paired flood sample areas for the analyst. Use the same footprint, class
# colours and spherical formula as the interactive date comparison.
def flood_class(day):
    grid = colors(files['flood-'+day+'.png'])
    result = np.zeros_like(grid)
    for code, value in meta['flood'].items():
        result[grid==rgb(code)]=value
    return result

pre,post = flood_class(dates[1]),flood_class(dates[0])
valid = (pre!=255)&(post!=255)
new = valid & (post>0) & (pre==0)
latitude = np.deg2rad(29-np.arange(height+1)*.01)
ha = np.broadcast_to((-np.diff(np.sin(latitude))*6371008.8**2*np.deg2rad(.01)/10000)[:,None],crop.shape)
def areas(condition):
    return np.bincount(np.array(mask)[condition],weights=ha[condition],minlength=len(ids)).round(3).tolist()
meta['water'] = dict(paired_ha=areas(valid),new_water_ha=areas(new),
                    persistent_ha=areas(valid&(pre>0)&(post>0)),
                    receded_ha=areas(valid&(pre>0)&(post==0)),new_water_on_cropland_ha=areas(new&crop))
for name, data in files.items():
    if not name.startswith('ndvi') or name[5:15] in [months[i] for i in [0,2,8,12,14,20,24,26,32]]:
        (OUT/name).write_bytes(data)
mask.save(OUT/'mask.png')
(OUT/'index.json').write_text(json.dumps(meta,separators=(',',':')),encoding='utf8')
