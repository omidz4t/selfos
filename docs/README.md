# SelfOS Documentation

Personal infrastructure and life-management monorepo: **Rust Axum API** + **TanStack React admin UI** + optional **MCP server** for agents.

## Quick start

```bash
make deps       # cargo fetch + bun install (+ mcp)
make dev        # backend :8070 + frontend :8071 + MCP :8072 + SSH test docker
make check      # fmt + clippy + test + verify (+ frontend tests when configured)
```

| URL | Purpose |
|-----|---------|
| http://localhost:8071 | Admin UI (`make dev`) |
| http://127.0.0.1:8070/swagger-ui/ | API docs |
| http://127.0.0.1:8070/api-docs/openapi.json | OpenAPI (create forms) |
| http://127.0.0.1:8072/mcp | MCP HTTP (agents; local only) |

> **Ports:** `make dev` uses **8070 / 8071 / 8072** (`BACKEND_PORT` / `FRONTEND_PORT` / `MCP_PORT`). Bare `cargo run` without `PORT` still defaults to **3000** in `src/config.rs`. Bind host defaults to **loopback** (`HOST=127.0.0.1`).

## Doc index

### Core

| Document | Contents |
|----------|----------|
| [architecture.md](./architecture.md) | System overview, data flow, repo layout |
| [development.md](./development.md) | Dev workflow, Makefile, troubleshooting |
| [schema.md](./schema.md) | Database tables, relations, migrations |
| [schema.sql](./schema.sql) | Pointer to active SQLite schema (`migrations/`) |
| [api.md](./api.md) | REST + WebSocket endpoints (CRUD + custom modules) |
| [sections-reference.md](./sections-reference.md) | All **42** sections — ids, groups, taggable types |
| [backend-modules.md](./backend-modules.md) | Complete Rust module map (non-generated) |

### Backend

| Document | Contents |
|----------|----------|
| [generator.md](./generator.md) | Entity code generator (`generate_entities.py`) |
| [seeding.md](./seeding.md) | Faker bulk data seeder |
| [testing.md](./testing.md) | Test suite, verification, smoke tests |
| [background-jobs.md](./background-jobs.md) | Job store, log streaming, job types |
| [blobs.md](./blobs.md) | File upload/download, dedup, references |
| [server-introspect.md](./server-introspect.md) | Background SSH server discovery |
| [server-lifecycle.md](./server-lifecycle.md) | Provision, import, introspect, delete |
| [deployment.md](./deployment.md) | Madmail / Bedrud / Chatmail Relay deploy pipeline |
| [provider-wizards.md](./provider-wizards.md) | All 7 cloud/DNS providers |
| [adding-a-provider.md](./adding-a-provider.md) | Step-by-step: integrate a new cloud provider |
| [global-search.md](./global-search.md) | `GET /search` + command palette (`Ctrl+K`) |
| [settings.md](./settings.md) | Theme, database admin, backend connection |
| [../mcp/README.md](../mcp/README.md) | MCP server for agents (tools over local API) |

### Frontend

| Document | Contents |
|----------|----------|
| [frontend.md](./frontend.md) | Routes, components, hooks, UI conventions |
| [demo-fake-backend.md](./demo-fake-backend.md) | Frontend-only demo (`make dev-demo` / WASM) |
| [hooks.md](./hooks.md) | Complete hooks + context provider reference |
| [form-builder.md](./form-builder.md) | OpenAPI-driven create forms |
| [dashboard.md](./dashboard.md) | Home page widgets, command palette |
| [entity-detail.md](./entity-detail.md) | Record pages, relation **+** buttons |
| [relations.md](./relations.md) | Forward/incoming/through relation registries |
| [relation-graph.md](./relation-graph.md) | Interactive entity graph (`/relations/graph`) |
| [tagging.md](./tagging.md) | Polymorphic tags and assignments |
| [ssh.md](./ssh.md) | Browser terminal, WebSocket, sessions |
| [dns-manager.md](./dns-manager.md) | Live DNS workspace (Cloudflare/Porkbun/Arvan) |
| [linode-manager.md](./linode-manager.md) | Live Linode instance browser |
| [arvan-manager.md](./arvan-manager.md) | Live Arvan server browser |
| [finance-calendar.md](./finance-calendar.md) | Invoice due-date calendar |
| [components-reference.md](./components-reference.md) | Major React component catalog |

## Reading paths by task

| I want to… | Start here |
|------------|------------|
| Understand the whole system | [architecture.md](./architecture.md) |
| Find an API endpoint | [api.md](./api.md) |
| Add a database table | [generator.md](./generator.md) → [schema.md](./schema.md) |
| Add a cloud provider | [adding-a-provider.md](./adding-a-provider.md) |
| Work on the UI | [frontend.md](./frontend.md) → [hooks.md](./hooks.md) |
| Showcase UI without Rust | [demo-fake-backend.md](./demo-fake-backend.md) (`make dev-demo`) |
| Link entities on detail pages | [relations.md](./relations.md) → [entity-detail.md](./entity-detail.md) |
| Deploy an app | [deployment.md](./deployment.md) |
| Manage live DNS | [dns-manager.md](./dns-manager.md) |
| Expose tools to an agent | [../mcp/README.md](../mcp/README.md) |
| Run tests before commit | [testing.md](./testing.md) |

## Agent skills

Project-scoped Grok skills live in `.grok/skills/`. Load the matching skill before coding — see [AGENTS.md](../AGENTS.md) for the full table.

| Skill | Slash command | Use when |
|-------|---------------|-------------|
| Project map | `/selfos-project-map` | Finding files, navigation, general features |
| Entity generator | `/selfos-entity-generator` | Migrations, schema, `make generate` |
| Form builder | `/selfos-form-builder` | OpenAPI create forms, AddModal |
| Relations | `/selfos-relations` | FK maps, detail relation groups |
| Tagging | `/selfos-tagging` | Tags, assignments, tag picker |
| Entity detail | `/selfos-entity-detail` | Record pages, relation **+** |
| Dashboard | `/selfos-dashboard` | Home page, command palette |
| SSH terminal | `/selfos-ssh` | WebSocket terminal, sessions |
| Server introspect | `/selfos-server-introspect` | Sync from server |
| Provider wizards | `/selfos-provider-wizards` | All 7 cloud/DNS providers |
| Deployment | `/selfos-deployment` | Madmail/Bedrud/Relay deploy pipeline |
| Blobs | `/selfos-blobs` | File upload/download |
| Backend custom | `/selfos-backend-custom` | Non-CRUD Axum modules |
| Testing | `/selfos-testing` | `make check`, smoke tests |
| Documentation | `/selfos-docs` | Update `docs/` guides, api.md, cross-references |

## Key registries (keep in sync)

```
migrations/*.sql
  → scripts/generate_entities.py → src/entities/*.rs (GENERATED — 42 modules: 38 + 4 composite)
  → frontend/src/sections.ts (42 sections) + relations.ts + lib/entity-relations.ts
  → OpenAPI → form-builder (create forms)
```

Run `make verify` after schema or section changes.

## Dev commands

| Command | Purpose |
|---------|---------|
| `make deps` | Install backend + frontend + MCP dependencies |
| `make install` | Build UI + install `selfos-backend` (embedded UI) to `~/.local/bin` |
| `make dev` | Backend + frontend + local MCP + SSH test docker |
| `make dev-demo` | Frontend only — IndexedDB fake API |
| `make dev-demo-wasm` | Frontend demo via Rust WASM store |
| `make dev-stop-all` | Stop dev servers + SSH test docker |
| `make run` / `make run-tui` | Backend only (TUI if TTY) |
| `make run-headless` | Backend without TUI |
| `make generate` | Regenerate entity Rust modules |
| `make verify` | Schema ↔ generator ↔ sections parity |
| `make seed` | Bulk seed with Faker (`SCALE=1 FRESH=0`) |
| `make ssh-test` | Dummy SSH server on `:2222` |
| `make mcp` | Print local MCP config + health |
| `make check` | fmt + clippy + test + verify (+ related gates) |

## Privacy note for contributors and agents

Documentation must **not** include real personal data from any running database or machine: names, emails, wallet addresses, API tokens, private keys, real project titles, hostnames, or internal IPs beyond RFC documentation ranges (e.g. `203.0.113.0/24`). Use placeholders only.
