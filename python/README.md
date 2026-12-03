# SYNTRIX Python infrastructure

This directory contains the **separate secure Python execution infrastructure**
required by the SYNTRIX architecture. It runs untrusted, data-science workloads
(competition scoring, user code) outside the web application.

## Layout

```
python/
  evaluation-service/
    main.py            FastAPI service: /evaluate, /run, /sql, /health
    sql_sandbox.py     Read-only SQLite runner used by /sql
    requirements.txt   Pinned dependencies
    Dockerfile         Sandbox image (read-only FS, no network, non-root)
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

## Learner code execution — `POST /execute`

The LMS coding exercises use a hardened endpoint that runs learner Python in a
**separate child process** and grades instructor assertions:

```json
{
  "code": "def mean(xs):\n    return sum(xs)/len(xs)\nresult = mean([2,4,6])",
  "tests": [{ "name": "mean([2,4,6])", "code": "mean([2,4,6]) == 4" }]
}
```

Response:

```json
{
  "ok": true,
  "stdout": "",
  "stderr": "",
  "error": null,
  "tests": [{ "name": "mean([2,4,6])", "passed": true, "message": "" }],
  "duration_ms": 42,
  "exit_code": 0
}
```

How the child process is constrained:

| Control | Value |
|---------|-------|
| Interpreter | `python -I` (no user site-packages, no environment influence) |
| Environment | cleared, scratch `HOME`/`TMPDIR`, `MPLBACKEND=Agg` |
| Working directory | fresh temporary directory per run |
| Wall clock | 6 s (process killed, `TimeoutExpired`) |
| CPU / memory / file size / fds | `RLIMIT_CPU=6s`, `RLIMIT_AS=1 GiB`, `RLIMIT_FSIZE=2 MiB`, `RLIMIT_NOFILE=64` |
| Builtins | allow-list only (no `eval`, `exec`, `open`, `__import__` of arbitrary modules) |
| Imports | allow-list: stdlib essentials plus `numpy`, `pandas`, `matplotlib` |
| Network | **blocked by the container**, not by Python — run this service with no outbound network |

The container is the real isolation boundary. Recommended deployment:

```bash
docker build -t syntrix-eval .
docker run --rm -p 8000:8000 \
  --memory=1g --cpus=1 --read-only --tmpfs /tmp \
  --network=none \
  -e SYNTRIX_EVAL_TOKEN="$SYNTRIX_EVAL_TOKEN" \
  syntrix-eval
```

`--network=none` also means the service cannot fetch anything; if you need the
web app to reach it, use a private network with an ingress rule for the app
only, and keep egress disabled.

Then on the web app:

```
PYTHON_EXECUTION_URL=https://eval.internal.syntrix.app
SYNTRIX_EVAL_TOKEN=<same shared secret>
```

`/api/health` reports `services.pythonExecution.configured`. If the URL is not
set, `/api/learning/code/run` answers `503 { configured: false }` and the
editor tells the learner execution is unavailable — nothing is simulated.

## Rate limiting and storage of submissions

`/api/learning/code/run` authenticates the learner, rate limits runs (20/min per
user), sends the exercise's assertions to this service, and stores each graded
attempt in `coding_submissions` (code, pass/fail, per-test results, duration).
The reference solution never leaves the database: `coding_exercises.solution_code`
is revoked from `anon`/`authenticated` at the column level.
