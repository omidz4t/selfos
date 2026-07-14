# Testing

**Last updated:** 2026-07-13

## Backend tests

```bash
make test             # cargo test
make clippy           # lint with warnings denied
make check            # fmt + clippy + test + verify + scripts/seed/frontend gates
```

### Test files

| File | Coverage |
|------|----------|
| `tests/health_test.rs` | `GET /health` |
| `tests/swagger_test.rs` | Swagger UI + OpenAPI JSON |
| `tests/crud_all_entities_test.rs` | CRUD round-trip per entity |
| `tests/all_entities_repository_test.rs` | Repository layer |
| `tests/repository_unit_tests.rs` | Unit tests for repos |
| `tests/schema_coverage_test.rs` | Schema ↔ generator coverage |
| `tests/websocket_ssh_test.rs` | SSH WebSocket handshake |
| `tests/common/mod.rs` | Shared test helpers + DB setup |

Use temp/in-memory DBs only — never point tests at a real personal database.

### Test database

Tests use in-memory or temp SQLite databases via `tests/common/mod.rs`. Migrations applied automatically.

### SSH integration test

`tests/websocket_ssh_test.rs` tests WebSocket upgrade. Optional live test against docker:

```bash
make ssh-test         # start test SSH server
cargo test websocket
make ssh-test-down
```

Docker compose: `tests/ssh/docker-compose.yml`

## Frontend build check

```bash
cd frontend && bun run build
make frontend-test    # when configured in Makefile
```

Build is the primary type-check + bundle verification.

## Schema verification

```bash
make verify
```

| Script | Requires backend | Checks |
|--------|------------------|--------|
| `verify_schema.py` | No | Migration ↔ generator ↔ sections ↔ relations |
| `verify_admin_forms.py` | Yes (script default **`:3000`**) | OpenAPI POST forms for all sections |

Note: `make dev` serves the API on **`:8070`**. The admin-forms script probes `:3000` and skips gracefully if that port is down; schema verify still runs offline.

## MCP tests

```bash
make mcp-test         # bun tests in mcp/
make mcp-smoke        # smoke against local API
```

See [../mcp/README.md](../mcp/README.md). MCP is loopback-only by default.

## Manual smoke tests

After feature work, with `make dev` running (UI **:8071**, API **:8070**):

| Area | Check |
|------|-------|
| Dashboard | `/` loads, counts populate, map renders, attention panel |
| Section list | `/$sectionId` cards/table, search, `?add=1` |
| Entity detail | `/$sectionId/$recordId` properties, relations, tags |
| Provider accounts | Import wizard → poll job → sync → servers on detail |
| Relation **+** | Creates prefilled connection |
| Tag picker **+** | Creates and assigns tag |
| SSH | `/ssh` connect, tab switch, rename, reconnect |
| Server introspect | `/servers/{id}` → Sync from server |
| Command palette | `Ctrl+K` search + navigate + Alt+popup |
| DNS Manager | `/domains/dns-manager` → CRUD a record |
| Linode Manager | `/servers/linode-manager` → instance stats |
| Arvan Manager | `/servers/arvan-manager` → live servers |
| Finance calendar | `/finance/calendar` → events on due dates |
| Finance dashboard | `/finance/dashboard` → asset summary |
| Project manager | `/projects/manager` → project workspace |
| Relation graph | `/relations/graph` → click node navigates |
| Demo mode | `make dev-demo` → lists load without API on `:8070` |

When filing issues, redact personal data (emails, wallet addresses, real hostnames, tokens).
| Deploy | `/deploy/relay` or madmail → job progress + logs |
| Blobs | Upload file → download → blob-reference |
| Settings | `/settings` → export/import database |
| Background jobs | Jobs toast on wizard sync completion |

## CI-equivalent local gate

```bash
make check && cd frontend && bun run build
```