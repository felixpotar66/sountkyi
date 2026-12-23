"""Validated requests and serializable responses for local EarthNet inference."""
from __future__ import annotations

import math

from pydantic import BaseModel, field_validator

from ml.earthnet import FEATURE_SPECS, FEATURES, OUTPUTS


class EarthNetRequest(BaseModel):
    features: dict[str, float]

    @field_validator("features")
    @classmethod
    def validate_features(cls, values: dict[str, float]) -> dict[str, float]:
        missing = sorted(set(FEATURES) - values.keys())
        extra = sorted(values.keys() - set(FEATURES))
        if missing or extra:
            raise ValueError(f"EarthNet requires exactly 21 features; missing={missing}, unexpected={extra}")
        for key, _label, minimum, maximum in FEATURE_SPECS:
            value = values[key]
            if not math.isfinite(value):
                raise ValueError(f"{key} must be finite")
            if not minimum <= value <= maximum:
                raise ValueError(f"{key} must be between {minimum} and {maximum}")
        return values


class EarthNetPrediction(BaseModel):
    model_id: str
    outputs: dict[str, float]
    raw_outputs: dict[str, float]
    residual_outputs: dict[str, float]
    guarded_outputs: list[str]
    elapsed_ms: float

    @field_validator("outputs", "raw_outputs", "residual_outputs")
    @classmethod
    def validate_outputs(cls, values: dict[str, float]) -> dict[str, float]:
        if set(values) != set(OUTPUTS) or not all(math.isfinite(value) for value in values.values()):
            raise ValueError("EarthNet must return nine finite task outputs")
        return values
