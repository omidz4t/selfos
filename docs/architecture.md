# SelfOS Architecture

**Last updated:** 2026-07-13

## Overview

SelfOS is a personal infrastructure and life-management platform. A single SQLite database backs a Rust REST API and a React admin UI for managing providers, servers, domains, billing, people, projects, credentials, blobs, and activity logs. An optional MCP server exposes the same local API to coding agents.

```
┌──────────────────────────────────────────────────────────────────┐
│  TanStack React UI (:8071 via make dev)                          │
│  Dashboard · Section lists · Entity detail · Managers · SSH    │
└──────────────────────────┬───────────────────────────────────────┘
                           │ HTTP / WS (Vite proxy → :8070)
┌──────────────────────────▼───────────────────────────────────────┐
│  Rust Axum API (:8070 via make dev; PORT default 3000 bare)      │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │ entities/   │  │ ssh/         │  │ background_jobs/     │   │
│  │ (42 modules)│  │ sessions+WS  │  │ deployments, sync    │   │
│  └─────────────┘  └──────────────┘  └──────────────────────┘   │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │ *_wizard/   │  │ *_dns/       │  │ blobs/ deployment/   │   │
│  │ 7 providers │  │ live DNS     │  │ introspect/ wallets  │   │
│  └─────────────┘  └──────────────┘  └──────────────────────┘   │
│  Optional: ratatui TUI on TTY · MCP HTTP :8072 (local only)      │
└──────────────────────────┬───────────────────────────────────────┘
                           │ SQLx
┌──────────────────────────▼───────────────────────────────────────┐
│  SQLite (selfos.db) + data/blobs/ filesystem                       │
└────────────────────────────────────────────────────────────────────┘
```

## Repository layout

```
backend/
├── src/
│   ├── main.rs, lib.rs, app.rs      # Entry, router assembly
│   ├── config.rs, db.rs, state.rs   # Config, pool, shared state
│   ├── openapi.rs                   # utoipa OpenAPI doc
│   ├── tui/                         # Optional ratatui dashboard
│   ├── entities/                    # GENERATED — 42 entity modules
│   ├── ssh/                         # WebSocket terminal + session API
│   ├── server_introspect/           # SSH-based server discovery jobs
│   ├── background_jobs/             # Job store + log streaming
│   ├── blobs/                       # File upload/download + dedup
│   ├── deployment/                  # Madmail/Bedrud/Relay deploy pipeline
│   ├── wallet_sync/                 # Public-chain wallet history import
│   ├── exchange_rate_sync/          # Crypto USD rate refresh
│   ├── cloudflare_wizard/           # CF account import + zone sync
│   ├── cloudflare_dns/              # Live Cloudflare DNS CRUD
│   ├── porkbun_wizard/              # Porkbun import + webhooks
│   ├── porkbun_dns/                 # Live Porkbun DNS CRUD
│   ├── linode_wizard/               # Linode import, provision, invoices
│   ├── linode_manager/              # Live Linode instance operations
│   ├── hetzner_wizard/              # Hetzner import, provision, invoices
│   ├── ovh_wizard/                  # OVH import + server sync
│   ├── azure_wizard/                # Azure OAuth + VM import
│   ├── arvan_wizard/                # Arvan import + billing stats
│   ├── arvan_dns/                   # Live Arvan DNS CRUD
│   ├── arvan_manager/               # Live Arvan server browser
│   ├── global_search/               # Cross-entity search
│   ├── database_admin/              # SQLite backup/restore
│   ├── me_person/                   # Current user identity
│   └── *_account_delete/            # Per-provider cascade delete
├── migrations/                      # SQLx migrations (41 files: 001–041)
├── scripts/
│   ├── generate_entities.py         # Entity generator (source of truth)
│   ├── verify_schema.py             # Parity checks
│   ├── dev.sh / dev-stop-all.sh     # Dev server launchers
│   └── ensure_test_ssh_server.py    # SSH test fixture
├── tests/                           # Integration tests
├── seed/                            # Faker bulk seeder (uv)
├── mcp/                             # Local MCP server (Bun)
├── wasm/selfos-demo-core/           # Optional WASM demo store
├── docs/                            # This documentation
└── frontend/
    └── src/
        ├── sections.ts              # 42 admin sections
        ├── relations.ts             # FK field → API path
        ├── lib/entity-relations.ts  # Incoming relation graph (detail pages)
        ├── form-builder/            # OpenAPI → create forms
        ├── hooks/                   # React Query hooks + context providers
        ├── routes/                  # TanStack file routes
        └── components/              # UI components
```

## Data pipeline

1. **Schema** — `migrations/*.sql` defines tables and indexes.
2. **Generator** — `scripts/generate_entities.py` emits `src/entities/*.rs` with CRUD handlers and OpenAPI annotations.
3. **Frontend registry** — `frontend/src/sections.ts` maps URL slugs to API paths (42 sections).
4. **Forms** — OpenAPI at `/api-docs/openapi.json` drives `form-builder/` for create modals.
5. **Verify** — `make verify` checks schema, generator, sections, and form parity.

## API surface

### Generated CRUD (42 entity modules → 42 sections)

`scripts/generate_entities.py` defines **38** single-id entities plus **4** composite-key join tables. Every entity exposes:

- `GET/POST /api/v1/{section}`
- `GET/PUT/PATCH/DELETE /api/v1/{section}/{id}` (or two-segment composite paths)

Composite-key tables use two-segment paths. Full resource list: [api.md](./api.md#resources).

### Custom modules

| Module | Endpoints | Purpose |
|--------|-----------|---------|
| `ssh` | `/api/v1/ssh-sessions`, `/ws/ssh` | Persistent terminal tabs |
| `server_introspect` | `POST /servers/{id}/introspect` | Background SSH discovery |
| `background_jobs` | `/background-jobs`, `/ws/job-logs/{id}` | Job tracking + logs |
| `blobs` | `/blobs/upload`, `/blobs/{id}/download` | Binary file storage |
| `deployment` | `/deployments`, `/deployment-jobs/{id}` | App provisioning |
| `wallet_sync` | `/wallets/{id}/sync`, `/people/{id}/ensure-wallet` | Public wallet history |
| `exchange_rate_sync` | `/exchange-rates/sync-crypto` | Crypto USD rates |
| `global_search` | `/search` | Cross-entity search |
| `database_admin` | `/database/info`, `/export`, `/import`, `/wipe` | SQLite admin |
| `me_person` | `/me`, `/me/sync-local-keys` | User identity |
| `*_wizard/` (7) | Preview/import/sync per provider | Cloud provider integration |
| `*_dns/` (3) | Live DNS CRUD | DNS Manager UI |
| `linode_manager` / `arvan_manager` | Live instance ops | Provider manager UIs |
| `*_account_delete/` (7) | Delete preview + cascade | Per provider account |

See [api.md](./api.md), [ssh.md](./ssh.md), [provider-wizards.md](./provider-wizards.md), [blobs.md](./blobs.md), [background-jobs.md](./background-jobs.md), [../mcp/README.md](../mcp/README.md).

## Frontend architecture

### Routing

| Route | Page |
|-------|------|
| `/` | Dashboard (stats, shortcuts, map, attention panel) |
| `/$sectionId` | Section list (cards/table) |
| `/$sectionId?add=1` | List + create modal |
| `/$sectionId/$recordId` | Entity detail page |
| `/groups/$groupId` | Dashboard group drill-down |
| `/settings/` | Database admin, backend connection |
| `/settings/modules` | Sidebar module visibility |
| `/finance/calendar` | Invoice/renewal calendar |
| `/finance/dashboard` | Finance asset dashboard |
| `/projects/manager`, `/projects/manager/$projectId` | Project manager workspace |
| `/relations/graph` | Entity relation graph |
| `/ssh`, `/ssh/$sessionId` | SSH terminal workspace |
| `/domains/dns-manager/$domainId` | Live DNS workspace |
| `/servers/linode-manager/$accountId` | Live Linode instances |
| `/servers/arvan-manager/$accountId` | Live Arvan servers |
| `/deploy`, `/deploy/$appId` | Deployment wizard (madmail/bedrud/relay) |
| `/deploy/jobs/$jobId` | Deployment progress |
| `/deploy/services/$jobId` | Deployed service detail |
| `/azure/oauth/callback` | Azure OAuth popup callback |

Full route inventory: [frontend.md](./frontend.md).

### State

- **TanStack Query** — server data (`section-list`, `entity-detail`, `tags`, `ssh-sessions`, …)
- **React context** — `SshSessionsProvider`, `JobsProvider`, command palette, popup modals
- **Cookies** — sidebar open/closed preference

### UI conventions

- No loading skeletons on section lists — empty/zero fallbacks
- Record cards: single click → detail modal; full page at `/$sectionId/$recordId`
- Section links: click navigates; Alt+click → popup modal
- Relation sections on detail pages: **+** on the right opens prefilled create modal
- Dashboard/manager cards: fixed **225×180px**
- Page transitions via `page-transition.tsx` (respects `prefers-reduced-motion`)

See [frontend.md](./frontend.md), [entity-detail.md](./entity-detail.md), [relations.md](./relations.md), [tagging.md](./tagging.md), [dashboard.md](./dashboard.md).

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `sqlite:selfos.db` | SQLite connection |
| `HOST` | `127.0.0.1` | API bind address (loopback-only by default) |
| `PORT` | `3000` (binary); `8070` via `make dev` / `make run` | API port |
| `FRONTEND_PORT` | `8071` | Vite dev server (`make dev`) |
| `MCP_PORT` | `8072` | MCP HTTP (`make dev`) |
| `RUST_LOG` | `selfos_backend=info` | Log level |
| `BACKEND_URL` | `http://127.0.0.1:8070` | Frontend Vite proxy target in Makefile/dev |
| `SELFOS_NO_TUI` / `--no-tui` | unset | Disable ratatui dashboard |

Set `HOST=0.0.0.0` only when you intentionally need LAN access (TUI warns when exposed).

## Adding a new entity (checklist)

1. Add table to `migrations/`.
2. Add entry to `scripts/generate_entities.py`.
3. `make generate`
4. Add section to `frontend/src/sections.ts`.
5. Update `frontend/src/relations.ts` if FK fields exist.
6. Update `frontend/src/lib/entity-relations.ts` if detail-page incoming relations needed.
7. `make verify && make check && cd frontend && bun run build`

For cloud providers, see [adding-a-provider.md](./adding-a-provider.md).

Further reading: [development.md](./development.md), [generator.md](./generator.md), [form-builder.md](./form-builder.md), [seeding.md](./seeding.md), [testing.md](./testing.md), [server-introspect.md](./server-introspect.md), [deployment.md](./deployment.md).
