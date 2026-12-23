"""EarthNet artifact, learned-forward-pass, guard and national parity tests."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import pytest

from ml.earthnet import (
    ARTIFACT_PATH,
    FEATURES,
    FEATURE_SPECS,
    GUARD_TOLERANCE,
    MODEL_ID,
    OUTPUTS,
    feature_matrix,
    infer_earthnet,
    infer_matrix,
    load_artifact,
    reference_scores,
)
from ml.train_earthnet import collect_data, evaluate

ROOT = Path(__file__).resolve().parents[3]
PUBLIC = ROOT / "apps" / "web" / "public" / "data"
PREDICTIONS = json.loads((PUBLIC / "national" / "predictions.json").read_text(encoding="utf-8"))
MODELS = json.loads((PUBLIC / "models.json").read_text(encoding="utf-8"))
METRICS = json.loads((ROOT / "ml" / "evaluation" / "earthnet_metrics.json").read_text(encoding="utf-8"))


def test_artifact_shapes_parameter_count_and_checksum():
    artifact = load_artifact()
    assert artifact["model"]["id"] == MODEL_ID
    assert artifact["feature_names"] == FEATURES
    assert artifact["outputs"] == OUTPUTS
    assert len(artifact["normalization"]["mean"]) == len(artifact["normalization"]["std"]) == 21
    assert [(len(layer["bias"]), len(layer["weights"][0])) for layer in artifact["layers"]] == [(64, 21), (48, 64), (9, 48)]
    parameters = sum(len(layer["weights"]) * len(layer["weights"][0]) + len(layer["bias"]) for layer in artifact["layers"])
    assert parameters == artifact["model"]["params"] == 4969
    checksum = hashlib.sha256(ARTIFACT_PATH.read_bytes()).hexdigest()
    assert checksum == METRICS["checkpoint_sha256"] == MODELS["earth_net"]["checkpoint_sha256"]
    assert checksum == PREDICTIONS["model"]["checkpoint_sha256"]


def test_forward_pass_is_finite_and_returns_serializable_task_outputs():
    artifact = load_artifact()
    features = PREDICTIONS["regions"][0]["model_input"]
    matrix = feature_matrix([features])
    result = infer_matrix(matrix, artifact)
    assert result["scores"].shape == (1, 9)
    assert np.isfinite(result["scores"]).all()
    assert [values.shape[1] for values in result["activations"]] == [21, 64, 48, 9]
    scalar = infer_earthnet(features)
    assert set(scalar["outputs"]) == set(OUTPUTS)
    assert scalar["model_id"] == MODEL_ID
    json.dumps({key: scalar[key] for key in ["model_id", "outputs", "raw_outputs", "residual_outputs", "guarded_outputs"]})
    with pytest.raises(ValueError, match="finite"):
        infer_matrix(np.full((1, 21), np.nan), artifact)


def test_domain_guard_bounds_every_task_even_for_extreme_inputs():
    features = {key: (low if index % 2 else high) for index, (key, _label, low, high) in enumerate(FEATURE_SPECS)}
    inference = infer_earthnet(features)
    reference = reference_scores(features)
    assert inference["guarded_outputs"]
    for key in OUTPUTS:
        assert abs(inference["outputs"][key] - reference[key]) <= GUARD_TOLERANCE[key] + 1e-5


def test_python_and_cached_scores_agree_for_all_88_locations():
    for row in PREDICTIONS["regions"] + PREDICTIONS["districts"]:
        result = infer_earthnet(row["model_input"])
        assert len(row["model_input"]) == 21
        assert row["model_trace"]["id"] == MODEL_ID
        if "region_id" in row:
            published = {**row["hazard"], "cci": row["crop"]["cci"], "pest": row["pest"], "yield_t_ha": row["yield"]["t_per_ha"]}
        else:
            published = {key: value["score"] for key, value in row["hazard"].items()}
            published.update({"cci": row["crop"]["cci"], "pest": row["pest"]["score"], "yield_t_ha": row["yield"]["t_per_ha"]})
        for key in OUTPUTS:
            assert result["raw_outputs"][key] == pytest.approx(row["model_trace"]["raw_outputs"][key], abs=0.000051)
            assert result["outputs"][key] == pytest.approx(published[key], abs=0.0051 if key == "yield_t_ha" else 0.0501)


def test_recorded_spatial_holdout_metrics_recompute_from_real_cached_inputs():
    groups, latest_rows = collect_data()
    assert {key: len(rows) for key, rows in groups.items()} == {"train": 2541, "validation": 378, "test": 831}
    assert len(latest_rows) == 88
    assert evaluate(groups["test"], load_artifact()) == METRICS["test"]
    assert evaluate(latest_rows, load_artifact()) == METRICS["latest_snapshot"]
    assert METRICS["test"]["score_mae"] < 1.0
    assert METRICS["test"]["yield_mae_t_per_ha"] < 0.05
    assert all(item["r2"] > 0.998 for item in METRICS["test"]["outputs"].values())


def test_national_batch_and_recorded_speed_metadata():
    _groups, latest_rows = collect_data()
    result = infer_matrix(feature_matrix(latest_rows), load_artifact())
    assert result["scores"].shape == (88, 9)
    assert np.isfinite(result["scores"]).all()
    benchmark = MODELS["earth_net"]["benchmark"]
    assert benchmark["locations_per_batch"] == 88
    assert benchmark["iterations"] == 201
    assert 0 < benchmark["median_ms"] <= benchmark["p95_ms"] < 1000
