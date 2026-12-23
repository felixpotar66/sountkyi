"""API tests for the synchronous, single-model EarthNet service."""
from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from ml.earthnet import FEATURES, MODEL_ID, OUTPUTS

ROOT = Path(__file__).resolve().parents[3]
PREDICTIONS = json.loads((ROOT / "apps" / "web" / "public" / "data" / "national" / "predictions.json").read_text(encoding="utf-8"))
client = TestClient(app)


def test_health_identifies_the_real_checkpoint():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok" and data["service"] == "sountkyi-api"
    assert data["model_id"] == MODEL_ID
    assert data["parameters"] == 4969
    assert data["checkpoint_present"] is True
    assert data["checkpoint_sha256"] == PREDICTIONS["model"]["checkpoint_sha256"]
    assert data["system"]["runtime"] == "NumPy"


def test_model_registry_contains_one_shared_nine_task_model():
    response = client.get("/api/v1/models")
    assert response.status_code == 200
    data = response.json()
    assert data["earth_net"]["id"] == MODEL_ID
    assert len(data["earth_net"]["feature_names"]) == 21
    assert len(data["national"]["models"]) == 9
    assert {item["id"] for item in data["national"]["models"]} == {f"earthnet-{task}" for task in OUTPUTS}
    assert "flood" not in data
    assert data["inference"]["network_required"] is False


def test_live_inference_matches_cached_national_outputs():
    for row in [PREDICTIONS["regions"][0], PREDICTIONS["districts"][0]]:
        response = client.post("/api/v1/earthnet/infer", json={"features": row["model_input"]})
        assert response.status_code == 200
        data = response.json()
        assert data["model_id"] == MODEL_ID
        assert set(data["outputs"]) == set(OUTPUTS)
        assert set(data) == {"model_id", "outputs", "raw_outputs", "residual_outputs", "guarded_outputs", "elapsed_ms"}
        assert data["elapsed_ms"] >= 0
        json.dumps(data)
        for key, value in data["raw_outputs"].items():
            assert abs(value - row["model_trace"]["raw_outputs"][key]) <= 0.000051


def test_inference_rejects_missing_out_of_range_and_nonfinite_features():
    features = PREDICTIONS["regions"][0]["model_input"]
    invalid = [
        {key: value for key, value in features.items() if key != FEATURES[0]},
        {**features, "unexpected": 1},
        {**features, FEATURES[0]: "not-a-number"},
        {**features, "tmean30_c": 1000},
        {**features, "soil_sat": None},
    ]
    for payload in invalid:
        response = client.post("/api/v1/earthnet/infer", json={"features": payload})
        assert response.status_code == 422
        assert response.json()["code"] == "validation_error"
        assert {"code", "message", "details", "request_id"}.issubset(response.json())


def test_old_segmentation_job_and_chip_endpoints_are_not_exposed():
    assert client.post("/api/v1/jobs", json={}).status_code == 404
    assert client.get("/api/v1/eval-chips").status_code == 404


def test_investigation_data_remains_available():
    response = client.get("/api/v1/investigations")
    assert response.status_code == 200
    assert isinstance(response.json()["investigations"], list)
