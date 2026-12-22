# Shiftcast · Kigali mobility lab

**When would hourly ride requests exceed available capacity?** Shiftcast forecasts 24 hours of demand, compares expected requests with a service limit and shows how forecast errors change under a demand shock.

[Open the interactive planner](https://ines-cod.github.io/shiftcast/) · [Training code](train.py) · [API](app.py) · [Tests](test_app.py)

Try City Centre on Friday with 75 requests per hour of capacity. Switch from dry weather to heavy rain. Then open **Model monitor** and increase demand by 40% to see how the error and coverage respond.

All observations are synthetic. Place names provide context only. The simulation uses invented weather effects and traffic patterns. It contains no customer, driver or employer data and is unsuitable for real dispatch decisions.

## Evaluation

| Metric | Result |
|---|---:|
| Historical zone × weekday × hour mean, MAE | 7.01 requests |
| Poisson regression, MAE | 6.15 requests |
| Empirical coverage of nominal 90% hourly range | 88.9% |

The model reduced mean absolute error by about 12% on the final four simulated weeks. The baseline excludes weather, so this comparison combines feature and model differences. The generator includes hourly peaks and a weather multiplier by design. These results establish performance within the simulation only.

## Design

```mermaid
flowchart LR
  A[26 simulated weeks] --> B[Poisson regression]
  B --> C[Fitted coefficients and calibration]
  C --> D[Browser planner]
  C --> E[FastAPI]
  D --> F[Demand shock replay]
  E --> G[Batch monitoring]
```

1. **Fit** on the first 18 weeks, covering 12,096 zone-hours. A log-link Poisson model learns zone-hour intercepts, weekday and weather effects, and weekend-hour adjustments. Training uses regularised Newton updates in NumPy.
2. **Calibrate** on the next four weeks. Estimate the 90th percentile of absolute residuals divided by the square root of the expected count. Apply that multiplier to each hourly forecast. Coverage is marginal, not simultaneous across hours.
3. **Evaluate** on the last four weeks, or 2,688 zone-hours. The stress test replays the first of these weeks with adjusted observations. This is a simulation of forecast degradation, not live monitoring.
4. **Predict at request time.** The browser and FastAPI independently apply the fitted coefficients and inverse log link. An exported grid of 2,016 means serves as a test reference. Both implementations are checked against the training output to three decimals. The public GitHub Pages app runs inference in the browser, so it works independently of the Python server.

## Verification

[View automated checks](https://github.com/Ines-cod/shiftcast/actions/workflows/checks.yml) for browser and API parity, Docker build and container smoke tests. The service runs locally with the commands below. The interactive link above opens the browser version.

## Run locally

Use Python 3.12. In the repository root run

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Open [the planner](http://127.0.0.1:8000/) or [Swagger UI](http://127.0.0.1:8000/docs). For a containerised deployment use

```sh
docker build -t shiftcast .
docker run --rm -p 127.0.0.1:8000:8000 shiftcast
```

## API examples

```sh
curl -s http://127.0.0.1:8000/api/forecast -H 'Content-Type: application/json' -d '{"zone":"City Centre","day":"Friday","weather":"Light rain"}'
curl -s http://127.0.0.1:8000/api/monitor -H 'Content-Type: application/json' -d '{"records":[{"forecast":42,"observed":48},{"forecast":37,"observed":33}]}'
```

Forecast returns hourly means in local time starting at midnight and the interval multiplier q. Batch monitoring returns mean absolute error, signed bias (observed minus predicted) and coverage. It discards the inputs after scoring. GET /api/health reports version and status. GET /api/metrics reports holdout scores and per-process forecast counters that reset on restart.

## Retrain and test

```sh
python -m pip install numpy==2.3.5 httpx==0.28.1
python train.py
python -m unittest -v
```

Training regenerates docs/model.json with seed 71. Restart the API after regenerating. Tests exercise all 84 daily scenarios, validation errors, counters and monitoring arithmetic. The static UI can also run with python -m http.server 8080 --directory docs.
