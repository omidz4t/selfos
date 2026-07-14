#!/usr/bin/env bash
# Write local MCP client config for make dev (loopback only).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_PORT="${BACKEND_PORT:-8070}"
MCP_PORT="${MCP_PORT:-8072}"
OUT="${ROOT}/mcp/mcp.dev.json"
CURSOR_DIR="${ROOT}/.cursor"
CURSOR_MCP="${CURSOR_DIR}/mcp.json"

API_URL="http://127.0.0.1:${BACKEND_PORT}"
MCP_HTTP="http://127.0.0.1:${MCP_PORT}/mcp"
ENTRY="${ROOT}/mcp/src/index.ts"

mkdir -p "$(dirname "$OUT")"
mkdir -p "$CURSOR_DIR"

# Primary config: stdio (most clients) + http URL for reference
cat >"$OUT" <<EOF
{
  "apiUrl": "${API_URL}",
  "mcpHttpUrl": "${MCP_HTTP}",
  "localOnly": true,
  "mcpServers": {
    "selfos": {
      "command": "bun",
      "args": ["run", "${ENTRY}"],
      "env": {
        "SELFOS_API_URL": "${API_URL}",
        "BACKEND_PORT": "${BACKEND_PORT}",
        "SELFOS_MCP_ALLOW_WRITES": "true",
        "SELFOS_MCP_ALLOW_DELETES": "false",
        "SELFOS_MCP_ALLOW_DANGEROUS": "false",
        "SELFOS_MCP_ALLOW_REMOTE": "false"
      }
    }
  },
  "mcpServersHttp": {
    "selfos": {
      "url": "${MCP_HTTP}"
    }
  }
}
EOF

# Cursor-compatible mcp.json (stdio, local only)
cat >"$CURSOR_MCP" <<EOF
{
  "mcpServers": {
    "selfos": {
      "command": "bun",
      "args": ["run", "${ENTRY}"],
      "env": {
        "SELFOS_API_URL": "${API_URL}",
        "BACKEND_PORT": "${BACKEND_PORT}",
        "SELFOS_MCP_ALLOW_WRITES": "true",
        "SELFOS_MCP_ALLOW_DELETES": "false",
        "SELFOS_MCP_ALLOW_DANGEROUS": "false",
        "SELFOS_MCP_ALLOW_REMOTE": "false"
      }
    }
  }
}
EOF

echo "Wrote ${OUT}"
echo "Wrote ${CURSOR_MCP}"
