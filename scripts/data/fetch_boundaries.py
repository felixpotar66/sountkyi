"""Prepare simplified Myanmar administrative boundaries for the web app.

Source: geoBoundaries gbOpen MMR ADM0/ADM1/ADM2 (simplified), CC-BY 4.0.
Raw files are cached in data/cache/geoboundaries (downloaded from GitHub).
"""
from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path

from shapely.geometry import mapping, shape
from shapely.ops import transform

from common import DATA_CACHE, PUBLIC_DATA, ROOT, log, write_json

RAW_DIR = DATA_CACHE / "geoboundaries"
OUT_DIR = PUBLIC_DATA / "national"

NAME_FIX = {"Saigang": "Sagaing", "Tanitharyi": "Tanintharyi"}

NAME_MY = {
    "Ayeyarwady": "ဧရာဝတီ",
    "Bago": "ပဲခူး",
    "Chin": "ချင်း",
    "Kachin": "ကချင်",
    "Kayah": "ကယား",
    "Kayin": "ကရင်",
    "Magway": "မကွေး",
    "Mandalay": "မန္တလေး",
    "Mon": "မွန်",
    "Rakhine": "ရခိုင်",
    "Sagaing": "စစ်ကိုင်း",
    "Shan": "ရှမ်း",
    "Tanintharyi": "တနင်္သာရီ",
    "Yangon": "ရန်ကုန်",
    "Nay Pyi Taw": "နေပြည်တော်",
}


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def round_coords(obj, ndigits: int = 4):
    if isinstance(obj, float):
        return round(obj, ndigits)
    if isinstance(obj, (list, tuple)):
        return [round_coords(v, ndigits) for v in obj]
    if isinstance(obj, dict):
        return {k: round_coords(v, ndigits) for k, v in obj.items()}
    return obj


def rd(lon: float, lat: float):
    return (round(lon, 4), round(lat, 4))


def simplify_geom(geom, tolerance: float, ndigits: int = 4):
    simplified = geom.simplify(tolerance, preserve_topology=True)
    if simplified.is_empty:
        simplified = geom
    m = mapping(simplified)
    return round_coords(m, ndigits)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    meta = {
        "source": "geoBoundaries gbOpen (www.geoboundaries.org)",
        "license": "CC-BY 4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "url": "https://github.com/wmgeolab/geoBoundaries/tree/main/releaseData/gbOpen/MMR",
        "retrieved_at": date.today().isoformat(),
        "note": (
            "Simplified for web display. Region names normalised (Saigang→Sagaing, Tanitharyi→Tanintharyi). "
            "The geoBoundaries MMR ADM1 layer represents 14 states/regions; Nay Pyi Taw Union Territory is not a separate polygon."
        ),
    }

    # ---- ADM0 ------------------------------------------------------------
    adm0_raw = json.loads((RAW_DIR / "MMR-ADM0.geojson").read_text())
    f0 = adm0_raw["features"][0]
    g0 = shape(f0["geometry"])
    adm0 = {
        "type": "FeatureCollection",
        "_meta": meta,
        "features": [
            {
                "type": "Feature",
                "id": "mm",
                "properties": {"id": "mm", "name": "Myanmar", "name_my": "မြန်မာ"},
                "geometry": simplify_geom(g0, 0.012, 3),
            }
        ],
    }
    write_json(OUT_DIR / "myanmar-outline.geojson", adm0)
    log(f"ADM0: {len(json.dumps(adm0)) / 1024:.0f} KB")

    # ---- ADM1 ------------------------------------------------------------
    raw1 = json.loads((RAW_DIR / "MMR-ADM1.geojson").read_text())
    feats1 = []
    for i, f in enumerate(raw1["features"]):
        name = NAME_FIX.get(f["properties"]["shapeName"], f["properties"]["shapeName"])
        g = shape(f["geometry"])
        # representative label point: centroid of largest polygon part
        parts = list(g.geoms) if g.geom_type == "MultiPolygon" else [g]
        largest = max(parts, key=lambda p: p.area)
        c = largest.representative_point()
        feats1.append(
            {
                "type": "Feature",
                "id": slugify(name),
                "properties": {
                    "id": slugify(name),
                    "name": name,
                    "name_my": NAME_MY.get(name, ""),
                    "label": rd(c.x, c.y),
                    "shape_id": f["properties"].get("shapeID", ""),
                    "order": i,
                },
                "geometry": simplify_geom(g, 0.008, 4),
            }
        )
    feats1.sort(key=lambda x: x["properties"]["name"])
    adm1 = {"type": "FeatureCollection", "_meta": meta, "features": feats1}
    write_json(OUT_DIR / "myanmar-regions.geojson", adm1)
    log(f"ADM1: {len(feats1)} features, {len(json.dumps(adm1)) / 1024:.0f} KB")

    # ---- ADM2 (districts) ------------------------------------------------
    raw2 = json.loads((RAW_DIR / "MMR-ADM2.geojson").read_text())
    feats2 = []
    for f in raw2["features"]:
        name = f["properties"]["shapeName"]
        g = shape(f["geometry"])
        c = g.representative_point()
        feats2.append(
            {
                "type": "Feature",
                "id": slugify(name) + "-" + str(len(feats2)),
                "properties": {
                    "id": slugify(name) + "-" + str(len(feats2)),
                    "name": name,
                    "label": rd(c.x, c.y),
                },
                "geometry": simplify_geom(g, 0.01, 3),
            }
        )
    adm2 = {"type": "FeatureCollection", "_meta": meta, "features": feats2}
    write_json(OUT_DIR / "myanmar-districts.geojson", adm2)
    log(f"ADM2: {len(feats2)} features, {len(json.dumps(adm2)) / 1024:.0f} KB")

    # quick country summary for later use
    write_json(
        PUBLIC_DATA / "national" / "regions-index.json",
        {
            "generated_at": date.today().isoformat(),
            "regions": [
                {
                    "id": f["properties"]["id"],
                    "name": f["properties"]["name"],
                    "name_my": f["properties"]["name_my"],
                    "label": f["properties"]["label"],
                }
                for f in feats1
            ],
        },
    )
    log("boundaries written to " + str(OUT_DIR.relative_to(ROOT)))


if __name__ == "__main__":
    main()
