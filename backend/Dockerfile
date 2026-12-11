FROM python:3.11-slim

WORKDIR /app

# Install system deps for OpenCV, FFmpeg, PostgreSQL
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libgl1 \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu && \
    pip install --no-cache-dir "numpy>=1.24.0,<2.0.0" -r requirements.txt && \
    pip uninstall -y opencv-python || true && \
    pip install --no-cache-dir --force-reinstall "numpy>=1.24.0,<2.0.0" opencv-python-headless

COPY . .

RUN mkdir -p /opt/venv uploads/evidence uploads/demo uploads/egg_counts cache_tracks && \
    ln -sfn /usr/local/bin /opt/venv/bin

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    YOLO_CONFIG_DIR=/tmp/Ultralytics \
    PATH="/usr/local/bin:/opt/venv/bin:${PATH}"

EXPOSE 8000

CMD ["sh", "-c", "python -m uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
