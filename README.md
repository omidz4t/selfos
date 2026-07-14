# SelfOS

**Personal infrastructure and life-management platform** — one local SQLite database, a Rust API, and a React admin UI for servers, DNS, billing, people, projects, deploys, SSH, and more.

```
┌─────────────────────────────────────────────────────────────┐
│  Admin UI (TanStack + shadcn)          localhost:8071       │
│  Dashboard · sections · managers · SSH · deploy · search    │
└───────────────────────────┬─────────────────────────────────┘
                            │ HTTP / WebSocket
┌───────────────────────────▼─────────────────────────────────┐
│  Rust Axum API                     localhost:8070           │
│  Generated CRUD · wizards · jobs · blobs · OpenAPI          │
└───────────────────────────┬─────────────────────────────────┘
                            │
              SQLite (selfos.db)  +  data/blobs/
```

Deep dives live under [`docs/`](docs/README.md). Agent instructions: [`AGENTS.md`](AGENTS.md).

---

## Features

| Area | What you get |
|------|----------------|
| **Entity admin** | ~40 sections with list/detail, relations, tags, OpenAPI-driven create forms |
| **Cloud providers** | Cloudflare, Linode, Hetzner, OVH, Azure, Arvan, Porkbun — import, sync, invoices |
| **DNS managers** | Live zone/record editing against provider APIs |
| **Servers** | Inventory, geolocation, SSH credentials, introspect (“sync from server”) |
| **SSH terminal** | Browser PTY over WebSocket, multi-tab sessions |
| **Deployment** | Madmail / Bedrud / relay provisioning pipelines with job progress |
| **Finance** | Invoices, wallet txs, payouts, calendar of due dates |
| **People & projects** | Contacts, groups, project manager, tags |
| **Blobs** | Content-addressed file upload/download |
| **MCP** | Local agent tools over the same API (~80+ tools) |
| **TUI** | Optional ratatui dashboard when running on a TTY |
| **Demo mode** | Frontend-only fake backend (IndexedDB or WASM) for UI work without Rust |

---

## Requirements

| Tool | Notes |
|------|--------|
| **Rust** (stable) | `cargo`, edition 2021 |
| **Bun** | Frontend + MCP package manager/runtime |
| **Make** | Task runner |
| **SQLite** | Default `DATABASE_URL=sqlite:selfos.db` |
| **Docker** (optional) | Dummy SSH test server (`make ssh-test`) |
| **GPG** (optional) | Commit signing; hooks expect signing subkey `97DE2F1DB2A388D2` |

---

## Quick start

```bash
# 1. Dependencies
make deps

# 2. Local git hooks (forbidden-word scan, block DBs/build artifacts, GPG)
make hooks-install

# 3. Full stack: API :8070 + UI :8071 + MCP :8072 + SSH test docker
make dev
```

| Service | URL |
|---------|-----|
| **Admin UI** | http://localhost:8071 |
| **API** | http://127.0.0.1:8070 |
| **Swagger UI** | http://localhost:8070/swagger-ui/ |
| **OpenAPI JSON** | http://localhost:8070/api-docs/openapi.json |
| **MCP HTTP** | http://127.0.0.1:8072/mcp |

Stop everything:

```bash
make dev-stop-all
```

### Frontend only (no Rust)

Useful for UI demos and seed walkthroughs — see [`docs/demo-fake-backend.md`](docs/demo-fake-backend.md).

```bash
make dev-demo        # IndexedDB fake API
make dev-demo-wasm   # same + Rust WASM store (builds wasm first)
make demo-pages-build  # static WASM demo for GitHub Pages (BASE_PATH=/repo/ optional)
```

**Publish demo to GitHub Pages:** workflow [`.github/workflows/demo-pages.yml`](.github/workflows/demo-pages.yml) builds the WASM demo SPA and deploys on push to `main`/`master` (or via **Actions → Deploy demo (WASM) to GitHub Pages**). Enable once under **Settings → Pages → Source: GitHub Actions**.
### Single binary (embedded UI)

```bash
make install
# → ~/.local/bin/selfos-backend  (HOST/PORT/DATABASE_URL env supported)
make run-tui         # API + ratatui dashboard on a TTY
```

---

## Common commands

```bash
make help            # full list
make check           # fmt + clippy + tests + schema verify
make generate        # regenerate src/entities/*.rs from migrations
make verify          # schema ↔ generator ↔ sections parity
make seed            # bulk Faker data (SCALE=1 FRESH=0)
make ssh-test        # dummy SSH on :2222 (root/root)
make mcp             # print MCP config + health probe
make clean           # build artifacts
```

| Variable | Default | Purpose |
|----------|---------|---------|
| `BACKEND_PORT` | `8070` | API listen port |
| `FRONTEND_PORT` | `8071` | Vite dev server |
| `MCP_PORT` | `8072` | MCP Streamable HTTP |
| `DATABASE_URL` | `sqlite:selfos.db` | SQLx connection |
| `HOST` | `127.0.0.1` | Bind address (local only by default) |

---

## Architecture

Entities are **generated**, not hand-written:

```
migrations/*.sql
  → scripts/generate_entities.py  →  src/entities/*.rs   (GENERATED)
  → frontend/src/sections.ts + relations.ts + entity-relations.ts
  → OpenAPI  →  form-builder create forms
```

After schema or section changes:

```bash
make generate && make verify
```

**Custom (non-CRUD) backend modules** live under `src/` — SSH, introspect, deployment, blobs, provider wizards, background jobs. They are mounted in `src/app.rs`.

```
.
├── migrations/          # SQLx migrations (source of truth for tables)
├── scripts/             # generator, verify, seed helpers, git hooks installer
├── src/
│   ├── entities/        # GENERATED CRUD modules — do not hand-edit
│   ├── ssh/             # sessions + WebSocket PTY
│   ├── server_introspect/
│   ├── deployment/
│   ├── blobs/
│   ├── background_jobs/
│   └── *_wizard/        # cloud/DNS provider integrations
├── frontend/            # TanStack Start/Router, React Query, shadcn, xterm
├── mcp/                 # Bun MCP server (local agents)
├── wasm/selfos-demo-core/  # optional demo WASM store
├── seed/                # Python/uv Faker seeder
├── tests/               # integration + coverage tests
└── docs/                # full documentation set
```

### UI routes (high level)

| Path | Purpose |
|------|---------|
| `/` | Dashboard (KPIs, shortcuts, map, command palette) |
| `/$sectionId` | Section list; `?add=1` opens create modal |
| `/$sectionId/$recordId` | Entity detail + relations |
| `/ssh`, `/ssh/$sessionId` | Terminal workspace |
| `/deploy`, `/deploy/jobs/{jobId}` | Deployment pipeline |
| `/groups/$groupId` | Dashboard group drill-down |

---

## Git hooks & safety

Hooks are **local only** (written to `.git/hooks`, never committed):

```bash
make hooks-install
```

| Hook | Role |
|------|------|
| **pre-commit** | Block personal identifiers; reject SQLite DBs and build trees; GPG signing-key check |
| **pre-push** | Require `user.signingkey=97DE2F1DB2A388D2` and signed personal commits |

**Never commit**

- `*.db` / SQLite sidecars and backups (`selfos.db`, `*.db-wal`, `*.db.pre-*`, …)
- Build output (`target/`, `node_modules/`, `dist/`, WASM pkg builds)
- Secrets (`.env` — use `.env.example` as a template)
- Runtime `data/` and local `context/` reference material

See [`.gitignore`](.gitignore).

---

## Development notes

- **Entity IDs** use `{3-letter}_{20 base36}` form; keep generators and demo seeds consistent.
- **No loading skeletons** in the UI — prefer empty/zero fallbacks.
- **Section / record links** use `SectionLink` / `EntityRecordLink` (click navigates, Alt+click popup).
- **Parity gate:** `make verify` after migrations or `sections.ts` changes.
- **Full gate:** `make check` (fmt, clippy `-D warnings`, tests, verify).

Troubleshooting (stale HMR, regenerate, SSH fixture): [`docs/development.md`](docs/development.md).

---

## Documentation

| Start here | When |
|------------|------|
| [docs/README.md](docs/README.md) | Full doc index |
| [docs/architecture.md](docs/architecture.md) | System map |
| [docs/development.md](docs/development.md) | Day-to-day workflow |
| [docs/schema.md](docs/schema.md) | Tables & relations |
| [docs/api.md](docs/api.md) | REST + WebSocket |
| [docs/demo-fake-backend.md](docs/demo-fake-backend.md) | Frontend-only demo |
| [docs/deployment.md](docs/deployment.md) | App deploy pipeline |
| [docs/ssh.md](docs/ssh.md) | Browser SSH |
| [mcp/README.md](mcp/README.md) | MCP tools |

Agent skills (Grok): `.grok/skills/` — see the table in [`AGENTS.md`](AGENTS.md).

---

## License

This project is licensed under the **GNU Affero General Public License v3.0** (AGPL-3.0).

See [`LICENSE`](LICENSE) for the full text.

In short: you may use, study, share, and modify SelfOS; if you run a modified version as a network service, you must offer the corresponding source to its users.
