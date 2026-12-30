# syntax=docker/dockerfile:1

# ─────────────────────────────────────────────────────────────────────────
# Stage 1 — build the React/Vite frontend
# ─────────────────────────────────────────────────────────────────────────
FROM node:24-slim AS frontend-build
WORKDIR /build
COPY herbi-platform/package.json herbi-platform/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY herbi-platform/ ./
RUN npm run build

# ─────────────────────────────────────────────────────────────────────────
# Stage 2 — FastAPI + ML runtime serving API and the built UI
# ─────────────────────────────────────────────────────────────────────────
FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1 \
    TORCH_NUM_THREADS=1 \
    FRONTEND_DIST=/app/frontend_dist \
    PORT=8000

WORKDIR /app/backend

# opencv-headless needs libglib; torch needs libgomp
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl libglib2.0-0 libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
# Install ultralytics with --no-deps so its `opencv-python` requirement cannot
# overwrite opencv-python-headless (GUI OpenCV needs X11/XCB libraries that a
# headless server image does not ship). Its runtime deps are pinned above.
RUN pip install --no-cache-dir -r requirements.txt \
    && pip install --no-cache-dir --no-deps ultralytics==8.4.266

# Runtime backend (seeded state and code; secrets are injected via env vars)
COPY backend/ ./

# YOLOv8m weights (52 MB, 80 COCO classes) are fetched at build time instead
# of being stored in git.
RUN curl -fsSL --retry 3 -o /app/backend/best.pt \
        https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8m.pt \
    && test "$(stat -c%s /app/backend/best.pt)" = "52136884"

# Built UI served by FastAPI for every non-API route
COPY --from=frontend-build /build/dist /app/frontend_dist

RUN useradd --create-home --uid 10001 --shell /usr/sbin/nologin herbi \
    && chown -R herbi:herbi /app
USER herbi

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=90s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:${PORT}/api/health" || exit 1

CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
