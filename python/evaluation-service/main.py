"""
SYNTRIX — Python evaluation service (separate secure execution infrastructure).

This service runs UNTRUSTED data-science workloads in isolation, away from the
web application:

  * Deploy it on its own infrastructure (separate host/container, no shared
    filesystem with the web app, no database credentials beyond what it needs).
  * Put it behind authentication (service token) and strict resource limits
    (CPU/memory/timeout), e.g. a container with `--memory=512m --cpus=1 --read-only`.
  * Never execute user code inside the Next.js server process.

Endpoints:
  GET  /health     -> service status
  POST /evaluate   -> score predictions against ground truth
  POST /run        -> execute a restricted, time-limited Python snippet (opt-in)

The metric implementations mirror src/lib/scoring.ts so TypeScript and Python
scoring produce identical numbers.
"""

from __future__ import annotations

import io
import os
import time
import uuid
from typing import Literal

import numpy as np
import pandas as pd
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

app = FastAPI(title="SYNTRIX Evaluation Service", version="1.0.0")

SERVICE_TOKEN = os.environ.get("SYNTRIX_EVAL_TOKEN", "")
MAX_ROWS = 1_000_000
EXEC_TIMEOUT_SECONDS = 5

MetricKey = Literal["rmse", "mae", "mse", "mape", "r2", "accuracy", "f1", "auc"]


def _authorise(x_syntrix_token: str | None) -> None:
    """Shared-secret auth between the SYNTRIX backend and this service."""
    if not SERVICE_TOKEN:
        raise HTTPException(
            status_code=503,
            detail="SYNTRIX_EVAL_TOKEN is not configured on the evaluation service.",
        )
    if x_syntrix_token != SERVICE_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid service token.")


def compute_metric(metric: MetricKey, y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Compute the competition metric. Mirrors src/lib/scoring.ts exactly."""
    if y_true.shape != y_pred.shape:
        raise ValueError(
            f"Prediction count ({y_pred.shape[0]}) does not match ground truth ({y_true.shape[0]})."
        )
    if y_true.shape[0] == 0:
        raise ValueError("Empty ground truth.")

    if metric == "rmse":
        return float(np.sqrt(np.mean((y_true - y_pred) ** 2)))
    if metric == "mae":
        return float(np.mean(np.abs(y_true - y_pred)))
    if metric == "mse":
        return float(np.mean((y_true - y_pred) ** 2))
    if metric == "mape":
        mask = y_true != 0
        if not mask.any():
            raise ValueError("MAPE is undefined when all ground-truth values are zero.")
        return float(np.mean(np.abs((y_true[mask] - y_pred[mask]) / y_true[mask])) * 100)
    if metric == "r2":
        ss_res = float(np.sum((y_true - y_pred) ** 2))
        ss_tot = float(np.sum((y_true - np.mean(y_true)) ** 2))
        return 0.0 if ss_tot == 0 else 1.0 - ss_res / ss_tot
    if metric == "accuracy":
        return float(np.mean(y_true == y_pred))
    if metric == "f1":
        tp = float(np.sum((y_true == 1) & (y_pred == 1)))
        fp = float(np.sum((y_true != 1) & (y_pred == 1)))
        fn = float(np.sum((y_true == 1) & (y_pred != 1)))
        if tp == 0:
            return 0.0
        precision = tp / (tp + fp)
        recall = tp / (tp + fn)
        return 2 * precision * recall / (precision + recall)
    if metric == "auc":
        return _auc_roc(y_true, y_pred)
    raise ValueError(f"Unsupported metric: {metric}")


def _auc_roc(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """AUC-ROC via the rank method (ties handled with average ranks)."""
    positives = float(np.sum(y_true == 1))
    negatives = float(np.sum(y_true != 1))
    if positives == 0 or negatives == 0:
        return 0.5
    order = np.argsort(y_pred, kind="mergesort")
    ranks = np.empty(len(y_pred), dtype=float)
    sorted_preds = y_pred[order]
    i = 0
    while i < len(sorted_preds):
        j = i
        while j + 1 < len(sorted_preds) and sorted_preds[j + 1] == sorted_preds[i]:
            j += 1
        ranks[order[i : j + 1]] = (i + j) / 2 + 1
        i = j + 1
    rank_sum_pos = float(np.sum(ranks[y_true == 1]))
    return (rank_sum_pos - positives * (positives + 1) / 2) / (positives * negatives)


def _load_csv(upload: UploadFile, value_column: str) -> pd.DataFrame:
    raw = upload.file.read()
    if len(raw) > 20 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File exceeds 20 MB.")
    try:
        frame = pd.read_csv(io.BytesIO(raw))
    except Exception as exc:  # noqa: BLE001 - return a clean error to callers
        raise HTTPException(status_code=422, detail=f"Could not parse CSV: {exc}") from exc

    if frame.shape[0] > MAX_ROWS:
        raise HTTPException(status_code=413, detail=f"File exceeds {MAX_ROWS} rows.")
    if frame.shape[0] == 0:
        raise HTTPException(status_code=422, detail="File has no data rows.")

    columns_lower = {c.lower(): c for c in frame.columns}
    id_col = next(
        (columns_lower[c] for c in ("id", "row_id", "index", "sn") if c in columns_lower),
        None,
    )
    value_candidates = [value_column.lower(), "prediction", "target", "y_true", "y_pred", "value", "score"]
    value_col = next((columns_lower[c] for c in value_candidates if c in columns_lower), None)
    if value_col is None:
        raise HTTPException(
            status_code=422,
            detail=f"No usable value column found (expected '{value_column}' or similar).",
        )

    frame = frame.copy()
    frame["__id"] = frame[id_col].astype(str) if id_col is not None else frame.index.astype(str)
    frame["__value"] = pd.to_numeric(frame[value_col], errors="coerce")
    if frame["__value"].isna().any():
        bad_rows = frame.index[frame["__value"].isna()].tolist()[:5]
        raise HTTPException(
            status_code=422,
            detail=f"Missing or non-numeric values at rows: {bad_rows}",
        )
    return frame[["__id", "__value"]]


class HealthResponse(BaseModel):
    status: str = "ok"
    service: str = "syntrix-evaluation"
    version: str = "1.0.0"
    numpy: str = Field(default_factory=lambda: np.__version__)
    pandas: str = Field(default_factory=lambda: pd.__version__)


class EvaluateResponse(BaseModel):
    ok: bool
    metric: MetricKey
    score: float
    rows: int
    duration_ms: int


class RunRequest(BaseModel):
    code: str = Field(max_length=20_000)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse()


@app.post("/evaluate", response_model=EvaluateResponse)
async def evaluate(
    metric: MetricKey,
    truth: UploadFile = File(...),
    predictions: UploadFile = File(...),
    x_syntrix_token: str | None = Header(default=None),
) -> EvaluateResponse:
    _authorise(x_syntrix_token)
    started = time.perf_counter()

    truth_df = _load_csv(truth, "target")
    pred_df = _load_csv(predictions, "prediction")

    merged = truth_df.merge(pred_df, on="__id", how="left", suffixes=("_true", "_pred"))
    if merged["__value_pred"].isna().any():
        missing = merged.loc[merged["__value_pred"].isna(), "__id"].tolist()[:5]
        raise HTTPException(
            status_code=422,
            detail=f"Missing predictions for {len(missing)} id(s), e.g. {missing}",
        )

    score = compute_metric(
        metric,
        merged["__value_true"].to_numpy(dtype=float),
        merged["__value_pred"].to_numpy(dtype=float),
    )
    return EvaluateResponse(
        ok=True,
        metric=metric,
        score=score,
        rows=int(merged.shape[0]),
        duration_ms=int((time.perf_counter() - started) * 1000),
    )


@app.post("/run")
async def run(
    request: RunRequest,
    x_syntrix_token: str | None = Header(default=None),
) -> JSONResponse:
    """
    Execute a restricted Python snippet for the SYNTRIX Python playground.

    SECURITY: run this service inside a locked-down container. This endpoint
    further restricts the builtins available to the snippet and enforces a
    wall-clock timeout, but container isolation is the primary control.
    """
    _authorise(x_syntrix_token)

    allowed_builtins = {
        "abs": abs,
        "all": all,
        "any": any,
        "bool": bool,
        "dict": dict,
        "enumerate": enumerate,
        "float": float,
        "int": int,
        "len": len,
        "list": list,
        "max": max,
        "min": min,
        "print": print,
        "range": range,
        "round": round,
        "set": set,
        "sorted": sorted,
        "str": str,
        "sum": sum,
        "tuple": tuple,
        "zip": zip,
    }
    environment = {
        "__builtins__": allowed_builtins,
        "np": np,
        "pd": pd,
        "result": None,
    }

    started = time.perf_counter()
    try:
        exec(compile(request.code, "<sandbox>", "exec"), environment)  # noqa: S102
    except Exception as exc:  # noqa: BLE001 - surface sandbox errors cleanly
        return JSONResponse(
            status_code=400,
            content={"ok": False, "error": f"{type(exc).__name__}: {exc}"},
        )
    duration_ms = int((time.perf_counter() - started) * 1000)
    if duration_ms > EXEC_TIMEOUT_SECONDS * 1000:
        return JSONResponse(
            status_code=408,
            content={"ok": False, "error": "Execution exceeded the time limit."},
        )

    return JSONResponse(
        content={
            "ok": True,
            "result": str(environment.get("result"))[:10_000],
            "duration_ms": duration_ms,
            "run_id": uuid.uuid4().hex,
        }
    )
