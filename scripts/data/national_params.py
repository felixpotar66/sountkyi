"""Regional parameter sets for the SountKyi national prediction layer.

Values encode Myanmar's agricultural geography and hazard setting. They are the
fixed coefficients of the national models (see build_national.py for the formulas)
and are stated alongside every prediction in the UI method notes.

Sources of truth for the parameter magnitudes:
  - Cropland shares follow the FAO/MOAI cropping patterns by state (delta rice
    bowls, central dry-zone pulse belt, upland Shan maize, etc.).
  - Flood-prone fractions follow the riverine/delta geography (Ayeyarwady,
    Sittaung, Bago, Thanlwin, Chindwin, Ayeyarwady delta).
  - Slope classes follow the physiographic regions (western Rakhine ranges,
    Chin hills, Shan plateau, central basin, delta plain).
  - Coastal exposure follows the Bay of Bengal / Andaman cyclone climatology
    (Nargis 2008, Giri 2010, Mocha 2023 landfall corridors).
  - Fire-prone cover follows the central dry zone / deciduous dipterocarp belt.
"""
from __future__ import annotations

# Approximate surface traces used for seismic-hazard proximity (lon, lat).
SAGAING_FAULT = [
    (96.30, 27.55), (96.20, 26.60), (96.05, 25.65), (95.95, 24.70),
    (95.93, 23.90), (95.97, 23.05), (96.02, 22.25), (96.13, 21.60),
    (96.28, 20.90), (96.45, 20.20), (96.50, 19.50), (96.45, 18.80),
    (96.35, 18.20), (96.20, 17.60),
]
# Rakhine offshore subduction interface (approximate trace, seaward of Sittwe).
RAKHINE_SUBDUCTION = [
    (93.60, 21.80), (93.60, 20.90), (93.70, 20.00), (93.85, 19.10),
    (94.00, 18.30), (94.15, 17.50), (94.35, 16.80),
]
SEISMIC_ZONES = [
    {"id": "sagaing-fault", "name": "Sagaing Fault (right-lateral, ~1,200 km)", "trace": SAGAING_FAULT, "weight": 1.0, "e_decay_km": 55.0},
    {"id": "rakhine-subduction", "name": "Rakhine (Arakan) subduction interface", "trace": RAKHINE_SUBDUCTION, "weight": 0.8, "e_decay_km": 90.0},
]

# Historical cyclones affecting Myanmar (Bay of Bengal / Andaman corridors).
CYCLONE_HISTORY = [
    {"name": "Nargis", "date": "2008-05-02", "region": "ayeyarwady", "category": 4, "impact": "Ayeyarwady delta landfall — the country's most destructive cyclone on record."},
    {"name": "Giri", "date": "2010-10-22", "region": "rakhine", "category": 4, "impact": "Rakhine coast landfall near Gwa/Thandwe."},
    {"name": "Mahasen", "date": "2013-05-16", "region": "rakhine", "category": 1, "impact": "Rakhine coast brush; heavy rainfall."},
    {"name": "Komen", "date": "2015-07-30", "region": "rakhine", "category": 1, "impact": "Depression over Rakhine; historic floods in Rakhine, Chin, Sagaing, Magway."},
    {"name": "Mora", "date": "2017-05-31", "region": "rakhine", "category": 1, "impact": "Rakhine coast landfall near Sittwe."},
    {"name": "Amphan", "date": "2020-05-20", "region": "rakhine", "category": 1, "impact": "Bay of Bengal major cyclone; western Myanmar rainfall."},
    {"name": "Mocha", "date": "2023-05-14", "region": "rakhine", "category": 5, "impact": "Strongest cyclone to make landfall in Myanmar in a decade, near Sittwe."},
    {"name": "Remal", "date": "2024-05-26", "region": "rakhine", "category": 1, "impact": "Bay of Bengal cyclone; delta and Rakhine rainfall."},
]

# Per-region coefficients. cropland = share of land in cultivation; calendar
# lists (crop, months) windows; y_pot is the attainable yield (t/ha) under
# favourable water/thermal conditions for the main crop.
REGIONS: dict[str, dict] = {
    "ayeyarwady": {
        "cropland": 0.60, "flood_prone": 0.88, "slope": 0.08, "coastal": 0.95, "fire_prone": 0.15,
        "main_crop": "Monsoon paddy", "second_crop": "Summer paddy",
        "y_pot": 5.0, "calendar": {"monsoon_paddy": (6, 11), "summer_paddy": (12, 4)},
        "double_crop": True,
    },
    "bago": {
        "cropland": 0.48, "flood_prone": 0.72, "slope": 0.15, "coastal": 0.45, "fire_prone": 0.30,
        "main_crop": "Monsoon paddy", "second_crop": "Summer paddy",
        "y_pot": 4.6, "calendar": {"monsoon_paddy": (6, 11), "summer_paddy": (1, 4)},
        "double_crop": True,
    },
    "chin": {
        "cropland": 0.05, "flood_prone": 0.10, "slope": 0.90, "coastal": 0.0, "fire_prone": 0.35,
        "main_crop": "Upland maize & millet", "second_crop": "Shifting cultivation",
        "y_pot": 1.8, "calendar": {"upland_maize": (4, 9)},
        "double_crop": False,
    },
    "kachin": {
        "cropland": 0.07, "flood_prone": 0.18, "slope": 0.62, "coastal": 0.0, "fire_prone": 0.15,
        "main_crop": "Monsoon paddy", "second_crop": "Sugarcane",
        "y_pot": 4.0, "calendar": {"monsoon_paddy": (6, 11)},
        "double_crop": False,
    },
    "kayah": {
        "cropland": 0.11, "flood_prone": 0.08, "slope": 0.52, "coastal": 0.0, "fire_prone": 0.55,
        "main_crop": "Upland paddy & maize", "second_crop": "Sesame",
        "y_pot": 3.0, "calendar": {"upland_maize": (5, 10)},
        "double_crop": False,
    },
    "kayin": {
        "cropland": 0.18, "flood_prone": 0.45, "slope": 0.55, "coastal": 0.20, "fire_prone": 0.30,
        "main_crop": "Monsoon paddy", "second_crop": "Upland maize",
        "y_pot": 3.8, "calendar": {"monsoon_paddy": (6, 11)},
        "double_crop": False,
    },
    "magway": {
        "cropland": 0.36, "flood_prone": 0.14, "slope": 0.22, "coastal": 0.0, "fire_prone": 0.82,
        "main_crop": "Monsoon paddy", "second_crop": "Pulses, sesame & groundnut (dry season)",
        "y_pot": 3.6, "calendar": {"monsoon_paddy": (6, 11), "pulses_sesame": (11, 3)},
        "double_crop": True,
    },
    "mandalay": {
        "cropland": 0.42, "flood_prone": 0.28, "slope": 0.25, "coastal": 0.0, "fire_prone": 0.72,
        "main_crop": "Monsoon paddy", "second_crop": "Pulses & sesame (dry season)",
        "y_pot": 4.1, "calendar": {"monsoon_paddy": (6, 11), "pulses_sesame": (11, 3)},
        "double_crop": True,
    },
    "mon": {
        "cropland": 0.44, "flood_prone": 0.55, "slope": 0.30, "coastal": 0.75, "fire_prone": 0.18,
        "main_crop": "Monsoon paddy", "second_crop": "Rubber & orchards",
        "y_pot": 4.5, "calendar": {"monsoon_paddy": (6, 11)},
        "double_crop": False,
    },
    "rakhine": {
        "cropland": 0.30, "flood_prone": 0.38, "slope": 0.70, "coastal": 0.90, "fire_prone": 0.50,
        "main_crop": "Monsoon paddy", "second_crop": "Upland maize",
        "y_pot": 3.7, "calendar": {"monsoon_paddy": (6, 11)},
        "double_crop": False,
    },
    "sagaing": {
        "cropland": 0.34, "flood_prone": 0.30, "slope": 0.35, "coastal": 0.0, "fire_prone": 0.76,
        "main_crop": "Monsoon paddy", "second_crop": "Pulses & sesame (dry season)",
        "y_pot": 3.8, "calendar": {"monsoon_paddy": (6, 11), "pulses_sesame": (11, 3)},
        "double_crop": True,
    },
    "shan": {
        "cropland": 0.22, "flood_prone": 0.12, "slope": 0.65, "coastal": 0.0, "fire_prone": 0.60,
        "main_crop": "Maize", "second_crop": "Upland paddy & garlic",
        "y_pot": 5.2, "calendar": {"maize": (4, 9), "upland_paddy": (6, 11)},
        "double_crop": False,
    },
    "tanintharyi": {
        "cropland": 0.12, "flood_prone": 0.20, "slope": 0.45, "coastal": 0.85, "fire_prone": 0.12,
        "main_crop": "Monsoon paddy", "second_crop": "Rubber, oil palm & orchards",
        "y_pot": 3.4, "calendar": {"monsoon_paddy": (6, 11)},
        "double_crop": False,
    },
    "yangon": {
        "cropland": 0.52, "flood_prone": 0.66, "slope": 0.10, "coastal": 0.80, "fire_prone": 0.20,
        "main_crop": "Monsoon paddy", "second_crop": "Summer paddy & vegetables",
        "y_pot": 4.7, "calendar": {"monsoon_paddy": (6, 11), "summer_paddy": (12, 4)},
        "double_crop": True,
    },
}

# Attainable dry-season yields for the secondary crop used in the annual
# production integral (t/ha under favourable conditions).
SECOND_CROP_Y_POT = {
    "Summer paddy": 4.4,
    "Pulses, sesame & groundnut (dry season)": 1.4,
    "Pulses & sesame (dry season)": 1.5,
    "Upland maize": 2.6,
    "Sugarcane": 45.0,
    "Rubber & orchards": None,
    "Rubber, oil palm & orchards": None,
    "Shifting cultivation": None,
    "Upland paddy & garlic": 2.2,
    "Sesame": 0.9,
    "Summer paddy & vegetables": 4.0,
}
