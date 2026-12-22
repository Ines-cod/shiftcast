"""Stateless forecast API with per-process service counters."""
from collections import Counter
import json
from math import exp
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).parent / "docs"
model = json.loads((ROOT / "model.json").read_text())
app = FastAPI(title="Shiftcast · synthetic mobility forecasts", version=model["version"])
counts = Counter()
lock = Lock()


class Scenario(BaseModel):
    zone: str = Field(examples=["City Centre"])
    day: str = Field(examples=["Friday"])
    weather: str = Field(examples=["Dry"])


@app.get("/api/health")
def health():
    return {"status": "ok", "version": model["version"], "synthetic": True}


@app.get("/api/metrics")
def metrics():
    with lock:
        return {"forecasts_since_start": dict(counts), "holdout": model["stats"]}


@app.post("/api/forecast")
def forecast(scenario: Scenario):
    try:
        z = model["zones"].index(scenario.zone)
        d = model["days"].index(scenario.day)
        w = model["weather"].index(scenario.weather)
    except ValueError:
        raise HTTPException(422, "Select a supported zone, day and weather scenario") from None
    # Same reference categories as train.design: Monday and dry weather.
    b = model["coefficients"]
    offset = (b[95+d] if d else 0) + (b[101+w] if w else 0)
    hourly = [
        round(exp(b[z*24+h] + offset + (b[104+h] if d >= 5 else 0)), 3)
        for h in range(24)
    ]
    with lock:
        counts[scenario.zone] += 1
    return {"version": model["version"], "synthetic": True,
            "hourly": hourly, "q": model["q"]}


class Observation(BaseModel):
    forecast: float = Field(gt=0, le=10000)
    observed: int = Field(ge=0, le=10000, strict=True)


class Batch(BaseModel):
    records: list[Observation] = Field(min_length=1, max_length=2000)


@app.post("/api/monitor")
def monitor(batch: Batch):
    errors = [r.observed-r.forecast for r in batch.records]
    n = len(errors)
    return {"mae": sum(map(abs, errors))/n, "bias": sum(errors)/n,
            "coverage": 100*sum(abs(e)<=model["q"]*r.forecast**.5
                                for e,r in zip(errors,batch.records))/n}


app.mount("/", StaticFiles(directory=ROOT, html=True), name="ui")
