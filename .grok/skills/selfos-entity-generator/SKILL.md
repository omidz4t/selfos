---
name: selfos-entity-generator
description: >
  Add or change SelfOS database entities end-to-end: migrations, generate_entities.py,
  make generate, verify_schema.py, and sections.ts parity. Use when adding a table,
  new entity, schema change, migration, or regenerating src/entities/*.rs.
  Triggers: /selfos-entity-generator, new entity, add table, migration, make generate,
  schema change, generator.
---

# SelfOS Entity Generator

Full docs: `docs/generator.md`, `docs/schema.md`.

**Never hand-edit** `src/entities/*.rs` — they are overwritten by `make generate`.

## Pipeline

```
migrations/00N_*.sql
  → scripts/generate_entities.py (ENTITIES registry)
  → make generate → src/entities/*.rs + mod.rs
  → scripts/verify_schema.py (REFERENCE dict)
  → frontend/src/sections.ts
  → make verify
```

## Entity entry (generate_entities.py)

```python
{
    "name": "Server",
    "table": "servers",
    "path": "servers",
    "filters": [("status", "String")],  # optional query filters
    "fields": [
        ("name", "String", True, None),           # required on create
        ("status", "String", False, "active"),    # optional with default
        ("monthly_cost", "Option<f64>", False, None),
    ],
}
```

Field types: `String`, `Option<String>`, `bool`, `i64`, `Option<i64>`, `Option<f64>`.

Composite keys (`server-projects`, `project-people`): two-part paths and composite DELETE/GET.

## Add a new entity (checklist)

1. **Migration** — `migrations/00N_<name>.sql` with `CREATE TABLE`
2. **Generator** — add entry to `ENTITIES` in `scripts/generate_entities.py`
3. **Verify schema** — add table + columns to `REFERENCE` in `scripts/verify_schema.py`
4. **Regenerate** — `make generate`
5. **OpenAPI** — confirm handlers appear in `src/openapi.rs` (generator usually covers)
6. **Frontend** — add section to `frontend/src/sections.ts`
7. **Relations** — FK map in `relations.ts`; incoming relations in `entity-relations.ts` if needed
8. **Gate** — `make verify && make check`

Load `/selfos-relations` for FK/incoming relation registries.
Load `/selfos-form-builder` for OpenAPI create forms (auto after generate).

## Change existing fields

1. New migration (`ALTER TABLE` or new file)
2. Update `ENTITIES` field list
3. Update `REFERENCE` in `verify_schema.py`
4. `make generate && make verify`

## Generated API shape

```
GET/POST   /api/v1/{path}
GET/PUT/PATCH/DELETE /api/v1/{path}/{id}
```

List supports `?filter=value` for declared filters.

## Tests to update

| File | When |
|------|------|
| `tests/crud_all_entities_test.rs` | New standard entity |
| `tests/schema_coverage_test.rs` | Schema parity |
| `tests/all_entities_repository_test.rs` | Repository coverage |

## Verify

```bash
make generate
make verify
cargo test && cargo clippy -- -D warnings
```