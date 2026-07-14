# SelfOS — Agent Instructions

Personal infrastructure & life-management monorepo: **Rust Axum API** (`:8070` via `make dev`) + **TanStack React admin UI** (`:8071`) + **MCP** (`:8072`).

Full documentation: [`docs/README.md`](docs/README.md) — guides covering architecture, dev workflow, generator, forms, relations, tags, dashboard, SSH, introspect, seeding, and testing.

## Skills (load before coding)

Skills live in `.grok/skills/`. Read the matching `SKILL.md` when the task fits.

| Skill | Slash command | When to use |
|-------|---------------|-------------|
| Project map | `/selfos-project-map` | Finding files, navigation, general features |
| Entity generator | `/selfos-entity-generator` | Migrations, schema, `make generate`, new entities |
| Form builder | `/selfos-form-builder` | OpenAPI create forms, AddModal, form-fields |
| Relations | `/selfos-relations` | `relations.ts`, `entity-relations.ts`, FK links |
| Tagging | `/selfos-tagging` | Tags, assignments, tag picker |
| Entity detail | `/selfos-entity-detail` | Record pages, relation **+**, introspect UI |
| Alt+click popups | `/selfos-alt-click` | `SectionLink`, `EntityRecordLink`, preview modals |
| Dashboard | `/selfos-dashboard` | Home page, KPI tiles, command palette |
| SSH terminal | `/selfos-ssh` | WebSocket terminal, sessions, tabs, xterm |
| Server introspect | `/selfos-server-introspect` | Sync from server, discovery jobs |
| Provider wizards | `/selfos-provider-wizards` | Cloudflare/Porkbun/Linode/Hetzner/OVH/Azure/Arvan |
| Deployment | `/selfos-deployment` | Madmail/Bedrud deploy pipeline |
| Blobs | `/selfos-blobs` | File upload/download, blob references |
| Backend custom | `/selfos-backend-custom` | Non-CRUD Axum modules, background jobs |
| Testing | `/selfos-testing` | `make check`, `make verify`, smoke tests |
| Documentation | `/selfos-docs` | Update `docs/` guides, api.md, cross-references |

Start with `/selfos-project-map` when unsure which skill applies.

## Before coding

1. Load the relevant skill above.
2. Section registry: `frontend/src/sections.ts` (42 sections).
3. Schema: `docs/schema.md`, `migrations/`.
4. Architecture: `docs/architecture.md` · Dev workflow: `docs/development.md`.
5. Task-specific: `docs/relations.md`, `docs/tagging.md`, `docs/form-builder.md`, `docs/generator.md`, `docs/adding-a-provider.md`.

## Dev commands

```bash
make install       # cargo fetch + bun install (+ mcp)
make hooks-install # local-only .git/hooks (forbidden words, block DBs/build, GPG)
make dev           # backend :8070 + frontend :8071 + MCP :8072 (local only) + SSH docker
make dev-demo      # frontend only — IndexedDB fake API (docs/demo-fake-backend.md)
make dev-demo-wasm # build wasm/selfos-demo-core then frontend (Rust WASM store)
make wasm-demo-build  # compile WASM → frontend/src/demo/wasm-pkg/
make dev-stop-all  # stop backend, frontend, MCP, SSH test docker
make check         # fmt + clippy + test + verify
make generate      # regenerate src/entities/*.rs
make verify        # schema ↔ generator ↔ sections parity
make ssh-test      # dummy SSH server on :2222
make mcp           # print local MCP config + health
```

**Git hooks** (local only — never committed): `make hooks-install` writes into `.git/hooks` (not the worktree). Pre-commit rejects personal identifiers, SQLite DBs anywhere, and build artifacts; pre-push requires GPG-signed commits for your author email.

Frontend only: `cd frontend && BACKEND_URL=http://127.0.0.1:8070 bun run dev`

## Architecture (short)

```
migrations/001_schema.sql
  → scripts/generate_entities.py → src/entities/*.rs (GENERATED — do not hand-edit)
  → frontend/src/sections.ts + relations.ts + lib/entity-relations.ts
  → OpenAPI /api-docs/openapi.json → form-builder (create forms)
```

Custom backend modules (not generated): `src/ssh/`, `src/server_introspect/`, `src/deployment/`, `src/blobs/`, `src/*_wizard/`, `src/background_jobs/`.

**MCP server** (local-only by default): `mcp/` — Bun + `@modelcontextprotocol/sdk`. Started by **`make dev`** on `http://127.0.0.1:8072/mcp` (stdio for Cursor via `.cursor/mcp.json`). ~84 tools (includes **payouts** CRUD + `payout_summary`). Docs: [`mcp/README.md`](mcp/README.md). `make mcp` · `make mcp-http` · `make mcp-test` · `make mcp-smoke`.

**Standalone TUI:** built `selfos-backend` opens a **ratatui** dashboard when run on a TTY (`q` quit). Preview with **`make run-tui`**. Disable with `--no-tui` / `SELFOS_NO_TUI=1` (`make dev` uses headless).

**Adding an entity:** schema → `generate_entities.py` → `make generate` → `sections.ts` → `relations.ts` → `entity-relations.ts` (if detail relations) → `make verify`. Load `/selfos-entity-generator`.

## Routes

| Path | Purpose |
|------|---------|
| `/` | Dashboard |
| `/$sectionId` | Section list; `?add=1` opens create modal |
| `/$sectionId/$recordId` | Entity detail page |
| `/ssh`, `/ssh/$sessionId` | SSH terminal workspace |
| `/deploy`, `/deploy/jobs/{jobId}` | App deployment pipeline |
| `/groups/$groupId` | Dashboard group drill-down |

## Backend rules

- Entity modules in `src/entities/` are **generated** — edit `scripts/generate_entities.py`, then `make generate`.
- API routes nest under `/api/v1/{section}` via `src/entities/mod.rs`.
- Custom modules mounted in `src/app.rs` — load `/selfos-backend-custom` for new endpoints.
- SSH: `src/ssh/` — sessions REST + `/ws/ssh` WebSocket.
- Introspect: `src/server_introspect/` — `POST /api/v1/servers/{id}/introspect`.
- Run `cargo fmt`, `cargo clippy -- -D warnings`, `cargo test` before finishing.
- SQLite: `DATABASE_URL=sqlite:selfos.db` (default).

## Frontend rules

- **Stack:** Bun, TanStack Start/Router, TanStack Query/Table, shadcn/ui, Tailwind v4, xterm.js.
- **Data:** `frontend/src/lib/api.ts`. Forms from OpenAPI via `form-builder/`.
- **No loading skeletons** — empty/zero fallbacks.
- **Record cards:** single click opens detail modal; full page at `/$sectionId/$recordId`.
- **Section/relation links:** click navigates; Alt+click opens popup modal. Use `SectionLink` / `EntityRecordLink` (skill `/selfos-alt-click`) — never raw `Link` for section/record nav.
- **Relation sections:** **+** on the right opens prefilled `AddModal` for new connections.
- **Tag picker:** **+** left of search creates and auto-assigns a tag.
- **Dashboard cards:** fixed `225×180px`, `w-[225px] h-[180px] flex-none`.
- **SSH tabs:** persist across routes; double-click rename; right-click Close/Reconnect.
- **Page transitions:** `page-transition.tsx`; respect `prefers-reduced-motion`.
- Add shadcn: `cd frontend && bunx shadcn@latest add <component>`.

## Key files by task

| Task | Where | Skill |
|------|-------|-------|
| Alt+click links | `section-link.tsx`, `entity-record-link.tsx` | `/selfos-alt-click` |
| Section list UI | `section-changelist.tsx` | `/selfos-project-map` |
| Record cards | `section-record-cards.tsx` | `/selfos-project-map` |
| Entity detail page | `entity-detail-page.tsx` | `/selfos-entity-detail` |
| Detail data hook | `use-entity-detail.ts` | `/selfos-entity-detail` |
| Incoming relations | `entity-relations.ts` | `/selfos-relations` |
| Forward FK map | `relations.ts` | `/selfos-relations` |
| Create modal + prefill | `add-modal.tsx` | `/selfos-form-builder` |
| Relation **+** button | `relation-add-button.tsx` | `/selfos-entity-detail` |
| Tag picker | `tag-picker-modal.tsx` | `/selfos-tagging` |
| SSH terminal | `ssh-terminal-*.tsx`, `src/ssh/` | `/selfos-ssh` |
| Server introspect | `use-server-introspect.ts`, `src/server_introspect/` | `/selfos-server-introspect` |
| Provider wizards | `*-account-wizard.tsx`, `src/*_wizard/` | `/selfos-provider-wizards` |
| Deployment | `deployment-wizard-panel.tsx`, `src/deployment/` | `/selfos-deployment` |
| Blob upload | `blob-upload-drop-zone.tsx`, `src/blobs/` | `/selfos-blobs` |
| Dashboard | `routes/index.tsx`, `dashboard-section-cards.tsx` | `/selfos-dashboard` |
| Entity generator | `generate_entities.py`, `migrations/` | `/selfos-entity-generator` |
| Sidebar / nav | `app-sidebar.tsx` | `/selfos-project-map` |
| OpenAPI forms | `form-builder/` | `/selfos-form-builder` |

## Finish checklist

Load `/selfos-testing` for full gate details.

```
[ ] make verify
[ ] cargo test && cargo clippy -- -D warnings
[ ] cd frontend && bun run build
[ ] Smoke-test affected routes with make dev
```

## Troubleshooting

- **Stale HMR:** `make dev-stop-all`, `rm -rf frontend/node_modules/.vite frontend/dist`, `make dev`, hard refresh (`Ctrl+Shift+R`).
- **Generated entity out of sync:** `make generate` then `make verify`.
- **SSH test server:** `make ssh-test` (root/root on `:2222`).