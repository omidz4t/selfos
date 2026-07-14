---
name: selfos-testing
description: >
  Run SelfOS verification gates: cargo test, clippy, make verify, frontend build,
  and manual smoke tests. Use before finishing any task, when CI fails, or when
  validating schema/generator/sections parity.
  Triggers: /selfos-testing, make check, make verify, cargo test, smoke test, CI gate.
---

# SelfOS Testing

Full docs: `docs/testing.md`.

## CI-equivalent local gate

```bash
make check                    # fmt + clippy + test + verify
cd frontend && bun run build  # type-check + bundle
```

## Backend

```bash
make test       # cargo test
make clippy     # lint, warnings denied
make fmt        # rustfmt
```

### Test files

| File | Coverage |
|------|----------|
| `tests/health_test.rs` | `GET /health` |
| `tests/swagger_test.rs` | Swagger + OpenAPI JSON |
| `tests/crud_all_entities_test.rs` | CRUD round-trip per entity |
| `tests/all_entities_repository_test.rs` | Repository layer |
| `tests/repository_unit_tests.rs` | Repo unit tests |
| `tests/schema_coverage_test.rs` | Schema ↔ generator |
| `tests/websocket_ssh_test.rs` | SSH WebSocket handshake |
| `tests/hetzner_invoice_import_test.rs` | Hetzner invoice import |
| `tests/common/mod.rs` | Shared DB setup |

Tests use temp/in-memory SQLite; migrations applied automatically.

### SSH integration test

```bash
make ssh-test
cargo test websocket
make ssh-test-down
```

## Schema verification

```bash
make verify
```

| Script | Requires backend | Checks |
|--------|------------------|--------|
| `verify_schema.py` | No | Migration ↔ generator ↔ sections ↔ relations |
| `verify_admin_forms.py` | Yes (`:3000`) | OpenAPI POST forms for all sections |

## Frontend

No automated test suite yet. `bun run build` serves as type-check + bundle verification.

## Manual smoke tests (with `make dev`)

| Area | Check |
|------|-------|
| Dashboard | `/` loads, counts populate |
| Section list | `/$sectionId` cards, search, `?add=1` |
| Entity detail | Properties, relations, tags |
| Relation **+** | Prefilled connection create |
| Tag picker **+** | Create + auto-assign |
| SSH | `/ssh` connect, tab switch, rename |
| Server introspect | Sync from server |
| Command palette | `Ctrl+K` search + navigate |
| Provider wizard | Account import + job poll |
| Deploy | `/deploy` form → progress → result |

## Finish checklist

```
[ ] make verify
[ ] cargo test && cargo clippy -- -D warnings
[ ] cd frontend && bun run build
[ ] Smoke-test affected routes with make dev
```