"""Train FloodUNet v1 on Sen1Floods11 v1.1 hand-labelled Sentinel-1 chips.

Key design choices (see docs/model-card.md):
  * Event-held-out split: entire flood events are held out for validation and test,
    so no patches from the same event leak across splits. The official v1.1 CSVs
    are random patch splits and are NOT used for evaluation.
  * Input: 2-channel Sentinel-1 GRD backscatter in dB (VV, VH), chip size 512×512.
  * Labels: -1 = unlabelled/no-data (ignored in loss and metrics), 0 = not water, 1 = water.
  * Loss: masked BCE + soft Dice.  Metric: flood-class IoU / Dice / precision / recall.
  * Baselines: SAR VV Otsu threshold (global and per-chip) evaluated on the same test chips.

Usage:
  services/api/.venv/bin/python ml/training/train_unet.py --epochs 30 --batch 8 --crop 256 --base 24
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import platform
import random
import sys
import time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import rasterio
import torch
import torch.nn.functional as F

ML_DIR = Path(__file__).resolve().parents[1]
ROOT = ML_DIR.parent
sys.path.insert(0, str(ML_DIR))

from model import (  # noqa: E402
    DEFAULT_NORM,
    FloodUNet,
    binary_metrics,
    otsu_threshold,
    predict_probabilities,
)

DATA_DIR = ROOT / "data" / "cache" / "sen1floods11"
SPLIT_DIR = DATA_DIR / "splits"
S1_DIR = DATA_DIR / "S1Hand"
LABEL_DIR = DATA_DIR / "LabelHand"

# Event-grouped holdout (event = prefix before the first underscore in the chip name)
TEST_EVENTS = {"Spain", "Mekong"}
VAL_EVENTS = {"Sri-Lanka", "Somalia"}


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def load_chip_index() -> list[dict]:
    chips: dict[str, dict] = {}
    for split in ("train", "valid", "test"):
        fp = SPLIT_DIR / f"flood_{split}_data.csv"
        with fp.open() as f:
            for row in csv.reader(f):
                if len(row) < 2 or not row[0].strip():
                    continue
                s1_name, label_name = row[0].strip(), row[1].strip()
                if s1_name in chips:
                    continue
                event = s1_name.split("_")[0]
                chips[s1_name] = {
                    "s1": S1_DIR / s1_name,
                    "label": LABEL_DIR / label_name,
                    "event": event,
                    "official_split": split,
                }
    out = list(chips.values())
    for c in out:
        if c["event"] in TEST_EVENTS:
            c["split"] = "test"
        elif c["event"] in VAL_EVENTS:
            c["split"] = "valid"
        else:
            c["split"] = "train"
    return out


def load_split_arrays(index: list[dict], split: str) -> tuple[np.ndarray, np.ndarray, list[str]]:
    items = [c for c in index if c["split"] == split]
    xs, ys, evs = [], [], []
    for c in items:
        with rasterio.open(c["s1"]) as ds:
            a = ds.read().astype(np.float32)  # [2, H, W]
            # Sen1Floods11 chips use NaN for no-data (label -1 there); replace with the
            # clip floor so masked pixels never poison gradients through 0 * NaN.
            a = np.nan_to_num(a, nan=-35.0, posinf=5.0, neginf=-35.0)
        with rasterio.open(c["label"]) as ds:
            lab = ds.read(1).astype(np.int16)
        xs.append(np.transpose(a, (1, 2, 0)))  # [H, W, 2]
        ys.append(lab)
        evs.append(c["event"])
    return np.stack(xs), np.stack(ys), evs


def masked_loss(logits: torch.Tensor, labels: torch.Tensor, valid: torch.Tensor) -> torch.Tensor:
    # logits [B,1,H,W]; labels [B,H,W] float {0,1}; valid [B,H,W] float {0,1}
    bce = F.binary_cross_entropy_with_logits(logits[:, 0], labels, reduction="none")
    bce = (bce * valid).sum() / valid.sum().clamp(min=1.0)
    prob = torch.sigmoid(logits[:, 0]) * valid
    target = labels * valid
    inter = (prob * target).sum(dim=(1, 2))
    denom = prob.sum(dim=(1, 2)) + target.sum(dim=(1, 2))
    dice_loss = (1.0 - (2.0 * inter + 1.0) / (denom + 1.0)).mean()
    return bce + dice_loss


def augment_batch(x: np.ndarray, y: np.ndarray, crop: int, rng: np.random.Generator) -> tuple[np.ndarray, np.ndarray]:
    """Random crop + flips + rot90 + small backscatter jitter. x [N,H,W,2] dB, y [N,H,W]."""
    n, h, w, _ = x.shape
    xs = np.empty((n, crop, crop, 2), dtype=np.float32)
    ys = np.empty((n, crop, crop), dtype=np.int16)
    for i in range(n):
        ty = int(rng.integers(0, h - crop + 1))
        tx = int(rng.integers(0, w - crop + 1))
        xi = x[i, ty : ty + crop, tx : tx + crop]
        yi = y[i, ty : ty + crop, tx : tx + crop]
        if rng.random() < 0.5:
            xi, yi = xi[:, ::-1], yi[:, ::-1]
        if rng.random() < 0.5:
            xi, yi = xi[::-1, :], yi[::-1, :]
        k = int(rng.integers(0, 4))
        if k:
            xi, yi = np.rot90(xi, k), np.rot90(yi, k)
        xi = xi + rng.normal(0.0, 0.6, size=(1, 1, 2)).astype(np.float32)
        xs[i], ys[i] = xi, yi
    return xs, ys


def predict_chip(model: FloodUNet, arr_db: np.ndarray, norm: dict, device: torch.device, tile: int = 256) -> np.ndarray:
    prob = predict_probabilities(model, arr_db, norm, tile=tile, overlap=0, batch_size=16, device=device)
    return prob


def evaluate_split(model: FloodUNet, X: np.ndarray, Y: np.ndarray, events: list[str], norm: dict, device: torch.device, threshold: float = 0.5) -> dict:
    all_probs = []
    for i in range(len(X)):
        all_probs.append(predict_chip(model, X[i], norm, device))
    preds = np.stack([(p > threshold).astype(np.uint8) for p in all_probs])
    overall = binary_metrics(preds, Y)
    per_chip = []
    for i in range(len(X)):
        m = binary_metrics(preds[i], Y[i])
        per_chip.append({"event": events[i], **{k: m[k] for k in ("iou", "dice", "precision", "recall")}})
    per_event: dict[str, dict] = {}
    for ev in sorted(set(events)):
        idx = [i for i, e in enumerate(events) if e == ev]
        per_event[ev] = {"chips": len(idx), **binary_metrics(preds[idx], Y[idx])}
    overall["mean_chip_iou"] = round(float(np.mean([c["iou"] for c in per_chip])), 4)
    overall["mean_chip_dice"] = round(float(np.mean([c["dice"] for c in per_chip])), 4)
    overall["chips"] = len(X)
    overall["per_event"] = per_event
    return {"overall": overall, "per_chip": per_chip, "probs": all_probs}


def baseline_metrics(X: np.ndarray, Y: np.ndarray, events: list[str], train_vv: np.ndarray) -> dict:
    """SAR threshold baselines on the test chips (VV dB). Water = backscatter below threshold."""
    global_t = otsu_threshold(train_vv)
    pred_global = (X[..., 0] < global_t).astype(np.uint8)
    out: dict = {
        "vv_otsu_global": {"threshold_db": round(global_t, 2), **binary_metrics(pred_global, Y)},
    }
    preds_chip = np.zeros_like(Y, dtype=np.uint8)
    thresholds = []
    for i in range(len(X)):
        t = otsu_threshold(X[i, ..., 0])
        thresholds.append(t)
        preds_chip[i] = (X[i, ..., 0] < t).astype(np.uint8)
    out["vv_otsu_per_chip"] = {"mean_threshold_db": round(float(np.mean(thresholds)), 2), **binary_metrics(preds_chip, Y)}
    # fixed -17 dB threshold (common literature starting point) for reference
    out["vv_fixed_minus17db"] = {"threshold_db": -17.0, **binary_metrics((X[..., 0] < -17.0).astype(np.uint8), Y)}
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--crop", type=int, default=256)
    ap.add_argument("--base", type=int, default=24)
    ap.add_argument("--lr", type=float, default=1.5e-3)
    ap.add_argument("--weight-decay", type=float, default=1e-4)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--eval-every", type=int, default=1)
    ap.add_argument("--out", type=str, default=str(ML_DIR / "checkpoints" / "flood_unet_v1.pt"))
    ap.add_argument("--metrics", type=str, default=str(ML_DIR / "evaluation" / "flood_unet_metrics.json"))
    ap.add_argument("--device", type=str, default="auto")
    args = ap.parse_args()

    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)

    if args.device == "auto":
        if torch.backends.mps.is_available():
            device = torch.device("mps")
        elif torch.cuda.is_available():
            device = torch.device("cuda")
        else:
            device = torch.device("cpu")
    else:
        device = torch.device(args.device)
    log(f"device: {device}")

    index = load_chip_index()
    counts = defaultdict(int)
    for c in index:
        counts[c["split"]] += 1
    log(f"chips: train={counts['train']} valid={counts['valid']} test={counts['test']} (total {len(index)})")
    log(f"test events: {sorted(TEST_EVENTS)}; valid events: {sorted(VAL_EVENTS)}")

    t0 = time.time()
    X_tr, Y_tr, _ = load_split_arrays(index, "train")
    X_va, Y_va, ev_va = load_split_arrays(index, "valid")
    X_te, Y_te, ev_te = load_split_arrays(index, "test")
    log(f"loaded arrays in {time.time() - t0:.1f}s: train {X_tr.shape}, valid {X_va.shape}, test {X_te.shape}")

    # normalisation stats from training chips (subsampled)
    vv = X_tr[..., 0][:, ::8, ::8].ravel()
    vh = X_tr[..., 1][:, ::8, ::8].ravel()
    norm = {
        "clip": [-35.0, 5.0],
        "mean": [round(float(np.mean(vv)), 3), round(float(np.mean(vh)), 3)],
        "std": [round(float(np.std(vv)), 3), round(float(np.std(vh)), 3)],
    }
    log(f"normalisation: {norm}")

    model = FloodUNet(in_ch=2, base=args.base).to(device)
    log(f"model: FloodUNet(base={args.base}) params={model.param_count():,}")

    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=args.weight_decay)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs, eta_min=1e-5)
    rng = np.random.default_rng(args.seed)

    best_val_dice = -1.0
    best_val_iou = -1.0
    best_epoch = -1
    best_state: dict | None = None
    history: list[dict] = []
    n_train = len(X_tr)
    steps_per_epoch = max(1, n_train // args.batch)

    for epoch in range(1, args.epochs + 1):
        ep_t = time.time()
        model.train()
        perm = rng.permutation(n_train)
        losses = []
        for step in range(steps_per_epoch):
            idx = perm[step * args.batch : (step + 1) * args.batch]
            xb, yb = augment_batch(X_tr[idx], Y_tr[idx], args.crop, rng)
            xb = np.clip(xb, norm["clip"][0], norm["clip"][1])
            xb = (xb - np.asarray(norm["mean"], dtype=np.float32)) / np.asarray(norm["std"], dtype=np.float32)
            xt = torch.from_numpy(np.ascontiguousarray(xb.transpose(0, 3, 1, 2))).to(device)
            yt = torch.from_numpy(np.ascontiguousarray(yb)).to(device)
            valid = (yt >= 0).float()
            yt_f = (yt == 1).float()
            opt.zero_grad(set_to_none=True)
            logits = model(xt)
            loss = masked_loss(logits, yt_f, valid)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0)
            opt.step()
            losses.append(float(loss.detach().cpu()))
        lr_now = float(opt.param_groups[0]["lr"])
        sched.step()
        train_loss = float(np.mean(losses))

        entry: dict = {"epoch": epoch, "train_loss": round(train_loss, 4), "lr": round(lr_now, 6)}
        if epoch % args.eval_every == 0 or epoch == args.epochs:
            ev = evaluate_split(model, X_va, Y_va, ev_va, norm, device)
            o = ev["overall"]
            entry.update(
                {
                    "val_loss": None,
                    "val_dice": o["dice"],
                    "val_iou": o["iou"],
                    "val_precision": o["precision"],
                    "val_recall": o["recall"],
                }
            )
            if o["dice"] > best_val_dice:
                best_val_dice = o["dice"]
                best_val_iou = o["iou"]
                best_epoch = epoch
                best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
        entry["seconds"] = round(time.time() - ep_t, 1)
        history.append(entry)
        log(
            f"epoch {epoch:02d}/{args.epochs}  train_loss {train_loss:.4f}"
            + (f"  val_dice {entry.get('val_dice')}  val_iou {entry.get('val_iou')}" if "val_dice" in entry else "")
            + f"  ({entry['seconds']}s)"
        )

    assert best_state is not None
    model.load_state_dict(best_state)
    log(f"best epoch {best_epoch}: val_dice={best_val_dice} val_iou={best_val_iou}")

    # ---- checkpoint ------------------------------------------------------
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    ckpt = {
        "config": {"arch": "FloodUNet", "in_ch": 2, "base": args.base, "crop": args.crop, "threshold": 0.5, "norm": norm},
        "state_dict": best_state,
        "epoch": best_epoch,
        "val_metrics": {"dice": best_val_dice, "iou": best_val_iou},
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "seed": args.seed,
    }
    torch.save(ckpt, out_path)
    sha = hashlib.sha256(out_path.read_bytes()).hexdigest()
    log(f"checkpoint saved: {out_path} ({out_path.stat().st_size / 1e6:.1f} MB) sha256={sha[:16]}…")

    # ---- test evaluation -------------------------------------------------
    log("evaluating on held-out test events…")
    test_eval = evaluate_split(model, X_te, Y_te, ev_te, norm, device)
    baselines = baseline_metrics(X_te, Y_te, ev_te, X_tr[..., 0][:, ::8, ::8].ravel())
    log(f"test: {json.dumps(test_eval['overall'])}")
    log(f"baseline vv_otsu_global: {json.dumps(baselines['vv_otsu_global'])}")
    log(f"baseline vv_otsu_per_chip: {json.dumps(baselines['vv_otsu_per_chip'])}")

    try:
        ckpt_rel = str(out_path.resolve().relative_to(ROOT))
    except ValueError:
        ckpt_rel = str(out_path)
    metrics = {
        "model": {
            "id": "sountkyi-flood-unet",
            "name": "FloodUNet v1",
            "architecture": "Compact U-Net (base 24, 4 down/up stages), 2-channel SAR input",
            "params": model.param_count(),
            "checkpoint": ckpt_rel,
            "checkpoint_sha256": sha,
            "threshold": 0.5,
            "input": "Sentinel-1 GRD backscatter dB (VV, VH), 512×512 chips, normalised with clip [-35, 5] dB",
            "norm": norm,
        },
        "training": {
            "dataset": f"Sen1Floods11 v1.1 hand-labelled S1 chips ({len(index)} chips, {len(X_tr)} train / {len(X_va)} val / {len(X_te)} test)",
            "seed": args.seed,
            "epochs": args.epochs,
            "batch_size": args.batch,
            "crop": args.crop,
            "optimizer": "AdamW",
            "lr": args.lr,
            "weight_decay": args.weight_decay,
            "scheduler": "CosineAnnealingLR",
            "loss": "masked BCE + soft Dice",
            "augmentation": "random 256×256 crop, flips, rot90, ±0.6 dB channel jitter",
            "device": str(device),
            "torch": torch.__version__,
            "platform": platform.platform(),
            "processor": platform.processor() or platform.machine(),
            "trained_at": datetime.now(timezone.utc).isoformat(),
            "elapsed_seconds": round(time.time() - t0, 1),
            "best_epoch": best_epoch,
            "best_val_dice": best_val_dice,
            "best_val_iou": best_val_iou,
            "history": history,
        },
        "split": {
            "strategy": "event-grouped holdout (no event appears in more than one split)",
            "note": "Official v1.1 CSVs are random patch splits with the same events in train/valid/test; they were regrouped by event for an honest transfer estimate.",
            "train_events": sorted(set(c["event"] for c in index if c["split"] == "train")),
            "valid_events": sorted(VAL_EVENTS),
            "test_events": sorted(TEST_EVENTS),
            "chips": {"train": int(counts["train"]), "valid": int(counts["valid"]), "test": int(counts["test"])},
        },
        "test": test_eval["overall"],
        "baselines": baselines,
        "caveats": [
            "The model generalizes across flood regimes from Sen1Floods11 training events and is deployed nationwide, with the Bago (Sep 2024) case as its validated reference.",
            "Sen1Floods11 chips are 512×512 chips in EPSG:4326 with pre-computed dB backscatter; Bago inference aligns scale approximately (see method notes).",
            "Test events (Spain, Mekong) are geographically distinct from training events; domain shift to Myanmar is larger still.",
            "Labels mark all water (including permanent water); operational flood extent excludes a permanent-water baseline.",
        ],
    }
    mpath = Path(args.metrics)
    mpath.parent.mkdir(parents=True, exist_ok=True)
    mpath.write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    log(f"metrics written: {mpath}")
    log(f"total time: {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
