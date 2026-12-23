"""Import a dated Myanmar DMH Daily Water Level Forecast. Requires pdfplumber."""
import json
from pathlib import Path
import urllib.request
import io
import pdfplumber

url = 'https://www.moezala.gov.mm/sites/default/files/Daily%20Waterlevel%20Forecast(20-12-2026)-E_1.pdf'
source = 'https://www.moezala.gov.mm/en/forecast/136004'
out = Path(__file__).resolve().parents[2]/'apps/web/public/data/national/rivers.json'
# Station locations, not whole river basins. Fail on unknown stations.
stations = {
    'kachin':'Myitkyina|Bhamo|Shwegu|Moenyin|Moekaung',
    'sagaing':'Katha|Sagaing|Myinmu|Hkamti|Homalin|Phaung Pyin|Mawlaik|Kalewa|Minkin|Kani|Monywa|Kalay',
    'mandalay':'Thabeikkyin|Mandalay|Nyaung Oo|Shwesaryan|Myitnge',
    'magway':'Pakokku|Chauk|Minbu|Magway|Aunglan',
    'bago':'Pyay|Seiktha|Toungoo|Madauk|Shwegyin|Zaungtu|Bago',
    'ayeyarwady':'Hinthada|Zalun|Ngathaingchaung|Thabaung|Pathein|Maubin',
    'shan':'Hsipaw','kayin':'Hpa-an|Myawady','mon':'Bilin'
}
regions = {name:k for k,v in stations.items() for name in v.split('|')}
def number(s):
    return None if s in ('','-') else int(s.strip('*'))
rows=[]
with pdfplumber.open(io.BytesIO(urllib.request.urlopen(url,timeout=30).read())) as doc:
    assert '20-12-2026' in doc.pages[0].extract_text()
    for page in doc.pages:
        header,*table=page.extract_table()
        assert '12:30' in header[3] and 'Changes' in header[4] and 'Forecast' in header[5]
        for name,station,minimum,observed,change,forecast,_ in table:
            if name:
                river=name
            rows.append(dict(region=regions[station],river=river,station=station,
                             observed=number(observed), change=number(change), forecast=number(forecast),
                             minimum=number(minimum)))
assert len(rows)==45 and len(set((r['river'],r['station']) for r in rows))==len(rows)
out.write_text(json.dumps(dict(day='2026-12-20',url=url,source=source,stations=rows),indent=2),encoding='utf8')
