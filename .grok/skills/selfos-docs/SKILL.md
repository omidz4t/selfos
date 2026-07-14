---
name: selfos-docs
description: >
  Update SelfOS project documentation in docs/: keep guides accurate, add missing
  topics, sync cross-references, and align docs with code registries. Use when
  writing or editing docs, updating README index, refreshing api.md, or after
  feature work that changed architecture, APIs, or UI behavior.
  Triggers: /selfos-docs, update docs, documentation, docs/README, write docs,
  refresh documentation, api.md, schema.md.
---

# SelfOS Documentation

Human-facing guides live in `docs/`. Agent skills live in `.grok/skills/` — update skills separately (load the relevant feature skill first, then this one).

## When to update docs

Update `docs/` when a change affects:

- API routes or request/response shapes → `api.md` (+ feature doc if exists)
- Database tables or migrations → `schema.md`, `schema.sql`
- Entity generator workflow → `generator.md`
- Frontend routes, UI conventions → `frontend.md`
- A feature with its own guide (SSH, deployment, etc.)
- Section count or registry → `architecture.md`, `README.md`

Do **not** create new doc files unless the user asks or the feature is large enough to warrant a dedicated guide (follow existing split in `docs/README.md`).

## Doc inventory

| File | Update when |
|------|-------------|
| `README.md` | New doc added, index changes, dev commands |
| `architecture.md` | Repo layout, data flow, custom modules |
| `development.md` | Makefile, dev workflow, troubleshooting |
| `schema.md` | Tables, columns, relations, migrations |
| `schema.sql` | SQL reference copy (sync from migrations) |
| `api.md` | Any REST/WS endpoint change |
| `generator.md` | `generate_entities.py`, `make generate` |
| `seeding.md` | `make seed`, Faker seeder |
| `testing.md` | Test files, `make verify`, smoke tests |
| `server-introspect.md` | Introspect jobs, runner, UI |
| `deployment.md` | Deploy pipeline, Madmail/Bedrud |
| `provider-wizards.md` | Cloudflare/Linode/Hetzner/OVH wizards |
| `adding-a-provider.md` | Integrate a new cloud provider end-to-end |
| `blobs.md` | Upload/download, dedup, blob references |
| `background-jobs.md` | Job store, log streaming, job types |
| `backend-modules.md` | Complete Rust module map |
| `sections-reference.md` | All 42 sections registry |
| `server-lifecycle.md` | Provision, import, introspect, delete |
| `dns-manager.md` | Live DNS workspace |
| `linode-manager.md` | Live Linode instances |
| `arvan-manager.md` | Live Arvan servers |
| `finance-calendar.md` | Invoice calendar |
| `relation-graph.md` | Entity relation graph |
| `global-search.md` | Command palette + search API |
| `settings.md` | Theme, database admin |
| `hooks.md` | Frontend hooks reference |
| `frontend.md` | Routes, components, UI rules |
| `form-builder.md` | OpenAPI forms, field kinds |
| `dashboard.md` | Home page, command palette |
| `entity-detail.md` | Record pages, relation **+** |
| `relations.md` | `relations.ts`, `entity-relations.ts` |
| `tagging.md` | Tags, assignments, tag picker |
| `ssh.md` | Terminal, WebSocket, sessions |
| `frontend-plan.md` | Historical/planning only — rarely updated |

## Source of truth (verify before writing)

| Claim in docs | Verify against |
|---------------|----------------|
| Section list / count | `frontend/src/sections.ts` |
| API paths | `src/app.rs`, `src/openapi.rs`, Swagger UI |
| DB tables | `migrations/`, `scripts/verify_schema.py` |
| Entity fields | `scripts/generate_entities.py` |
| FK / relations | `frontend/src/relations.ts`, `entity-relations.ts` |
| Routes | `frontend/src/routes/` |
| Custom modules | `src/app.rs` router merges |
| Dev commands | `Makefile`, `scripts/dev.sh` |

Run `make verify` after schema/section doc changes.

## Doc conventions

1. **Title** — `# Topic Name` at top
2. **Last updated** — `**Last updated:** YYYY-MM-DD` under title (use today's date)
3. **Relative links** — `[ssh.md](./ssh.md)` within `docs/`
4. **Tables** — prefer tables for file maps, endpoints, registries
5. **Code paths** — backtick repo paths (`src/ssh/api.rs`, `frontend/src/sections.ts`)
6. **No duplication** — link to the canonical doc; don't copy full endpoint lists into multiple files
7. **Prose** — complete sentences; match tone of existing guides

## Update workflow

### After a feature change

1. Identify affected doc(s) from inventory above
2. Read current doc + changed source files
3. Edit doc — facts only, no speculative behavior
4. Bump **Last updated** date
5. If new public API: update `api.md`
6. If new section/entity: update `schema.md`, check `generator.md`
7. Update `docs/README.md` index only if a new file was added
8. Sync `.grok/skills/selfos-project-map/references/sections-map.md` if sections changed
9. Sync matching `.grok/skills/selfos-*` skill if agent instructions changed

### After adding an entity

```
schema.md → generator.md (if workflow changed) → api.md → relations.md (if FKs)
→ entity-detail.md (if detail relations) → README.md (only if new doc)
```

### After adding a custom API module

```
api.md → architecture.md (repo layout + diagram) → feature doc or deployment.md
```

## Cross-references to keep aligned

| File | What to sync |
|------|--------------|
| `docs/README.md` | Doc index, skills table, dev commands |
| `AGENTS.md` | Skills table, section count, key files |
| `.grok/skills/selfos-project-map/SKILL.md` | Skill index, section count |
| `.grok/skills/*/SKILL.md` | `Full docs: docs/….md` line points to right file |

Skills are concise agent prompts; `docs/` are fuller human guides. When they diverge, **code wins** — fix docs to match code.

## api.md structure

Keep these sections in order (add subsections as needed):

1. Standard CRUD pattern
2. Health
3. Resources (one heading per entity, from `sections.ts`)
4. SSH Sessions + WebSocket
5. Deployments
6. Background Jobs
7. Server Introspect
8. Provider wizard endpoints (grouped by provider)
9. Blobs upload/download
10. Error responses

For CRUD resources, note useful query filters. Link to feature docs for complex flows.

## schema.md structure

- Table list grouped by domain (Core, People, Servers, etc.)
- Per-table: columns, types, FKs, indexes
- Migration file references (`migrations/00N_*.sql`)
- Relation diagram or table when helpful

## README.md index

When adding a doc file:

```markdown
| [new-topic.md](./new-topic.md) | One-line description |
```

Place under the correct heading (Core / Backend / Frontend).

## Checklist before finishing

```
[ ] Facts match source-of-truth files (not stale copy-paste)
[ ] Last updated date bumped on every edited file
[ ] api.md updated if endpoints changed
[ ] docs/README.md index updated if new file added
[ ] Cross-links work (relative ./ paths)
[ ] AGENTS.md / skills tables updated if scope changed materially
[ ] make verify passes if schema/sections docs were touched
```

## Grep helpers

```bash
rg "\.route\(" src/ --glob '*.rs' | head
rg "id: '" frontend/src/sections.ts
rg '"path":' scripts/generate_entities.py
rg "Last updated" docs/
```