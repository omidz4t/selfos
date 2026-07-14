# Entity Generator

**Source:** `scripts/generate_entities.py`  
**Output:** `src/entities/*.rs` + `src/entities/mod.rs`  
**Last updated:** 2026-07-13

## Overview

Every CRUD entity is generated from a Python registry — not hand-written. The registry currently defines **38** single-id entities plus **4** composite-key join tables (**42** modules → **42** admin sections). The generator emits:

- Rust struct + `Create`/`Update` request types
- SQLx repository (list, get, create, update, delete)
- Axum route handlers with OpenAPI (`utoipa`) annotations
- Query filter support per entity

Running `make generate` overwrites all entity files.

## Entity entry format

```python
{
    "name": "Server",           # Rust type name (PascalCase)
    "table": "servers",         # SQLite table
    "path": "servers",          # API path segment (/api/v1/servers)
    "filters": [("status", "String"), ("provider_account_id", "i64")],  # optional
    "fields": [
        # (column, rust_type, required_on_create, default)
        ("name", "String", True, None),
        ("status", "String", False, "active"),
        ("monthly_cost", "Option<f64>", False, None),
    ],
}
```

### Field type mapping

| Python type | Rust type | Notes |
|-------------|-----------|-------|
| `String` | `String` | Required text |
| `Option<String>` | `Option<String>` | Nullable text |
| `bool` | `bool` | Stored as INTEGER 0/1 |
| `i64` | `i64` | Integer |
| `Option<i64>` | `Option<i64>` | Nullable FK |
| `Option<f64>` | `Option<f64>` | Decimal (REAL) |

### Composite-key entities

Four join tables use two-part paths:

| Entity | Path pattern |
|--------|--------------|
| `server-projects` | `/{server_id}/{project_id}` |
| `project-people` | `/{project_id}/{person_id}` |
| `project-domains` | `/{project_id}/{domain_id}` |
| `project-dns-records` | `/{project_id}/{dns_record_id}` |

Generator handles these separately in the `ENTITIES` list with composite key fields.

## Workflow: add a new entity

1. **Migration** — add `CREATE TABLE` to `migrations/00N_*.sql`
2. **Generator** — add entry to `ENTITIES` in `generate_entities.py`
3. **Regenerate** — `make generate`
4. **OpenAPI** — check `src/openapi.rs` includes new handlers (generator usually covers this)
5. **Frontend** — add to `frontend/src/sections.ts`
6. **Relations** — update `relations.ts` FK map; `entity-relations.ts` if detail-page incoming relations
7. **Verify** — add table/columns to `REFERENCE` dict in `verify_schema.py`
8. **Test** — `make check`

## Workflow: change fields

1. New migration SQL (ALTER or new file)
2. Update `ENTITIES` field list
3. Update `REFERENCE` in `verify_schema.py`
4. `make generate && make verify`

## Generated API shape

Every standard entity gets:

```
GET    /api/v1/{path}           List (supports ?filter=value)
POST   /api/v1/{path}           Create
GET    /api/v1/{path}/{id}      Get by ID
PUT    /api/v1/{path}/{id}      Full update
PATCH  /api/v1/{path}/{id}      Partial update
DELETE /api/v1/{path}/{id}      Delete
```

## What is NOT generated

| Module | Location | Why |
|--------|----------|-----|
| SSH sessions | `src/ssh/` | WebSocket + persistent PTY |
| Server introspect | `src/server_introspect/` | Background jobs |
| Health | `src/app.rs` | App-level |

These are hand-maintained and mounted in `src/app.rs` alongside `entities::routes()`.

## Custom logic on entities

Prefer:

1. Shared helpers in `src/types.rs` or new `src/services/` module
2. Wrapper routes in `app.rs` for one-off endpoints
3. Post-processing in frontend

Avoid editing generated `.rs` files — update the generator template in `generate_entities.py` instead.

## Verification

`verify_schema.py` cross-checks:

- Migration SQL tables ↔ `ENTITIES` tables
- Column names ↔ field lists
- `sections.ts` ids ↔ entity paths
- `relations.ts` FK fields ↔ schema columns