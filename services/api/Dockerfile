# Optional container image for the SountKyi model service.
# Build:  docker build -t sountkyi-api -f services/api/Dockerfile .
# Run:    docker run --rm -p 8787:8787 -v "$PWD:/workspace" -w /workspace sountkyi-api
# The web app works without this container (Cached mode); the API adds live jobs + Analyst.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgdal-dev gdal-bin libgeos-dev libproj-dev curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace
COPY services/api/requirements.txt /tmp/requirements.txt
RUN pip install --extra-index-url https://download.pytorch.org/whl/cpu -r /tmp/requirements.txt

EXPOSE 8787
CMD ["uvicorn", "app.main:app", "--app-dir", "services/api", "--host", "0.0.0.0", "--port", "8787"]
