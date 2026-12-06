#!/bin/sh
set -e

if [ ! -f "app/main.py" ]; then
  if [ -d "backend" ] && [ -f "backend/app/main.py" ]; then
    cd backend
  elif [ -d "/app/backend" ] && [ -f "/app/backend/app/main.py" ]; then
    cd /app/backend
  fi
fi

export PATH="/opt/venv/bin:/app/.venv/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
export YOLO_CONFIG_DIR="${YOLO_CONFIG_DIR:-/tmp/Ultralytics}"

for py in /opt/venv/bin/python /app/.venv/bin/python /usr/local/bin/python3 python3 python; do
  if command -v "$py" >/dev/null 2>&1 && "$py" -c "import uvicorn" >/dev/null 2>&1; then
    echo "[START] Launching GioTag API with $py on port ${PORT:-8000}"
    exec "$py" -m uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --workers "${WEB_CONCURRENCY:-1}"
  fi
done

echo "[ERROR] No Python interpreter with uvicorn installed was found in PATH=$PATH" >&2
exit 1
