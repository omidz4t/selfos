#!/usr/bin/env bash
set -euo pipefail

BACKEND_PORT="${BACKEND_PORT:-8070}"
FRONTEND_PORT="${FRONTEND_PORT:-8071}"
MCP_PORT="${MCP_PORT:-8072}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

kill_port() {
  local port="$1"
  local pids=""

  pids="$(lsof -ti ":${port}" 2>/dev/null || true)"
  if [ -z "$pids" ]; then
    return 0
  fi

  echo "Stopping processes on :${port}..."
  # shellcheck disable=SC2086
  kill $pids 2>/dev/null || true
  sleep 0.2

  pids="$(lsof -ti ":${port}" 2>/dev/null || true)"
  if [ -n "$pids" ]; then
    # shellcheck disable=SC2086
    kill -9 $pids 2>/dev/null || true
  fi
}

kill_matching() {
  local pattern="$1"
  local label="$2"
  local pids=""

  pids="$(pgrep -f "$pattern" 2>/dev/null || true)"
  if [ -z "$pids" ]; then
    return 0
  fi

  echo "Stopping ${label}..."
  # shellcheck disable=SC2086
  kill $pids 2>/dev/null || true
}

kill_port "$BACKEND_PORT"
kill_port "$FRONTEND_PORT"
kill_port "$MCP_PORT"
# Legacy defaults from older dev setups / direct `bun run dev`
kill_port 3000
kill_port 5173

kill_matching "scripts/dev.sh" "dev.sh"
kill_matching "target/debug/selfos-backend" "selfos-backend (debug)"
kill_matching "target/release/selfos-backend" "selfos-backend (release)"
kill_matching "cargo run" "cargo run"
kill_matching "${ROOT}/frontend.*bun run dev" "frontend dev server"
kill_matching "${ROOT}/mcp/src/index.ts" "selfos MCP"
kill_matching "mcp/src/index.ts --http" "selfos MCP http"

if command -v docker >/dev/null 2>&1; then
  echo "Stopping SSH test docker compose..."
  docker compose -f "${ROOT}/tests/ssh/docker-compose.yml" down --remove-orphans \
    >/dev/null 2>&1 || true
fi

echo "All dev processes stopped."