"""SountKyi EarthNet reference functions and portable NumPy inference."""
from __future__ import annotations

import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any, Iterable

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ARTIFACT_PATH = Path(
    os.environ.get("SOUNTKYI_EARTHNET_ARTIFACT")
    or ROOT / "apps" / "web" / "public" / "data" / "earthnet.json"
)
MODEL_ID = "sountkyi-earthnet-v1"
MODEL_NAME = "SountKyi EarthNet v1"
FEATURE_SPECS = [
    ("rain30_pct", "30-day rainfall percentile", 0.0, 100.0),
    ("rain90_pct", "90-day rainfall percentile", 0.0, 100.0),
    ("api_pct", "Soil-moisture proxy percentile", 0.0, 100.0),
    ("soil_sat", "Antecedent soil saturation", 0.0, 1.0),
    ("tmean30_c", "30-day mean temperature (°C)", 5.0, 40.0),
    ("dry30_share", "Dry-day share (30 days)", 0.0, 1.0),
    ("humid30_share", "Humid-day share, normalised to 18 days", 0.0, 1.0),
    ("hot30_share", "Hot-day share, normalised to 15 days", 0.0, 1.0),
    ("et0_deficit", "90-day ET0 water-balance deficit", 0.0, 1.0),
    ("flood_prone", "Flood-prone geography", 0.0, 1.0),
    ("slope", "Terrain slope class", 0.0, 1.0),
    ("coastal", "Coastal cyclone exposure", 0.0, 1.0),
    ("fire_prone", "Fire-prone land cover", 0.0, 1.0),
    ("cyclone_season", "Bay of Bengal seasonality", 0.0, 1.0),
    ("fire_detect_norm", "VIIRS active-fire density", 0.0, 1.0),
    ("fault_proximity", "Seismic fault-zone proximity", 0.0, 1.0),
    ("catalog_density", "USGS catalogue density", 0.0, 1.0),
    ("y_pot", "Attainable main-crop yield (t/ha)", 1.0, 6.0),
    ("calendar_factor", "Crop-calendar greenness", 0.0, 1.0),
    ("landslide_gate", "Terrain response factor", 0.4, 1.0),
    ("cyclone_gate", "Coastal response factor", 0.15, 1.0),
]
FEATURES = [row[0] for row in FEATURE_SPECS]
OUTPUTS = ["cci", "flood", "drought", "cyclone", "earthquake", "wildfire", "landslide", "pest", "yield_t_ha"]
OUTPUT_SCALES = np.array([100.0] * 8 + [6.0], dtype=np.float32)
GUARD_TOLERANCE = dict(zip(OUTPUTS, [1.0] * 8 + [0.05]))


def clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, value))


def reference_scores(f: dict[str, float]) -> dict[str, float]:
    temp_suit = clamp(1.0 - abs(f["tmean30_c"] - 26.5) / 12.0)
    temp_favor = clamp(1.0 - abs(f["tmean30_c"] - 27.0) / 6.0)
    cci = clamp(0.5 * f["api_pct"] + 0.3 * f["rain90_pct"] + 20.0 * temp_suit, 0.0, 100.0)
    pest = clamp(100.0 * (0.40 * temp_favor + 0.35 * f["humid30_share"] + 0.25 * (1.0 - cci / 100.0)), 0.0, 100.0)
    cyclone_gate = f["cyclone_gate"]
    landslide_gate = f["landslide_gate"]
    if f["fire_detect_norm"] > 0:
        wildfire = 100.0 * (0.35 * f["dry30_share"] + 0.35 * f["fire_prone"] + 0.15 * f["hot30_share"] + 0.15 * f["fire_detect_norm"])
    else:
        wildfire = 100.0 * (0.40 * f["dry30_share"] + 0.40 * f["fire_prone"] + 0.20 * f["hot30_share"])
    return {
        "cci": cci,
        "flood": clamp(0.40 * f["rain30_pct"] + 36.0 * f["flood_prone"] + 24.0 * f["soil_sat"], 0.0, 100.0),
        "drought": clamp(50.0 * (1.0 - f["rain90_pct"] / 100.0) + 30.0 * f["dry30_share"] + 20.0 * f["et0_deficit"], 0.0, 100.0),
        "cyclone": clamp(100.0 * (0.70 * f["coastal"] + 0.30 * f["cyclone_season"]), 0.0, 100.0) * cyclone_gate,
        "earthquake": clamp(55.0 * f["fault_proximity"] + 45.0 * f["catalog_density"], 0.0, 100.0),
        "wildfire": clamp(wildfire, 0.0, 100.0),
        "landslide": clamp(100.0 * (0.60 * f["rain30_pct"] / 100.0 + 0.40 * f["slope"]) * landslide_gate, 0.0, 100.0),
        "pest": pest,
        "yield_t_ha": f["y_pot"] * (0.30 + 0.70 * cci / 100.0) * (0.88 + 0.12 * temp_suit) * (1.0 - 0.22 * pest / 100.0),
    }


def feature_matrix(rows: Iterable[dict[str, float]], features: list[str] | None = None) -> np.ndarray:
    names = features or FEATURES
    return np.asarray([[float(row[key]) for key in names] for row in rows], dtype=np.float32)


def target_matrix(rows: Iterable[dict[str, float]]) -> np.ndarray:
    return np.asarray([[reference_scores(row)[key] / scale for key, scale in zip(OUTPUTS, OUTPUT_SCALES)] for row in rows], dtype=np.float32)


def raw_inference(matrix: np.ndarray, artifact: dict[str, Any]) -> tuple[np.ndarray, list[np.ndarray]]:
    if matrix.ndim == 1:
        matrix = matrix.reshape(1, -1)
    if matrix.shape[1] != len(artifact["feature_names"]):
        raise ValueError(f"Expected {len(artifact['feature_names'])} EarthNet features, got {matrix.shape[1]}")
    if not np.isfinite(matrix).all():
        raise ValueError("EarthNet inputs must be finite numbers")
    mean = np.asarray(artifact["normalization"]["mean"], dtype=np.float32)
    std = np.asarray(artifact["normalization"]["std"], dtype=np.float32)
    activations = [np.clip((matrix - mean) / std, -8.0, 8.0)]
    x = activations[0]
    for index, layer in enumerate(artifact["layers"]):
        weights = np.asarray(layer["weights"], dtype=np.float32)
        bias = np.asarray(layer["bias"], dtype=np.float32)
        x = x @ weights.T + bias
        if index < len(artifact["layers"]) - 1:
            x = x / (1.0 + np.exp(-np.clip(x, -30.0, 30.0)))
        activations.append(x)
    return np.clip(x, 0.0, 1.0), activations


def infer_matrix(matrix: np.ndarray, artifact: dict[str, Any]) -> dict[str, Any]:
    normalized, activations = raw_inference(matrix, artifact)
    raw = normalized * OUTPUT_SCALES
    reference = np.asarray([[reference_scores(dict(zip(artifact["feature_names"], map(float, row))))[key] for key in OUTPUTS] for row in matrix], dtype=np.float32)
    tolerance = np.asarray([artifact["guard"]["tolerance"][key] for key in OUTPUTS], dtype=np.float32)
    scores = reference + np.clip(raw - reference, -tolerance, tolerance)
    return {
        "raw": raw,
        "reference": reference,
        "scores": scores,
        "residual": raw - reference,
        "guarded": np.abs(raw - reference) > tolerance + 1e-6,
        "activations": activations,
    }


@lru_cache(maxsize=1)
def load_artifact() -> dict[str, Any]:
    return json.loads(ARTIFACT_PATH.read_text(encoding="utf-8"))


def infer_earthnet(features: dict[str, float]) -> dict[str, Any]:
    artifact = load_artifact()
    result = infer_matrix(feature_matrix([features], artifact["feature_names"]), artifact)
    scalar = {key: value[0] for key, value in result.items() if key != "activations"}
    return {
        **scalar,
        "outputs": {key: float(result["scores"][0, i]) for i, key in enumerate(OUTPUTS)},
        "raw_outputs": {key: float(result["raw"][0, i]) for i, key in enumerate(OUTPUTS)},
        "residual_outputs": {key: float(result["residual"][0, i]) for i, key in enumerate(OUTPUTS)},
        "guarded_outputs": [key for i, key in enumerate(OUTPUTS) if result["guarded"][0, i]],
        "activations": [row[0].tolist() for row in result["activations"]],
        "model_id": artifact["model"]["id"],
    }
