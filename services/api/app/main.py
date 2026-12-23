"""Optional local EarthNet inference service for SountKyi.

The web application also runs the same checkpoint in TypeScript, including offline.
DeepSeek language and explanation routes remain in Next.js, outside this service.
"""
from __future__ import annotations

import json
import os
import platform
import sys
import time
import uuid
from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from ml.earthnet import MODEL_NAME, infer_earthnet

from .config import CORS_ORIGINS, EARTHNET_ARTIFACT, INVESTIGATIONS, MODELS_JSON
from .schemas import EarthNetPrediction, EarthNetRequest

VERSION = "1.0.0"

app = FastAPI(
    title="SountKyi EarthNet API",
    version=VERSION,
    description="Synchronous local inference with SountKyi EarthNet v1's shared nine-task checkpoint.",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def _err(status: int, code: str, message: str, details: Any = None) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"code": code, "message": message, "details": details, "request_id": uuid.uuid4().hex[:10]},
    )


@app.exception_handler(StarletteHTTPException)
async def _http_exc(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
    return _err(exc.status_code, f"http_{exc.status_code}", str(exc.detail))


@app.exception_handler(RequestValidationError)
async def _val_exc(_request: Request, exc: RequestValidationError) -> JSONResponse:
    return _err(422, "validation_error", "Request validation failed", jsonable_encoder(exc.errors()))


_sys_cache: dict[str, Any] | None = None


def system_info() -> dict[str, Any]:
    global _sys_cache
    if _sys_cache is not None:
        return _sys_cache
    total_mb = None
    try:
        total_mb = round(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / (1024 * 1024), 0)
    except Exception:  # noqa: BLE001
        pass
    rss_mb = None
    try:
        import resource

        raw = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        rss_mb = round(raw / (1024 * 1024) if sys.platform == "darwin" else raw / 1024, 1)
    except Exception:  # noqa: BLE001
        pass
    _sys_cache = {
        "platform": platform.platform(),
        "machine": platform.machine(),
        "processor": platform.processor() or platform.machine(),
        "python": platform.python_version(),
        "cpu_count": os.cpu_count(),
        "memory_total_mb": total_mb,
        "process_rss_mb": rss_mb,
        "device": "cpu",
        "runtime": "NumPy",
        "gpu_utilization": None,
        "gpu_memory": None,
        "gpu_note": "EarthNet uses portable CPU inference; GPU metrics are not required.",
    }
    return _sys_cache


def model_card() -> dict[str, Any]:
    return json.loads(MODELS_JSON.read_text(encoding="utf-8"))["earth_net"]


@app.get("/api/v1/health")
def health() -> dict[str, Any]:
    card = model_card()
    return {
        "status": "ok",
        "service": "sountkyi-api",
        "version": VERSION,
        "model": MODEL_NAME,
        "model_id": card["id"],
        "parameters": card["params"],
        "checkpoint_sha256": card["checkpoint_sha256"],
        "checkpoint_present": EARTHNET_ARTIFACT.exists(),
        "inference": "synchronous NumPy · no external AI request",
        "ai_chat": "DeepSeek language layer in the Next.js server routes",
        "system": system_info(),
    }


@app.get("/api/v1/models")
def models() -> dict[str, Any]:
    data = json.loads(MODELS_JSON.read_text(encoding="utf-8"))
    return {
        "earth_net": data["earth_net"],
        "national": data.get("national"),
        "inference": {
            "endpoint": "/api/v1/earthnet/infer",
            "runtime": "NumPy",
            "network_required": False,
        },
    }


@app.post("/api/v1/earthnet/infer", response_model=EarthNetPrediction)
def earthnet_infer(payload: EarthNetRequest) -> dict[str, Any]:
    started = time.perf_counter()
    inference = infer_earthnet(payload.features)
    return {
        "model_id": inference["model_id"],
        "outputs": inference["outputs"],
        "raw_outputs": inference["raw_outputs"],
        "residual_outputs": inference["residual_outputs"],
        "guarded_outputs": inference["guarded_outputs"],
        "elapsed_ms": round((time.perf_counter() - started) * 1000, 4),
    }


@app.get("/api/v1/investigations")
def list_investigations() -> dict[str, Any]:
    try:
        data = json.loads(INVESTIGATIONS.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        data = []
    return {"investigations": data}


@app.get("/api/v1")
def root() -> dict[str, Any]:
    return {
        "service": "sountkyi-api",
        "version": VERSION,
        "model": MODEL_NAME,
        "docs": "/api/docs",
        "health": "/api/v1/health",
    }
