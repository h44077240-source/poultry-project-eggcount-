FROM node:20-slim AS frontend-builder
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim

WORKDIR /app

# Install system dependencies for OpenCV, FFmpeg, PostgreSQL, and C extensions
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libgl1 \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Install CPU-only PyTorch and Python dependencies into global site-packages
COPY requirements.txt ./requirements.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu && \
    pip install --no-cache-dir "numpy>=1.24.0,<2.0.0" -r requirements.txt && \
    pip uninstall -y opencv-python || true && \
    pip install --no-cache-dir --force-reinstall "numpy>=1.24.0,<2.0.0" opencv-python-headless

# Copy project source and fresh built frontend assets
COPY . .
COPY --from=frontend-builder /frontend/dist /app/backend/static
COPY --from=frontend-builder /frontend/dist /app/dist

# Compatibility symlink so any /opt/venv/bin command also finds global Python & uvicorn
RUN mkdir -p /opt/venv /app/backend/uploads/evidence /app/backend/uploads/demo /app/backend/uploads/egg_counts /app/backend/cache_tracks /app/uploads /app/cache_tracks && \
    ln -sfn /usr/local/bin /opt/venv/bin && \
    chmod +x /app/start.sh

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    YOLO_CONFIG_DIR=/tmp/Ultralytics \
    PATH="/usr/local/bin:/opt/venv/bin:${PATH}"

WORKDIR /app/backend

EXPOSE 8000

CMD ["sh", "/app/start.sh"]
