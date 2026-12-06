#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PIDS=()

cleanup() {
  echo ""
  echo "Stopping FieldOps AI services..."
  for pid in "${PIDS[@]:-}"; do
    kill "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT INT TERM

if [ ! -d "$ROOT/frontend/node_modules" ]; then
  echo "Installing frontend packages (first run)..."
  npm --prefix "$ROOT/frontend" install
fi

echo "1/3 Starting Spring Boot Backend on http://localhost:7070 ..."
(cd "$ROOT/backend" && ./mvnw spring-boot:run) &
PIDS+=($!)

if command -v uvicorn >/dev/null 2>&1; then
  echo "2/3 Starting Python AI Microservice on http://localhost:8000 ..."
  (cd "$ROOT/ai-service" && uvicorn app.main:app --port 8000) &
  PIDS+=($!)
else
  echo "2/3 Python uvicorn not found; using built-in backend fallback AI."
fi

echo "3/3 Starting Frontend UI on http://localhost:5173 ..."
(cd "$ROOT/frontend" && npm run dev) &
PIDS+=($!)

echo ""
echo "FieldOps AI is running at: http://localhost:5173"
echo "Press Ctrl+C to stop all services."
wait
