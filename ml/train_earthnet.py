"""Train and export the single SountKyi EarthNet multi-task model."""
from __future__ import annotations

import copy
import json
import math
import platform
import sys
import time
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import torch
from torch import nn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts" / "data"))
sys.path.insert(0, str(ROOT))

from build_national import DailySeries, haversine_km, prediction_inputs
from common import PUBLIC_DATA, read_json, sha256_file, write_json
from ml.earthnet import (
    ARTIFACT_PATH,
    FEATURE_SPECS,
    FEATURES,
    GUARD_TOLERANCE,
    MODEL_ID,
    MODEL_NAME,
    OUTPUTS,
    OUTPUT_SCALES,
    feature_matrix,
    infer_matrix,
    reference_scores,
    target_matrix,
)
from national_params import REGIONS

SEED = 42
TEST_REGIONS = ["chin", "mandalay", "rakhine"]
VALIDATION_REGIONS = ["kayah", "mon"]
CACHE = ROOT / "data" / "cache" / "national"
METRICS_PATH = ROOT / "ml" / "evaluation" / "earthnet_metrics.json"
TS_PATH = ROOT / "apps" / "web" / "lib" / "ai" / "earthnet-weights.ts"


def monthly_samples(series: dict[str, Any], location_id: str, region_id: str, p: dict[str, Any], quakes: list[dict], latest: date) -> tuple[list[dict[str, float]], dict[str, float]]:
    times = series["time"]
    last_day = date.fromisoformat(times[-1])
    samples: list[dict[str, float]] = []
    latest_features: dict[str, float] = {}
    first = date.fromisoformat(times[0])
    for index, iso_day in enumerate(times):
        current = date.fromisoformat(iso_day)
        if index < 100 or current.day != 15:
            continue
        if current < date(first.year + (first.month // 12), first.month % 12 + 1, 1):
            continue
        if current >= latest:
            continue
        subset = {key: values[: index + 1] for key, values in series.items() if isinstance(values, list)}
        params = dict(p)
        historical_quakes = [q for q in quakes if q.get("time_ms", 0) <= (current - date(1970, 1, 1)).days * 86400000]
        inputs = prediction_inputs(DailySeries(subset), params, current, historical_quakes, 0)
        row = {key: float(inputs[key]) for key in FEATURES}
        row.update({"location_id": location_id, "region_id": region_id, "anchor": current.isoformat()})
        samples.append(row)
    inputs = prediction_inputs(DailySeries(series), p, last_day, quakes, 0)
    latest_features = {key: float(inputs[key]) for key in FEATURES}
    latest_features.update({"location_id": location_id, "region_id": region_id, "anchor": last_day.isoformat()})
    return samples, latest_features


def collect_data() -> tuple[dict[str, list[dict[str, Any]]], list[dict[str, Any]]]:
    regions_weather = read_json(CACHE / "regions_daily.json")
    districts_weather = read_json(CACHE / "districts_daily.json")
    quakes = (read_json(CACHE / "usgs_earthquakes.json") or {}).get("events", [])
    regions_index = read_json(PUBLIC_DATA / "national" / "regions-index.json")["regions"]
    districts_geo = read_json(PUBLIC_DATA / "national" / "myanmar-districts.geojson")["features"]
    existing = read_json(PUBLIC_DATA / "national" / "predictions.json")
    district_regions = {row["id"]: row["region_id"] for row in existing["districts"]}
    latest = min(date.fromisoformat(row["time"][-1]) for row in regions_weather["series"].values())
    groups = {"train": [], "validation": [], "test": []}
    latest_rows: list[dict[str, Any]] = []

    def add(rows: list[dict[str, Any]], current: dict[str, Any], region_id: str) -> None:
        split = "test" if region_id in TEST_REGIONS else "validation" if region_id in VALIDATION_REGIONS else "train"
        groups[split].extend(rows)
        latest_rows.append(current)

    for region in regions_index:
        region_id = region["id"]
        params = dict(REGIONS[region_id])
        params["_centroid"] = region["label"]
        series = regions_weather["series"][region_id]
        rows, current = monthly_samples(series, region_id, region_id, params, quakes, latest)
        add(rows, current, region_id)
    for feature in districts_geo:
        props = feature["properties"]
        district_id = props["id"]
        region_id = district_regions[district_id]
        params = dict(REGIONS[region_id])
        params["_centroid"] = props["label"]
        series = districts_weather["series"][district_id]
        rows, current = monthly_samples(series, district_id, region_id, params, quakes, latest)
        add(rows, current, region_id)
    return groups, latest_rows


def perturb(rows: list[dict[str, Any]], rng: np.random.Generator, copies: int = 4) -> list[dict[str, float]]:
    source = feature_matrix(rows)
    augmented = []
    bounds = np.asarray([[low, high] for _, _, low, high in FEATURE_SPECS], dtype=np.float32)
    spans = bounds[:, 1] - bounds[:, 0]
    for _ in range(copies):
        sample = source[rng.integers(0, len(source), len(source))].copy()
        noise = rng.normal(0.0, 0.035, sample.shape).astype(np.float32) * spans
        noise[:, -2:] = 0.0
        sample = np.clip(sample + noise, bounds[:, 0], bounds[:, 1])
        fire_rows = rng.random(len(sample)) < 0.25
        sample[fire_rows, FEATURES.index("fire_detect_norm")] = rng.uniform(0.0, 0.65, fire_rows.sum())
        augmented.extend({key: float(value) for key, value in zip(FEATURES, row)} for row in sample)
    return augmented


class EarthNet(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.input = nn.Linear(len(FEATURES), 64)
        self.shared = nn.Linear(64, 48)
        self.outputs = nn.Linear(48, len(OUTPUTS))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.input(x)
        x = x * torch.sigmoid(x)
        x = self.shared(x)
        x = x * torch.sigmoid(x)
        return self.outputs(x)


def rounded(array: np.ndarray) -> list:
    return np.round(array.astype(np.float32), 8).tolist()


def evaluate(rows: list[dict[str, Any]], artifact: dict[str, Any]) -> dict[str, Any]:
    matrix = feature_matrix(rows, artifact["feature_names"])
    result = infer_matrix(matrix, artifact)
    target = target_matrix(rows) * OUTPUT_SCALES
    outputs: dict[str, Any] = {}
    for index, key in enumerate(OUTPUTS):
        error = result["raw"][:, index] - target[:, index]
        guarded_error = result["scores"][:, index] - target[:, index]
        denominator = float(np.sum((target[:, index] - target[:, index].mean()) ** 2))
        outputs[key] = {
            "mae": round(float(np.mean(np.abs(error))), 5),
            "rmse": round(float(np.sqrt(np.mean(error ** 2))), 5),
            "r2": round(1.0 - float(np.sum(error ** 2)) / denominator, 5) if denominator > 1e-8 else None,
            "max_abs_error": round(float(np.max(np.abs(error))), 5),
            "guarded_mae": round(float(np.mean(np.abs(guarded_error))), 5),
            "guard_rate_pct": round(float(result["guarded"][:, index].mean() * 100), 3),
        }
    hazard_errors = np.abs(result["raw"][:, :8] - target[:, :8])
    guarded = np.abs(result["scores"][:, :8] - target[:, :8])
    return {
        "samples": len(rows),
        "score_mae": round(float(hazard_errors.mean()), 5),
        "score_rmse": round(float(np.sqrt(np.mean(hazard_errors ** 2))), 5),
        "guarded_score_mae": round(float(guarded.mean()), 5),
        "yield_mae_t_per_ha": outputs["yield_t_ha"]["mae"],
        "guarded_yield_mae_t_per_ha": outputs["yield_t_ha"]["guarded_mae"],
        "outputs": outputs,
    }


def benchmark(rows: list[dict[str, Any]], artifact: dict[str, Any]) -> dict[str, Any]:
    matrix = feature_matrix(rows, artifact["feature_names"])
    timings = []
    for _ in range(201):
        start = time.perf_counter()
        infer_matrix(matrix, artifact)
        timings.append((time.perf_counter() - start) * 1000)
    timings.sort()
    return {
        "locations_per_batch": len(rows),
        "iterations": 201,
        "median_ms": round(float(np.median(timings)), 4),
        "p95_ms": round(float(np.percentile(timings, 95)), 4),
        "note": "NumPy CPU inference including domain-reference guards; Python training host.",
    }


def export(model: EarthNet, mean: np.ndarray, std: np.ndarray, trained_at: str) -> dict[str, Any]:
    state = model.state_dict()
    parameters = sum(parameter.numel() for parameter in model.parameters())
    artifact = {
        "model": {
            "id": MODEL_ID,
            "name": MODEL_NAME,
            "version": "v1",
            "status": "trained",
            "task": "Multi-task crop condition, yield, pest and six-hazard prediction",
            "framework": f"PyTorch {torch.__version__} training · portable NumPy and TypeScript inference",
            "architecture": "21 normalised inputs → 64 SiLU → 48 SiLU → 9 task outputs",
            "params": parameters,
            "checkpoint": "/data/earthnet.json",
            "trained_at": trained_at,
            "dataset": "ERA5 historical features for 14 regions and 74 districts, USGS event history, Myanmar geographic parameters and rule-derived training targets",
            "input": "21 climate, seasonal, terrain, exposure, seismic and crop features",
        },
        "feature_names": FEATURES,
        "feature_specs": [{"key": key, "label": label, "min": low, "max": high} for key, label, low, high in FEATURE_SPECS],
        "outputs": OUTPUTS,
        "normalization": {"mean": rounded(mean), "std": rounded(std)},
        "layers": [
            {"name": "input", "activation": "SiLU", "weights": rounded(state["input.weight"].numpy()), "bias": rounded(state["input.bias"].numpy())},
            {"name": "shared", "activation": "SiLU", "weights": rounded(state["shared.weight"].numpy()), "bias": rounded(state["shared.bias"].numpy())},
            {"name": "tasks", "activation": "linear", "weights": rounded(state["outputs.weight"].numpy()), "bias": rounded(state["outputs.bias"].numpy())},
        ],
        "guard": {"strategy": "Bound learned residual around the transparent domain reference", "tolerance": GUARD_TOLERANCE},
    }
    write_json(ARTIFACT_PATH, artifact)
    TS_PATH.parent.mkdir(parents=True, exist_ok=True)
    TS_PATH.write_text("// Generated by ml/train_earthnet.py from the trained EarthNet checkpoint.\nexport const EARTHNET_WEIGHTS = " + json.dumps(artifact, separators=(",", ":")) + ";\n", encoding="utf-8")
    return artifact


def main() -> None:
    started = time.perf_counter()
    torch.manual_seed(SEED)
    torch.set_num_threads(4)
    rng = np.random.default_rng(SEED)
    print("EarthNet: extracting historical ERA5/USGS features", flush=True)
    groups, latest_rows = collect_data()
    train_rows = groups["train"] + perturb(groups["train"], rng)
    validation_rows = groups["validation"]
    test_rows = groups["test"]
    all_features = feature_matrix(train_rows)
    mean = all_features.mean(axis=0)
    std = np.maximum(all_features.std(axis=0), 0.025)
    x_train = torch.from_numpy(np.clip((all_features - mean) / std, -8, 8))
    y_train = torch.from_numpy(target_matrix(train_rows))
    x_validation = torch.from_numpy(np.clip((feature_matrix(validation_rows) - mean) / std, -8, 8))
    y_validation = torch.from_numpy(target_matrix(validation_rows))
    model = EarthNet()
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.004, weight_decay=0.00002)
    epochs = 650
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs, eta_min=0.00008)
    loss_fn = nn.SmoothL1Loss(beta=0.025)
    weights = torch.tensor([1, 1, 1, 1.5, 1, 1.5, 4, 1, 2.5], dtype=torch.float32)
    best_loss = float("inf")
    best_epoch = 0
    best_state = None
    history = []
    batch_size = 256
    print(f"EarthNet: {len(train_rows):,} training samples (including scenario perturbations), {len(validation_rows)} validation, {len(test_rows)} spatial holdout", flush=True)
    for epoch in range(1, epochs + 1):
        model.train()
        permutation = torch.randperm(len(x_train))
        total_loss = 0.0
        for start in range(0, len(x_train), batch_size):
            indices = permutation[start:start + batch_size]
            optimizer.zero_grad(set_to_none=True)
            prediction = model(x_train[indices])
            loss = (loss_fn(prediction, y_train[indices]) * weights).mean()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            optimizer.step()
            total_loss += float(loss.detach()) * len(indices)
        scheduler.step()
        if epoch % 5 == 0 or epoch == 1:
            model.eval()
            with torch.no_grad():
                validation_prediction = model(x_validation).clamp(0, 1)
                validation_loss = float(((validation_prediction - y_validation) ** 2 * weights).mean())
            if validation_loss < best_loss:
                best_loss = validation_loss
                best_epoch = epoch
                best_state = copy.deepcopy(model.state_dict())
            history.append({"epoch": epoch, "train_loss": round(total_loss / len(x_train), 7), "validation_loss": round(validation_loss, 7), "lr": round(optimizer.param_groups[0]["lr"], 7)})
            if epoch % 50 == 0 or epoch == 1:
                print(f"epoch {epoch:3d}: train {history[-1]['train_loss']:.6f} · held-out loss {validation_loss:.6f}", flush=True)
    if best_state is None:
        raise RuntimeError("EarthNet did not produce a trained checkpoint")
    model.load_state_dict(best_state)
    trained_at = datetime.now(timezone.utc).isoformat()
    artifact = export(model, mean, std, trained_at)
    validation_metrics = evaluate(validation_rows, artifact)
    test_metrics = evaluate(test_rows, artifact)
    latest_metrics = evaluate(latest_rows, artifact)
    timings = benchmark(latest_rows, artifact)
    metrics = {
        "model": artifact["model"],
        "checkpoint_sha256": sha256_file(ARTIFACT_PATH),
        "training": {
            "seed": SEED,
            "epochs": epochs,
            "best_epoch": best_epoch,
            "batch_size": batch_size,
            "optimizer": "AdamW",
            "learning_rate": 0.004,
            "scheduler": "CosineAnnealingLR",
            "loss": "Weighted multi-task Smooth L1",
            "device": "cpu",
            "torch": torch.__version__,
            "platform": platform.platform(),
            "trained_at": trained_at,
            "elapsed_seconds": round(time.perf_counter() - started, 2),
            "history": history,
            "target_method": "Transparent agronomic and hazard reference functions; not observed outcome labels",
            "real_feature_samples": {key: len(value) for key, value in groups.items()},
            "perturbed_training_samples": len(train_rows) - len(groups["train"]),
        },
        "split": {
            "strategy": "Entire-region spatial holdout; the latest national snapshot is excluded from fitting",
            "train_regions": [key for key in REGIONS if key not in TEST_REGIONS + VALIDATION_REGIONS],
            "validation_regions": VALIDATION_REGIONS,
            "test_regions": TEST_REGIONS,
        },
        "validation": validation_metrics,
        "test": test_metrics,
        "latest_snapshot": latest_metrics,
        "benchmark": timings,
        "limitations": [
            "Held-out metrics measure fidelity to the documented domain reference, not accuracy against measured crop yields or disaster outcomes.",
            "ERA5, USGS, VIIRS and geographic inputs remain observational or derived data; neural outputs do not replace their provenance.",
            "The domain guard limits departures from established scores and makes extreme scenario responses bounded and reproducible.",
        ],
    }
    write_json(METRICS_PATH, metrics)
    print(json.dumps({"test": test_metrics, "latest": latest_metrics, "benchmark": timings}, indent=2), flush=True)
    print(f"EarthNet exported: {artifact['model']['params']:,} parameters · {ARTIFACT_PATH.stat().st_size:,} bytes · {timings['median_ms']} ms / {len(latest_rows)} locations", flush=True)


if __name__ == "__main__":
    main()
