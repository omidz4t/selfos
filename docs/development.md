# Development Guide

**Last updated:** 2026-07-13

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Rust | stable | Backend API |
| Bun | latest | Frontend package manager + dev server + MCP |
| Python 3 | 3.12+ | Generator, verify scripts, seed |
| uv | optional | Seed script virtualenv (`make seed`) |
| Docker | optional | SSH test server (`make ssh-test`) |

## First-time setup

```bash
make deps             # cargo fetch + bun install (+ mcp/)
make hooks-install    # optional: local-only git hooks (not committed)
make dev              # starts API + UI + MCP + SSH docker
```

Open:

| Service | URL |
|---------|-----|
| Admin UI | http://localhost:8071 |
| Swagger | http://127.0.0.1:8070/swagger-ui/ |
| MCP HTTP | http://127.0.0.1:8072/mcp |

Production-style install (embedded UI binary):

```bash
make install          # builds frontend, cargo install --features embed-frontend
```

## Daily workflow

```bash
make dev              # backend + frontend + MCP (+ SSH docker)
make dev-stop-all     # kill dev servers + SSH test docker
```

Frontend-only (backend already running):

```bash
cd frontend && BACKEND_URL=http://127.0.0.1:8070 bun run dev
```

Backend-only:

```bash
make run              # PORT=8070 via Makefile; TUI if TTY
make run-tui          # force ratatui dashboard preview
make run-headless     # no TUI (same as make dev backend process)
```

### Demo mode

Frontend-only showcase (no live Axum API on `:8070`):

```bash
make dev-demo         # TS + IndexedDB fake API
make dev-demo-wasm    # build wasm/selfos-demo-core, then frontend (Rust WASM store)
make wasm-demo-build  # only compile WASM → frontend/src/demo/wasm-pkg/
```

| Flag | Meaning |
|------|---------|
| `VITE_SELFOS_DEMO=1` | Demo mode (no network API) |
| `VITE_SELFOS_DEMO_WASM=1` | Use Rust WASM core instead of IndexedDB |

Full design: **[demo-fake-backend.md](./demo-fake-backend.md)**.

## Environment variables

| Variable | Default | Used by |
|----------|---------|---------|
| `DATABASE_URL` | `sqlite:selfos.db` | Backend, seed, tests |
| `HOST` | `127.0.0.1` | Backend bind (loopback-only) |
| `PORT` | `3000` in binary; **`8070`** via Makefile | Backend port |
| `BACKEND_PORT` | `8070` | Makefile → sets `PORT` for run/dev |
| `FRONTEND_PORT` | `8071` | Vite dev server |
| `MCP_PORT` | `8072` | MCP Streamable HTTP |
| `BACKEND_URL` | `http://127.0.0.1:8070` | Vite proxy target + `VITE_BACKEND_URL` in dev |
| `SELFOS_API_URL` | `http://127.0.0.1:8070` | MCP → API |
| `VITE_SELFOS_DEMO` / `SELFOS_DEMO` | unset | When `1`/`true`, frontend uses fake API |
| `SELFOS_NO_TUI` | unset | Disable ratatui when set |
| `RUST_LOG` | `selfos_backend=info` | Backend logging |

## Quality gate

```bash
make check            # fmt + clippy + test + verify (+ test-scripts, seed, frontend-test)
```

Individual steps:

| Command | What it does |
|---------|--------------|
| `make fmt` | `cargo fmt` |
| `make clippy` | `cargo clippy --all-targets -- -D warnings` |
| `make test` | `cargo test` |
| `make verify` | Schema parity + admin form check |
| `cd frontend && bun run build` | Production frontend build |

## Verify scripts

### `scripts/verify_schema.py`

Checks that:

- All migration SQL tables/columns match `scripts/generate_entities.py` `ENTITIES` list
- `frontend/src/sections.ts` has a section for every generated entity
- `frontend/src/relations.ts` FK fields align with schema

Runs offline — no backend required.

### `scripts/verify_admin_forms.py`

Checks that every section in `sections.ts` has an OpenAPI `POST` endpoint with a request body schema.

Probes OpenAPI at `http://127.0.0.1:3000` by default and **skips** if that port is down. With `make dev` the API is on **`:8070`**, so either run a process on `:3000` for the live check or accept the skip after schema verify.

## Entity regeneration

After schema or generator changes:

```bash
make generate         # python3 scripts/generate_entities.py
make verify
cargo test
```

**Never hand-edit** `src/entities/*.rs` — changes are overwritten.

See [generator.md](./generator.md).

## Populating data

```bash
make seed                    # default scale (1x)
make seed SCALE=3            # 3× row counts
make seed FRESH=1            # wipe + reseed
make seed SEED=42            # reproducible random data
make seed-colors             # backfill project pastel colors
```

See [seeding.md](./seeding.md). Seed data is synthetic (Faker) — never commit real dumps.

## SSH test fixture

```bash
make ssh-test         # docker SSH on localhost:2222, seeds DB record
make ssh-test-down    # stop container
```

Credentials: `root` / `root`. Used by frontend test-server quick connect.

## MCP (agents)

```bash
make mcp              # print config + health probes
make mcp-http         # MCP HTTP alone on :8072
make mcp-test         # bun tests in mcp/
make mcp-smoke        # smoke script
```

Details: [../mcp/README.md](../mcp/README.md).

## Vite dev proxy

`frontend/vite.config.ts` proxies to `BACKEND_URL`:

| Path | Target |
|------|--------|
| `/api` | REST API |
| `/api-docs` | OpenAPI JSON |
| `/health` | Health check |
| `/ws` | WebSocket (SSH terminal, job logs) |
| `/swagger-ui` | Swagger UI |

## Common issues

### Stale HMR / undefined symbol errors

```bash
make dev-stop-all
rm -rf frontend/node_modules/.vite frontend/dist
make dev
# Hard refresh: Ctrl+Shift+R
```

### Generated entity out of sync

```bash
make generate && make verify
```

### `verify_admin_forms` skips

Start backend on the port the script expects (`:3000` default), or rely on offline `verify_schema.py` under `make verify` when only schema parity matters.

### Database locked / corrupt

```bash
rm selfos.db
make run    # SQLx recreates from migrations
make seed FRESH=1
```

Do not commit `selfos.db` or real backups into the repo.

### Port already in use

```bash
make dev-stop-all
# Or manually: lsof -i :8070 / :8071 / :8072
```

## Project structure (quick map)

| Path | What lives here |
|------|-----------------|
| `src/entities/` | Generated CRUD (42 modules) — do not edit |
| `src/*_wizard/` | Provider import/sync wizards |
| `src/*_dns/` | Live DNS managers |
| `src/*_manager/` | Live instance browsers (Linode, Arvan) |
| `src/deployment/` | App deploy pipeline |
| `src/background_jobs/` | Job store + log streaming |
| `src/blobs/` | File upload/download |
| `src/wallet_sync/` | Public wallet history import |
| `src/exchange_rate_sync/` | Crypto rate refresh |
| `src/ssh/` | WebSocket terminal |
| `src/tui/` | Optional ratatui dashboard |
| `frontend/src/routes/` | TanStack file routes |
| `frontend/src/components/` | UI components |
| `frontend/src/hooks/` | React hooks + context |
| `frontend/src/lib/` | API clients + utilities |
| `frontend/src/form-builder/` | OpenAPI → create forms |
| `migrations/` | SQLx schema migrations |
| `mcp/` | Local MCP server |
| `wasm/selfos-demo-core/` | Demo WASM crate |
| `docs/` | Human documentation |
| `.grok/skills/` | Agent skill prompts |

## Embedded frontend build

Production single-binary mode:

```bash
make install
# or: cargo build --features embed-frontend
```

Serves the built SPA from the Axum process via `src/frontend/` fallback handler.

## Project scripts

| Script | Purpose |
|--------|------|
| `scripts/dev.sh` | Launch backend + frontend + MCP together |
| `scripts/dev-stop-all.sh` | Stop all dev processes |
| `scripts/generate_entities.py` | Entity code generator |
| `scripts/verify_schema.py` | Schema parity check |
| `scripts/verify_admin_forms.py` | OpenAPI form parity |
| `scripts/ensure_test_ssh_server.py` | Insert test SSH server record |
| `scripts/test_generate_entities.py` | Generator unit tests |
| `scripts/write-mcp-dev-config.sh` | Write local MCP client configs |
| `build.rs` | Cargo build script (embed frontend when enabled) |

## Data directories

| Path | Purpose |
|------|---------|
| `selfos.db` | SQLite database (**gitignored** — do not commit) |
| `data/blobs/` | Uploaded binary files (content-addressed; local only) |
| `seed/` | Faker seeder scripts (synthetic data only) |
| `context/` | Third-party API reference SDKs (vendored docs, not secrets) |

## Privacy

When documenting bugs or pasting logs:

- Redact emails, real domain names, wallet addresses, API tokens, and SSH private keys.
- Prefer documentation IPs (`203.0.113.0/24`, `192.0.2.0/24`) and placeholder labels (`example.com`, `person-1`).
- Never paste contents of `selfos.db` or production backups into `docs/`.
