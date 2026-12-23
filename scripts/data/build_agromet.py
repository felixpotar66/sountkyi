"""Import a verified DMH ten-day bulletin. Requires pdfplumber."""
import io
import json
from pathlib import Path
import urllib.request
import pdfplumber

root = Path(__file__).resolve().parents[2] / 'apps/web/public/data/national'
url = 'https://www.moezala.gov.mm/sites/default/files/2026%2CAgromet%20Bulletin%20%20Dec(2)%20Website%20(E).pdf'
report = {'url':url,'source':'https://www.moezala.gov.mm/en/bulletin/136005',
          'from':'2026-12-11','through':'2026-12-20','zones':[]}
with pdfplumber.open(io.BytesIO(urllib.request.urlopen(url,timeout=40).read())) as doc:
    page = doc.pages[0]
    assert '2nd Dekad of December, 2026' in page.extract_text()
    header,units,*rows = page.extract_table()
    assert 'Rainfall' in header[2] and 'Humidity' in header[9] and 'Evapotranspiration' in header[11]
    for row in rows:
        label = ''.join(row[1].split())
        region = label.split('-')[-1].lower()
        rain = None if row[2]=='Trace' else int(row[2])
        report['zones'].append(dict(zone=label,region=region,rain_mm=rain,trace=row[2]=='Trace',
              rain_departure_pct=int(row[3]),rainy_days_max=int(row[4]),
              max_f=int(row[5]),min_f=int(row[7]),humidity_pct=int(row[9]),et_mm=int(row[11])))
assert len(rows)==20
assert {z['region'] for z in report['zones']} == {'naypyitaw'} | {
    r['id'] for r in json.loads((root/'predictions.json').read_bytes())['regions']}
(root/'agromet.json').write_text(json.dumps(report,indent=2),encoding='utf8')
