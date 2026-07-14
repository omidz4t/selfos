#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

BACKEND_PORT="${BACKEND_PORT:-8070}"
FRONTEND_PORT="${FRONTEND_PORT:-8071}"
MCP_PORT="${MCP_PORT:-8072}"
DATABASE_URL="${DATABASE_URL:-sqlite:selfos.db}"
# Local-only bind by default. Override with HOST=0.0.0.0 for LAN (not recommended).
HOST="${HOST:-127.0.0.1}"
# MCP always talks to loopback API (local machine only)
SELFOS_API_URL="${SELFOS_API_URL:-http://127.0.0.1:${BACKEND_PORT}}"
ENABLE_MCP_HTTP="${ENABLE_MCP_HTTP:-1}"

# Free ports left by a previous crash / partial stop (don't fail if empty)
free_port() {
  local port="$1"
  local pids
  pids="$(lsof -ti ":${port}" 2>/dev/null || true)"
  if [ -z "$pids" ]; then
    return 0
  fi
  echo "Freeing :${port} (pids: ${pids})..."
  # shellcheck disable=SC2086
  kill $pids 2>/dev/null || true
  sleep 0.2
  pids="$(lsof -ti ":${port}" 2>/dev/null || true)"
  if [ -n "$pids" ]; then
    # shellcheck disable=SC2086
    kill -9 $pids 2>/dev/null || true
  fi
}
free_port "$BACKEND_PORT"
free_port "$FRONTEND_PORT"
free_port "$MCP_PORT"

# Ensure MCP deps exist (silent if already installed)
if [ ! -d mcp/node_modules ]; then
  echo "Installing MCP deps (mcp/)..."
  (cd mcp && bun install) || echo "warn: mcp bun install failed" >&2
fi

chmod +x scripts/write-mcp-dev-config.sh
BACKEND_PORT="$BACKEND_PORT" MCP_PORT="$MCP_PORT" bash scripts/write-mcp-dev-config.sh

echo "Backend  → http://localhost:${BACKEND_PORT}"
echo "Frontend → http://localhost:${FRONTEND_PORT}"
echo "MCP HTTP → http://127.0.0.1:${MCP_PORT}/mcp  (local only)"
echo "MCP stdio → bun run ${ROOT}/mcp/src/index.ts"
echo "SSH test → test-server-docker on 127.0.0.1:2222 (root/root)"
echo "Config   → mcp/mcp.dev.json  ·  .cursor/mcp.json"
echo "Press Ctrl+C to stop backend + frontend + MCP (use make dev-stop-all to also stop SSH docker)"

trap 'kill 0' INT TERM

# Headless: make dev already owns the terminal (vite + logs); TUI would fight for the TTY.
DATABASE_URL="$DATABASE_URL" HOST="$HOST" PORT="$BACKEND_PORT" SELFOS_NO_TUI=1 cargo run -- --no-tui &

(
  for _ in $(seq 1 60); do
    if DATABASE_URL="$DATABASE_URL" python3 scripts/ensure_test_ssh_server.py; then
      break
    fi
    sleep 0.5
  done
) &
(
  if [ -n "${ARVAN_API_KEY:-}" ]; then
    health_url="http://127.0.0.1:${BACKEND_PORT}/health"
    for _ in $(seq 1 600); do
      if curl -sf "$health_url" >/dev/null 2>&1; then
        if ! BACKEND_URL="http://127.0.0.1:${BACKEND_PORT}" \
          python3 scripts/ensure_arvan_account.py; then
          echo "arvan ensure failed (see above)" >&2
        fi
        break
      fi
      sleep 0.5
    done
  fi
) &
(
  cd frontend
  FRONTEND_PORT="${FRONTEND_PORT}" BACKEND_URL="http://127.0.0.1:${BACKEND_PORT}" bun run dev
) &

if [ "$ENABLE_MCP_HTTP" = "1" ]; then
  (
    # Wait for API health, then start MCP Streamable HTTP on loopback only
    health_url="http://127.0.0.1:${BACKEND_PORT}/health"
    for _ in $(seq 1 600); do
      if curl -sf "$health_url" >/dev/null 2>&1; then
        break
      fi
      sleep 0.5
    done
    cd mcp
    SELFOS_API_URL="$SELFOS_API_URL" \
      BACKEND_PORT="$BACKEND_PORT" \
      MCP_HOST=127.0.0.1 \
      MCP_PORT="$MCP_PORT" \
      MCP_TRANSPORT=http \
      SELFOS_MCP_ALLOW_REMOTE=false \
      bun run src/index.ts --http
  ) &
fi

wait