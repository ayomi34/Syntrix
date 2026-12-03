# SYNTRIX evaluation + sandbox service.
#
# Build:  docker build -t syntrix-eval python/evaluation-service
# Run:    docker run --rm -p 8000:8000 --memory=1g --cpus=1 --read-only \
#           --tmpfs /tmp --network=none \
#           -e SYNTRIX_EVAL_TOKEN=... syntrix-eval
#
# The run flags are part of the security model: no outbound network, a
# read-only filesystem, a 1 GB / 1 CPU ceiling and a scratch /tmp. Python-level
# restrictions in main.py are defence in depth on top of that container.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    MPLBACKEND=Agg

# Unprivileged user: learner code runs as `sandbox`, not root.
RUN useradd --create-home --uid 10001 sandbox

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY main.py .
COPY sql_sandbox.py .

USER sandbox
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)"

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
