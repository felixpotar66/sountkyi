"""FloodUNet — compact U-Net for Sentinel-1 (VV+VH, dB) water / flood segmentation.

Shared by training (ml/training/train_unet.py) and inference (scripts/data/prepare_bago_flood.py,
services/api). Input: float32 array [H, W, 2] in dB (VV, VH). Output: probability [H, W] in [0,1].
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F


class ConvBlock(nn.Module):
    def __init__(self, in_ch: int, out_ch: int):
        super().__init__()
        self.block = nn.Sequential(
            nn.Conv2d(in_ch, out_ch, 3, padding=1, bias=False),
            nn.BatchNorm2d(out_ch),
            nn.ReLU(inplace=True),
            nn.Conv2d(out_ch, out_ch, 3, padding=1, bias=False),
            nn.BatchNorm2d(out_ch),
            nn.ReLU(inplace=True),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.block(x)


class FloodUNet(nn.Module):
    def __init__(self, in_ch: int = 2, base: int = 24, out_ch: int = 1):
        super().__init__()
        b = base
        self.enc1 = ConvBlock(in_ch, b)
        self.enc2 = ConvBlock(b, b * 2)
        self.enc3 = ConvBlock(b * 2, b * 4)
        self.enc4 = ConvBlock(b * 4, b * 8)
        self.bottleneck = ConvBlock(b * 8, b * 16)
        self.up4 = nn.ConvTranspose2d(b * 16, b * 8, 2, stride=2)
        self.dec4 = ConvBlock(b * 16, b * 8)
        self.up3 = nn.ConvTranspose2d(b * 8, b * 4, 2, stride=2)
        self.dec3 = ConvBlock(b * 8, b * 4)
        self.up2 = nn.ConvTranspose2d(b * 4, b * 2, 2, stride=2)
        self.dec2 = ConvBlock(b * 4, b * 2)
        self.up1 = nn.ConvTranspose2d(b * 2, b, 2, stride=2)
        self.dec1 = ConvBlock(b * 2, b)
        self.head = nn.Conv2d(b, out_ch, 1)
        self._init_weights()

    def _init_weights(self) -> None:
        for m in self.modules():
            if isinstance(m, (nn.Conv2d, nn.ConvTranspose2d)):
                nn.init.kaiming_normal_(m.weight, mode="fan_out", nonlinearity="relu")
                if m.bias is not None:
                    nn.init.zeros_(m.bias)
            elif isinstance(m, nn.BatchNorm2d):
                nn.init.ones_(m.weight)
                nn.init.zeros_(m.bias)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        e1 = self.enc1(x)
        e2 = self.enc2(F.max_pool2d(e1, 2))
        e3 = self.enc3(F.max_pool2d(e2, 2))
        e4 = self.enc4(F.max_pool2d(e3, 2))
        bn = self.bottleneck(F.max_pool2d(e4, 2))
        d4 = self.dec4(torch.cat([self.up4(bn), e4], dim=1))
        d3 = self.dec3(torch.cat([self.up3(d4), e3], dim=1))
        d2 = self.dec2(torch.cat([self.up2(d3), e2], dim=1))
        d1 = self.dec1(torch.cat([self.up1(d2), e1], dim=1))
        return self.head(d1)

    def param_count(self) -> int:
        return sum(p.numel() for p in self.parameters())


# ---------------------------------------------------------------------------
# Normalisation + inference helpers
# ---------------------------------------------------------------------------

DEFAULT_NORM = {"clip": [-35.0, 5.0], "mean": [-10.2, -17.0], "std": [3.7, 4.4]}


def normalize_sar(arr_db: np.ndarray, norm: dict[str, Any]) -> np.ndarray:
    """arr_db: float32 [H, W, 2] dB → zero-mean unit-variance channels (clipped)."""
    lo, hi = norm["clip"]
    x = np.nan_to_num(arr_db.astype(np.float32), nan=lo, posinf=hi, neginf=lo)
    x = np.clip(x, lo, hi)
    mean = np.asarray(norm["mean"], dtype=np.float32)
    std = np.asarray(norm["std"], dtype=np.float32)
    return (x - mean) / std


def tile_grid_size(h: int, w: int, tile: int, overlap: int) -> int:
    return len(_tile_starts(h, tile, overlap)) * len(_tile_starts(w, tile, overlap))


def _tile_starts(length: int, tile: int, overlap: int) -> list[int]:
    if length <= tile:
        return [0]
    step = tile - overlap
    starts = list(range(0, length - tile + 1, step))
    if starts[-1] != length - tile:
        starts.append(length - tile)
    return starts


@torch.inference_mode()
def predict_probabilities(
    model: FloodUNet,
    arr_db: np.ndarray,
    norm: dict[str, Any],
    *,
    tile: int = 256,
    overlap: int = 64,
    batch_size: int = 8,
    device: str | torch.device = "cpu",
    progress_cb=None,
) -> np.ndarray:
    """Sliding-window inference with averaged logits. arr_db: [H, W, 2] dB → prob [H, W] float32.

    progress_cb(done_tiles, total_tiles) is called after every batch; raising from it cancels the run.
    """
    model.eval()
    h, w = arr_db.shape[:2]
    x = normalize_sar(arr_db, norm)
    prob_sum = np.zeros((h, w), dtype=np.float32)
    weight_sum = np.zeros((h, w), dtype=np.float32)
    # soft window to reduce tile-edge artefacts
    ramp = np.linspace(0.05, 1.0, tile // 2, dtype=np.float32)
    win1d = np.concatenate([ramp, ramp[::-1]])
    window = np.outer(win1d, win1d)
    ys = _tile_starts(h, tile, overlap)
    xs = _tile_starts(w, tile, overlap)
    coords = [(y, x) for y in ys for x in xs]
    for i in range(0, len(coords), batch_size):
        batch = coords[i : i + batch_size]
        crops: list[np.ndarray] = []
        placements: list[tuple[int, int, int, int]] = []
        for y, x0 in batch:
            ty0 = max(0, min(y, h - tile)) if h >= tile else 0
            tx0 = max(0, min(x0, w - tile)) if w >= tile else 0
            crop = np.zeros((tile, tile, 2), dtype=np.float32)
            sub = x[ty0 : ty0 + min(tile, h - ty0), tx0 : tx0 + min(tile, w - tx0)]
            crop[: sub.shape[0], : sub.shape[1]] = sub
            crops.append(crop)
            placements.append((ty0, tx0, sub.shape[0], sub.shape[1]))
        batch_t = torch.from_numpy(np.stack(crops).transpose(0, 3, 1, 2)).to(device)
        logits = model(batch_t).squeeze(1).float().cpu().numpy()
        for (ty0, tx0, th, tw), logit in zip(placements, logits):
            p = 1.0 / (1.0 + np.exp(-logit[:th, :tw]))
            wgt = window[:th, :tw]
            prob_sum[ty0 : ty0 + th, tx0 : tx0 + tw] += p * wgt
            weight_sum[ty0 : ty0 + th, tx0 : tx0 + tw] += wgt
        if progress_cb is not None:
            progress_cb(min(len(coords), i + batch_size), len(coords))
    return prob_sum / np.maximum(weight_sum, 1e-6)


def load_checkpoint(path: str | Path, device: str | torch.device = "cpu") -> tuple[FloodUNet, dict[str, Any]]:
    ckpt = torch.load(str(path), map_location=device, weights_only=False)
    cfg = ckpt["config"]
    model = FloodUNet(in_ch=2, base=int(cfg.get("base", 24)))
    model.load_state_dict(ckpt["state_dict"])
    model.to(device)
    model.eval()
    return model, ckpt


def otsu_threshold(values: np.ndarray, lo: float = -35.0, hi: float = 5.0, bins: int = 256) -> float:
    """Otsu threshold for 1-D dB values (returns the high threshold t: class water = values < t)."""
    v = values[np.isfinite(values)]
    v = v[(v >= lo) & (v <= hi)]
    if v.size == 0:
        return lo
    hist, edges = np.histogram(v, bins=bins, range=(lo, hi))
    hist = hist.astype(np.float64)
    total = hist.sum()
    if total == 0:
        return lo
    centers = (edges[:-1] + edges[1:]) / 2.0
    w0 = np.cumsum(hist)
    w1 = total - w0
    m0 = np.cumsum(hist * centers) / np.maximum(w0, 1e-9)
    m1 = (np.sum(hist * centers) - np.cumsum(hist * centers)) / np.maximum(w1, 1e-9)
    var = w0 * w1 * (m0 - m1) ** 2
    idx = int(np.argmax(var))
    return float(centers[idx])


def binary_metrics(pred: np.ndarray, label: np.ndarray) -> dict[str, Any]:
    """Pixel-level metrics over labelled pixels (label >= 0). pred/label boolean-like arrays."""
    valid = label >= 0
    p = (pred.astype(bool) & valid).reshape(-1)
    y = (label == 1).reshape(-1)
    v = valid.reshape(-1)
    tp = int(np.sum(p & y & v))
    fp = int(np.sum(p & ~y & v))
    fn = int(np.sum(~p & y & v))
    tn = int(np.sum(~p & ~y & v))
    eps = 1e-9
    precision = tp / (tp + fp + eps)
    recall = tp / (tp + fn + eps)
    iou = tp / (tp + fp + fn + eps)
    dice = 2 * tp / (2 * tp + fp + fn + eps)
    acc = (tp + tn) / max(1, tp + fp + fn + tn)
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "iou": round(float(iou), 4),
        "dice": round(float(dice), 4),
        "precision": round(float(precision), 4),
        "recall": round(float(recall), 4),
        "accuracy": round(float(acc), 4),
    }
