# SYNTRIX Python infrastructure

This directory contains the **separate secure Python execution infrastructure**
required by the SYNTRIX architecture. It runs untrusted, data-science workloads
(competition scoring, user code) outside the web application.

## Layout

```
python/
  evaluation-service/
    main.py            FastAPI service: /evaluate, /run, /health
    requirements.txt   Pinned dependencies
```

## Why it is separate

User-submitted code and large CSV jobs must never execute inside the Next.js
server process. This service is designed to be deployed:

- on its own host/container with no shared filesystem with the web app;
- with resource limits (e.g. `docker run --memory=512m --cpus=1 --read-only`);
- behind a shared-secret token (`SYNTRIX_EVAL_TOKEN`) checked on every call;
- without database credentials — it receives files over HTTP and returns JSON.

## Running locally

```bash
cd python/evaluation-service
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
export SYNTRIX_EVAL_TOKEN=dev-token-change-me
uvicorn main:app --host 0.0.0.0 --port 8000
```

Health check: `curl http://localhost:8000/health`

## Scoring parity

`/evaluate` implements the same metrics as `src/lib/scoring.ts`:

| Metric     | Direction | Notes                              |
|------------|-----------|------------------------------------|
| rmse       | minimise  |                                    |
| mae        | minimise  |                                    |
| mse        | minimise  |                                    |
| mape       | minimise  | zero truth values excluded         |
| r2         | maximise  |                                    |
| accuracy   | maximise  | exact label match                  |
| f1         | maximise  | binary, positive class = 1         |
| auc        | maximise  | rank method with average tie ranks |

Files use CSV columns `id, target` (ground truth) and `id, prediction`
(submissions). Rows are aligned by `id`.

## Integration status

The Next.js submission API (`/api/submissions`) scores with the built-in
TypeScript engine so the platform works standalone. When this service is
deployed, set `PYTHON_EXECUTION_URL` on the web app to route heavy jobs here
(status is reported honestly by `/api/health`).

## Security checklist before production

- [ ] Run as a non-root user in a locked-down container
- [ ] Set a strong `SYNTRIX_EVAL_TOKEN`
- [ ] Network-restrict to the SYNTRIX backend only
- [ ] Keep CPU/memory/time limits enforced at the container level
- [ ] Keep the service free of database credentials
- [ ] Log request metadata only — never store submitted code or data longer than needed
