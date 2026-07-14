---
name: selfos-project-map
description: >
  Navigate and implement features in the SelfOS monorepo (Rust Axum API + TanStack React admin UI).
  Use when adding entities, API endpoints, UI sections, dashboard widgets, forms, tags, SSH,
  entity detail pages, or any task that needs to know where code lives. Triggers: "where is",
  "how do I add", "implement feature", "new section", "new entity", "selfos", "this project",
  "/selfos-project-map".
---

# SelfOS Project Map

Personal infrastructure & life-management app. Monorepo at repo root (`backend/` workspace).

| Layer | Stack | Port |
|-------|-------|------|
| API | Rust, Axum, SQLx, SQLite | `:3000` |
| Admin UI | Bun, TanStack Start/Router, Query, Table, shadcn/ui, xterm.js | `:5173` |

**Dev:** `make dev` · **Verify:** `make check` · **Regenerate entities:** `make generate`

**Docs:** `docs/README.md` · **Section registry:** `references/sections-map.md` (34 sections)

## Specialized skills

| Skill | Slash command | When to use |
|-------|---------------|-------------|
| Entity generator | `/selfos-entity-generator` | Migrations, schema, `make generate` |
| Form builder | `/selfos-form-builder` | OpenAPI create forms, AddModal |
| Relations | `/selfos-relations` | `relations.ts`, `entity-relations.ts` |
| Tagging | `/selfos-tagging` | Tags, assignments, tag picker |
| Entity detail | `/selfos-entity-detail` | Record pages, relation **+** |
| Alt+click popups | `/selfos-alt-click` | `SectionLink`, `EntityRecordLink`, preview modals |
| Dashboard | `/selfos-dashboard` | Home page, command palette |
| SSH terminal | `/selfos-ssh` | WebSocket terminal, sessions |
| Server introspect | `/selfos-server-introspect` | Sync from server |
| Provider wizards | `/selfos-provider-wizards` | Cloudflare/Linode/Hetzner/OVH |
| Deployment | `/selfos-deployment` | Madmail/Bedrud deploy pipeline |
| Blobs | `/selfos-blobs` | File upload/download |
| Backend custom | `/selfos-backend-custom` | Non-CRUD Axum modules |
| Testing | `/selfos-testing` | `make check`, smoke tests |
| Documentation | `/selfos-docs` | Update `docs/` guides, api.md |

---

## Directory map

```
backend/
├── src/
│   ├── app.rs              # Router: health, swagger, /api/v1, /ws/ssh
│   ├── entities/           # GENERATED — one .rs per table
│   ├── ssh/                # Sessions API + WebSocket terminal
│   └── server_introspect/  # Background SSH server discovery
├── migrations/
├── docs/                   # architecture, api, frontend, ssh, entity-detail
├── scripts/
│   ├── generate_entities.py
│   ├── verify_schema.py
│   └── dev.sh
└── frontend/src/
    ├── sections.ts         # 34 admin sections
    ├── relations.ts        # FK + taggable types
    ├── lib/entity-relations.ts  # Detail-page incoming relations
    ├── form-builder/       # OpenAPI → forms
    ├── hooks/              # React Query + SSH sessions
    ├── routes/             # /, /$sectionId, /$sectionId/$recordId, /ssh
    └── components/
```

---

## Routes (frontend)

| Path | Purpose |
|------|---------|
| `/` | Dashboard |
| `/$sectionId` | Section list |
| `/$sectionId?add=1` | Create modal |
| `/$sectionId/$recordId` | Entity detail page |
| `/ssh`, `/ssh/$sessionId` | SSH terminal |
| `/groups/$groupId` | Dashboard group |

---

## Data flow

```
SQLite → generate_entities.py → src/entities/*.rs
      → sections.ts + relations.ts + entity-relations.ts
      → OpenAPI → form-builder → AddModal
```

---

## Task recipes

### Add a new entity (full stack)

1. Schema in `migrations/`
2. Entry in `scripts/generate_entities.py`
3. `make generate`
4. Section in `frontend/src/sections.ts`
5. FKs in `relations.ts`; incoming relations in `lib/entity-relations.ts` if needed
6. `make verify && make check`

### UI: section list

| Concern | File |
|---------|------|
| Route | `routes/$sectionId.tsx` |
| List | `section-changelist.tsx`, `section-record-cards.tsx` |
| Create | `add-modal.tsx`, `form-fields.tsx` |
| Detail modal | `record-detail-modal.tsx` |

### UI: entity detail

| Concern | File |
|---------|------|
| Route | `routes/$sectionId.$recordId.tsx` |
| Layout | `entity-detail-page.tsx`, `entity-detail-view.tsx` |
| Relations | `use-entity-detail.ts`, `entity-relations.ts` |
| Relation **+** | `relation-add-button.tsx` (prefilled `AddModal`) |
| Tags | `tag-cell.tsx`, `tag-picker-modal.tsx` |
| Server extras | introspect + SSH in `entity-detail-page.tsx` |

Load `/selfos-entity-detail` for detail-page work.

### UI: SSH terminal

| Concern | File |
|---------|------|
| Routes | `routes/ssh/` |
| Sessions | `hooks/use-ssh-sessions.tsx`, `src/ssh/api.rs` |
| Terminal | `ssh-terminal-view.tsx`, `ssh-terminal-tabs.tsx` |

Load `/selfos-ssh` for terminal work.

### UI: dashboard

| Widget | File |
|--------|------|
| Layout | `routes/index.tsx` |
| Shortcuts | `dashboard-section-cards.tsx`, `lib/dashboard-sections.ts` |
| KPI tiles | `section-cards.tsx`, `hooks/use-dashboard-stats.ts` |
| World map | `dashboard-world-map.tsx` |

### Backend: custom beyond CRUD

- **SSH:** `src/ssh/` (not generated)
- **Introspect:** `src/server_introspect/`
- **Deployment:** `src/deployment/`
- **Blobs:** `src/blobs/`
- **Provider wizards:** `src/{cloudflare,linode,hetzner,ovh}_wizard/`
- **Background jobs:** `src/background_jobs/`
- Entity `.rs` files are overwritten by `make generate` — change generator, not hand-edit.
- Load `/selfos-backend-custom` for new non-CRUD modules.

---

## API quick reference

| Endpoint | Purpose |
|----------|---------|
| `GET/POST /api/v1/{section}` | List / create |
| `GET/PUT/DELETE /api/v1/{section}/{id}` | CRUD |
| `GET/POST /api/v1/ssh-sessions` | Terminal sessions |
| `GET /ws/ssh`, `/ws/ssh/{id}` | WebSocket PTY |
| `POST /api/v1/servers/{id}/introspect` | Server sync job |
| `GET/POST /api/v1/tags`, `/tag-assignments` | Tagging |

---

## UI conventions

- No loading skeletons — empty fallbacks
- Record cards: single click → detail
- Section/relation links: Alt+click → popup modal (`SectionLink` / `EntityRecordLink`; skill `/selfos-alt-click`)
- Relation **+** on detail pages: right side of header, prefilled create
- Tag picker **+**: left of search, auto-assign on create
- Dashboard cards: `w-[225px] h-[180px] flex-none`

---

## Implementation checklist

```
[ ] make verify
[ ] cargo test && cargo clippy -- -D warnings
[ ] cd frontend && bun run build
[ ] Smoke-test with make dev
```

---

## Grep anchors

```bash
rg "incomingRelationsBySection" frontend/src
rg "ssh-sessions" src/ frontend/src
rg "introspect" src/ frontend/src
rg "\"path\":" scripts/generate_entities.py
```