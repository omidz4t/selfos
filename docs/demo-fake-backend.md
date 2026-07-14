# Demo fake backend (frontend-only)

**Last updated:** 2026-07-13  
**Status:** implemented (v1 + optional WASM core)  
**Dev entry:** `make dev-demo` (IndexedDB) · `make dev-demo-wasm` (Rust WASM core)  
**Static / GitHub Pages:** `make demo-pages-build` · workflow `.github/workflows/demo-pages.yml`

A frontend-only demo mode that **does not start the Rust API**. All HTTP traffic goes through one universal client; when demo mode is on, responses come from an **IndexedDB-backed fake backend** in the browser so the UI can showcase realistic data offline (sales demos, screenshots, contributor onboarding without Docker/Rust).

**Non-goals for v1**

- No WebSocket demo (`/ws/ssh`, job logs, live provider streams)
- No real cloud provider calls, wallet chain sync, or SSH
- No MCP against the fake store (MCP still expects a live API)

See also: [frontend.md](./frontend.md), [development.md](./development.md), [api.md](./api.md), [seeding.md](./seeding.md).

---

## Goals

| Goal | Detail |
|------|--------|
| Showcase UI | Section lists, detail pages, forms, dashboard, finance calendar, relations — with stable sample data |
| Single HTTP funnel | Every REST call goes through one module (today: `frontend/src/lib/api.ts`) |
| Env switch | One env flag turns demo on; no code edits to flip modes |
| Persistence | Create/update/delete survive reloads via **IndexedDB** |
| Dev ergonomics | `make dev-demo` starts **only** the frontend in demo mode |
| Parity later | Fake handlers follow real OpenAPI paths so demos stay close to production |

---

## Current architecture (baseline)

Today the UI almost always uses **relative** paths and Vite’s proxy:

```
Browser  →  fetch('/api/v1/...')  →  Vite proxy  →  Rust :8070
```

| Piece | Role today |
|-------|------------|
| `frontend/src/lib/api.ts` | `apiGet` / `apiPost` / `apiPut` / `apiPatch` / `apiDelete` / `apiPostForm` — thin wrappers around `fetch` |
| `frontend/vite.config.ts` | Proxies `/api`, `/api-docs`, `/health`, `/ws`, `/swagger-ui` to `BACKEND_URL` (default `http://127.0.0.1:8070`) |
| `frontend/src/lib/backend-url.ts` | Resolves absolute backend origin for WebSockets / connection UI (`VITE_BACKEND_URL`) |
| `import.meta.env.VITE_BACKEND_URL` | Injected at dev time from `BACKEND_URL` |

**Gap:** `api.ts` does not own a configurable base URL and has no branch for a non-HTTP transport. WebSocket clients (`ssh-ws.ts`, `job-logs-ws.ts`) resolve the backend separately and are **out of scope** for demo v1 (show empty/disabled UX).

---

## Target architecture

```
                    ┌─────────────────────────────────────┐
                    │  UI / React Query / form-builder    │
                    └─────────────────┬───────────────────┘
                                      │ apiGet/Post/…(path, body)
                                      ▼
                    ┌─────────────────────────────────────┐
                    │  lib/api.ts  (universal client)     │
                    │  resolveBaseUrl() + mode flag       │
                    └─────────────────┬───────────────────┘
                         │                            │
           SELFOS_DEMO=1 │                            │ live
                         ▼                            ▼
          ┌──────────────────────────┐    ┌──────────────────────┐
          │ demo/fake-backend.ts     │    │ fetch(base + path)   │
          │  route → handler         │    │ (proxy or absolute)  │
          │  IndexedDB store         │    │ Vite → Rust API      │
          └──────────────────────────┘    └──────────────────────┘
```

In demo mode **no Vite proxy to Rust is required**. Handlers run in-process in the browser and return `Response`-like JSON (or throw `ApiError` with the same status codes as the real API).

---

## Environment & flags

### Primary flag

| Variable | Where | Meaning |
|----------|--------|---------|
| `VITE_SELFOS_DEMO` | Vite / frontend | `1` / `true` → use fake backend |
| `SELFOS_DEMO` | Makefile → passed through as `VITE_SELFOS_DEMO` | Same, for `make dev-demo` |

Detect at runtime:

```ts
export function isDemoMode(): boolean {
  const v = import.meta.env.VITE_SELFOS_DEMO
  return v === '1' || v === 'true' || v === true
}
```

### Backend base URL (live mode only)

| Variable | Default | Meaning |
|----------|---------|---------|
| `BACKEND_URL` | `http://127.0.0.1:8070` | Vite proxy target + injected as `VITE_BACKEND_URL` in dev |
| `VITE_BACKEND_URL` | (from above) | Absolute origin when needed |

**Universal client rule**

1. If path is already absolute (`http…`) → use as-is (rare).
2. Else if **demo mode** → do **not** call network; route to fake backend.
3. Else if `VITE_BACKEND_URL` set → `fetch(`${base}${path}`)` (optional for non-proxy deploys).
4. Else → `fetch(path)` relative (current Vite proxy behavior).

Keep `resolveBackendUrl()` in `backend-url.ts` for WebSockets and settings UI; demo mode should mark backend as “Demo (IndexedDB)” and skip real connection health checks that require Rust.

### `make dev-demo`

Proposed Makefile target (implementation later):

```makefile
# Frontend only — fake backend in the browser (IndexedDB). No Rust, MCP, or SSH docker.
dev-demo:
	@echo "SelfOS DEMO mode → http://127.0.0.1:$(FRONTEND_PORT)"
	@echo "  VITE_SELFOS_DEMO=1  (no API on :$(BACKEND_PORT))"
	cd frontend && \
	  FRONTEND_PORT=$(FRONTEND_PORT) \
	  VITE_SELFOS_DEMO=1 \
	  SELFOS_DEMO=1 \
	  bun run dev
```

Optional companion:

```makefile
dev-demo-reset:  ## clear IndexedDB demo store (document how in UI + console helper)
```

Do **not** start: cargo backend, MCP, SSH test docker.

---

## Universal fetch client (`lib/api.ts`)

### Responsibilities

1. **Mode detection** (`isDemoMode()`).
2. **URL resolution** for live mode (`resolveRequestUrl(path)`).
3. **Single entry** for all methods used by the app.
4. **Shared response parsing** (keep existing `ApiError` + `parseResponse` / `recordSuccessfulRequest` behavior).
5. **Demo dispatch** — call `demoHandleRequest({ method, path, body, formData })`.

### Sketch

```ts
// frontend/src/lib/api.ts (target shape)

import { isDemoMode, resolveRequestUrl } from '@/lib/backend-config'
import { demoHandleRequest } from '@/demo/fake-backend'

async function request<T>(
  method: string,
  path: string,
  init?: { body?: unknown; formData?: FormData },
): Promise<T> {
  if (isDemoMode()) {
    const result = await demoHandleRequest({
      method,
      path,
      body: init?.body,
      formData: init?.formData,
    })
    // result is already parsed JSON or throws ApiError
    recordSuccessfulRequest()
    return result as T
  }

  const url = resolveRequestUrl(path)
  const response = await fetch(url, {
    method,
    headers: init?.formData
      ? undefined
      : init?.body !== undefined
        ? { 'Content-Type': 'application/json' }
        : undefined,
    body: init?.formData
      ? init.formData
      : init?.body !== undefined
        ? JSON.stringify(init.body)
        : undefined,
  })
  return parseResponse<T>(response)
}

export const apiGet = <T>(path: string) => request<T>('GET', path)
export const apiPost = <T>(path: string, body: unknown) =>
  request<T>('POST', path, { body })
// … put / patch / delete / postForm
```

### Config module

Prefer extracting:

| File | Purpose |
|------|---------|
| `frontend/src/lib/backend-config.ts` | `isDemoMode()`, `resolveRequestUrl()`, re-export / wrap `resolveBackendUrl()` |
| `frontend/src/lib/api.ts` | HTTP + demo dispatch only |
| `frontend/src/lib/backend-url.ts` | Keep for WS / settings; document demo limitations |

### Inventory: callers of raw `fetch`

Most traffic already uses `api.ts`. Before shipping demo mode, grep for bypasses:

```bash
rg "fetch\\(" frontend/src --glob '*.{ts,tsx}'
```

Any remaining `fetch('/api/...')` must be migrated to `apiGet`/`apiPost`/… so demo mode cannot be skipped.

WebSocket openers stay as-is; in demo they should fail gracefully or be gated with “Not available in demo”.

---

## Fake backend design

### Package layout (proposed)

```
frontend/src/demo/
  fake-backend.ts       # router: method + path → handler
  db.ts                 # IndexedDB open, schema version, helpers
  seed.ts               # initial dataset if empty
  ids.ts                # generate selfos-like ids (pay_…, per_…)
  routes/
    crud.ts             # generic /api/v1/{section} CRUD from sections.ts
    health.ts           # GET /health
    openapi.ts          # GET /api-docs/openapi.json (static snapshot or minimal)
    search.ts           # GET /api/v1/search (optional v1)
    stubs.ts            # 501/empty for custom modules (wizards, deploy, introspect)
  types.ts
```

### Routing algorithm

1. Parse path (strip query string; keep query for list filters).
2. Match in order:
   - Exact custom routes (`/health`, `/api-docs/openapi.json`, …)
   - Entity CRUD patterns from `sections.ts` paths:
     - `GET    /api/v1/{section}`
     - `POST   /api/v1/{section}`
     - `GET    /api/v1/{section}/{id}`
     - `PUT|PATCH /api/v1/{section}/{id}`
     - `DELETE /api/v1/{section}/{id}`
   - Composite keys later if needed (`server-projects`, …)
3. Unmatched → `ApiError(501, 'Not available in demo mode')` or empty list where safe.

### IndexedDB schema

**DB name:** `selfos-demo`  
**Version:** start at `1`

| Object store | Key | Value | Notes |
|--------------|-----|-------|--------|
| `meta` | string | `{ seededAt, seedVersion, … }` | Seed versioning |
| `records` | string composite | entity JSON | Key = `${sectionId}:${recordId}` |
| `records_by_section` | index on `sectionId` | — | Fast list |
| Optional later | `blobs` | binary | Blob demo without real disk |

**Record shape**

```ts
type DemoRecord = {
  sectionId: string
  id: string
  data: Record<string, unknown>  // full API entity fields
  updated_at: string
}
```

**List:** index `sectionId` → map `data`.  
**Get:** key `sectionId:id`.  
**Create:** generate id (`ids.ts` can use same prefixes as backend `entity_id_types` where known: `per_`, `pay_`, `prj_`, …), set `created_at` / `updated_at`.  
**Update:** merge patch/put, bump `updated_at`.  
**Delete:** remove key; optionally cascade simple FKs later.

Use a thin wrapper (`idb` package or native IDB promises). Prefer **native IDB** first to avoid dependency; add `idb` if ergonomics suffer.

### Seed data

| Approach | Pros |
|----------|------|
| Static JSON under `frontend/src/demo/fixtures/*.json` | Reviewable, versioned |
| TS factories in `seed.ts` | Typed, Faker-like without Python |
| Import subset of real seeder output | Closest to prod |

**Recommended v1:** TypeScript seed builders for a **small, pretty dataset**:

- 1 **Me** person + 3–5 people (include extra recipients for payouts)
- 1–2 projects
- Domains / servers: a few rows (enough for dashboard counts)
- Finance: 1–2 subscriptions, **1+ payouts**, sample domain/server invoices with `due_date`s for calendar
- Wallets: 1 public address + a handful of wallet transactions
- Tags + a few tag assignments

On first open (or when `meta.seedVersion` &lt; current):

1. Clear stores if seed version mismatch (or offer “Reset demo data” in Settings).
2. Write fixtures.
3. Set `meta.seedVersion`.

Expose `window.__SELFOS_DEMO_RESET__()` in DEV for debugging.

### OpenAPI / form builder

Create forms load OpenAPI via `form-builder/openapi.ts` → `GET /api-docs/openapi.json`.

**Options**

| Option | Effort | Notes |
|--------|--------|-------|
| **A.** Ship a **checked-in snapshot** of openapi.json under `frontend/src/demo/fixtures/openapi.json` | Medium | Refresh with a make target from a live backend |
| **B.** Generate minimal schemas only for seeded entities | High | Forms may miss fields |
| **C.** In demo, skip OpenAPI and hardcode form schemas | High drift | Avoid |

**Recommend A:** `make demo-openapi-snapshot` (when real backend available) copies openapi into fixtures. Fake backend serves that file for `GET /api-docs/openapi.json`.

### Custom / non-CRUD APIs

v1 stubs (return empty / fixed JSON / 501 with clear message):

| Area | Example paths | Demo behavior |
|------|----------------|---------------|
| Provider wizards | `/api/v1/*/wizard/*` | 501 or empty preview |
| Wallet sync | `POST /wallets/{id}/sync` | No-op success + optional fake txs |
| Server introspect | `POST /servers/{id}/introspect` | 501 |
| Deployment | `/api/v1/deploy/*` | 501 |
| SSH sessions | `/api/v1/ssh-sessions` | Empty list / 501 on create |
| Background jobs | `/api/v1/background-jobs` | Empty list |
| Blobs upload | multipart | Optional: store in IDB as base64 later |
| Search | `GET /api/v1/search` | Simple client-side scan of IDB |

UI that depends on these should already tolerate empty data; add a small **demo banner** so users know why wizards do not work.

### Entity id generation

Match backend style for realism:

- Prefixes from `entity_id_types` / known conventions (`pay_`, `per_`, `prj_`, `wal_`, …)
- Suffix: time-sortable random (UUID slice or snowflake-like string)

```ts
// demo/ids.ts
export function newEntityId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${randomAlnum(8)}`
}
```

---

## Frontend UX for demo mode

1. **Banner** on app shell: “Demo mode — data is local (IndexedDB). No real backend.”
2. **Settings → Backend**: show “Demo (IndexedDB)” instead of connection errors when health fails.
3. **Disabled actions** (optional): SSH connect, provider sync, deploy — tooltip “Not available in demo”.
4. **Reset demo data** button → clear IDB + reseed.

---

## Implementation plan (phases)

### As-built (v1)

| Item | Location |
|------|----------|
| `make dev-demo` | `Makefile` |
| `make demo-pages-build` | Static WASM demo SPA (`frontend/dist/client/`) for GitHub Pages |
| GH Pages deploy | `.github/workflows/demo-pages.yml` |
| Mode + URL | `frontend/src/lib/backend-config.ts` |
| Universal client | `frontend/src/lib/api.ts` |
| Fake router | `frontend/src/demo/fake-backend.ts` |
| IndexedDB | `frontend/src/demo/db.ts` |
| Seed | `frontend/src/demo/seed.ts` |
| OpenAPI (minimal) | `frontend/src/demo/openapi-fixture.ts` |
| Banner + reset | `frontend/src/components/demo-mode-banner.tsx` |

### Phase checklist

- [x] Phase 0–4 v1 (CRUD, seed, health, openapi, search, banner, wallet sync no-op)
- [x] GitHub Pages: WASM demo static build + Actions deploy (`.github/workflows/demo-pages.yml`)
- [ ] Phase 5 — broader custom-route coverage, full OpenAPI snapshot

---

## Testing plan

| Test | How |
|------|-----|
| Unit: `isDemoMode` | env matrix |
| Unit: CRUD handlers | fake IDB (or memory store interface for tests) |
| Unit: `api.ts` dispatch | mock `demoHandleRequest` / `fetch` |
| Manual: `make dev-demo` | no process on `:8070`; UI loads sample data |
| Manual: persistence | create payout → reload → still there |
| Manual: live mode | `make dev` unchanged |

Introduce a `DemoStore` interface:

```ts
interface DemoStore {
  list(sectionId: string, query?: URLSearchParams): Promise<Record<string, unknown>[]>
  get(sectionId: string, id: string): Promise<Record<string, unknown> | null>
  create(sectionId: string, body: Record<string, unknown>): Promise<Record<string, unknown>>
  update(...)
  delete(...)
}
```

Implementations: `IndexedDbStore` (prod demo), `MemoryStore` (vitest).

---

## Security & safety

- Demo data is **local to the browser** — no secrets should be seeded (no real API tokens).
- Never enable `VITE_SELFOS_DEMO` in production deploys that must talk to a real API unless intentional.
- Document that demo mode is for **showcase only**; destructive “reset” only clears IndexedDB.

---

## File checklist (when implementing)

| Path | Action |
|------|--------|
| `Makefile` | Add `dev-demo` |
| `frontend/vite.config.ts` | Define `VITE_SELFOS_DEMO` |
| `frontend/src/lib/backend-config.ts` | **New** — mode + URL resolve |
| `frontend/src/lib/api.ts` | Universal request + demo branch |
| `frontend/src/lib/backend-url.ts` | Document demo / optional health skip |
| `frontend/src/demo/*` | **New** — fake backend, IDB, seed |
| `frontend/src/components/app-shell.tsx` (or similar) | Demo banner |
| `docs/development.md` | Link + env table row |
| `docs/frontend.md` | Short “Demo mode” subsection |
| `AGENTS.md` | Mention `make dev-demo` when implemented |

---

## Acceptance criteria (v1 done when)

1. `make dev-demo` starts UI **without** Rust backend.
2. All entity section lists used in the seed load without console network errors to `:8070`.
3. Creating a **payout** (or person) persists after full page reload.
4. Finance calendar / dashboard show non-empty seeded finance data.
5. `make dev` (live) behavior is unchanged.
6. No WebSocket required for core showcase paths.

---

## Open questions

1. **Port:** keep demo on `FRONTEND_PORT` (8071) only, or dedicated `DEMO_PORT`?
2. **Seed size:** minimal pretty set vs larger Faker dump?
3. **OpenAPI snapshot:** commit large JSON or generate in CI?
4. **SSR / TanStack Start:** ensure demo handlers only run in browser (`typeof window !== 'undefined'`); SSR should not touch IndexedDB.

---

## Can the Rust core run as WASM in the browser?

**Short answer: not the current Axum/SQLx binary as-is. A thinner WASM core is possible later as a second track — not required for demo v1.**

### Why “drop in the backend as WASM” fails today

SelfOS’s crate is a **native server**:

| Dependency / concern | Browser WASM issue |
|----------------------|--------------------|
| **Axum + tower** | Built for HTTP servers (TCP, hyper). No real listening socket in the browser; you’d call handlers in-process, not “run the server”. |
| **Tokio** multi-thread + net/signal | Browser uses single-threaded `wasm32` + often `wasm-bindgen-futures` / `tokio` with limited features — not the full runtime. |
| **SQLx + system SQLite** | Needs native SQLite / pthread / filesystem. Does **not** compile cleanly for `wasm32-unknown-unknown` the way we use it. |
| **russh / SSH** | Native networking + crypto; not a browser demo path. |
| **WebSockets (server side)** | Axum WS is a server upgrade; browsers only open client WS. |
| **reqwest outbound**, PDF extract, ratatui/crossterm | Native or server-only; strip for WASM. |
| **Migrations + `selfos.db` on disk** | No process filesystem; need OPFS / IndexedDB VFS or pure in-memory. |

So the full `selfos-backend` binary is the wrong unit for WASM. Demo v1 correctly uses a **TS fake router + IndexedDB** that only mirrors REST shapes.

### What *is* possible (realistic paths)

```
Option A (now)     Browser UI  →  api.ts  →  TS demo handlers  →  IndexedDB
Option B (hard)    Browser UI  →  api.ts  →  wasm-bindgen API  →  SQLite-in-WASM + OPFS/IDB
Option C (heavier) Browser UI  →  Service Worker / SharedWorker running a mini Rust core
```

**Option B — shared domain core in WASM (long-term)**

1. Extract a **`selfos-core`** (or feature `wasm-demo`) with:
   - entity types, id generation, validation (`payout_fields`, etc.)
   - pure business logic / SQL strings or a thin repository trait  
2. **Do not** put Axum, russh, ratatui, provider wizards in that crate.
3. Persistence backends:
   - native: SQLx SQLite (current)
   - wasm: **rusqlite** + wasm + **wa-sqlite / absurd-sql / OPFS**, or pure IndexedDB mapped like the current demo  
4. Expose a small **JS API** via `wasm-bindgen`, e.g. `list(section)`, `get`, `create`, `update`, `delete`, `search`, `seed()`.
5. Wire `api.ts` demo mode: `isDemoMode() && wasmReady ? wasmHandle : tsFakeHandle`.

**Effort:** large (weeks+), continuous split of the monorepo, dual persistence testing.  
**Benefit:** one schema/migration/id story, less drift than hand-written TS CRUD.

**What you still would not get in-browser**

- Real SSH terminal, provider cloud APIs (CORS/secrets), full deployment pipeline  
- True multi-tab server WebSocket fan-out without redesign  

### What we ship: thin WASM demo core (not full Axum)

| Command | Behavior |
|---------|----------|
| `make wasm-demo-build` | `cargo build -p selfos-demo-core --target wasm32-unknown-unknown` + `wasm-bindgen` → `frontend/src/demo/wasm-pkg/` |
| `make dev-demo-wasm` | Build WASM, then start Vite with `VITE_SELFOS_DEMO=1` + `VITE_SELFOS_DEMO_WASM=1` |

| Piece | Path |
|-------|------|
| Crate | `wasm/selfos-demo-core/` |
| Glue + `.wasm` | `frontend/src/demo/wasm-pkg/` (generated; Vite-importable; gitignored) |
| JS bridge | `frontend/src/demo/wasm-bridge.ts` — loads WASM **on app boot** (`AppShell`) |
| API switch | `api.ts` → WASM when demo+wasm (browser only) |

The WASM crate is a **small in-memory REST-shaped store** (seed + CRUD + search + health), **not** Axum/SQLx/SSH. Persistence is process/page lifetime (reload reseeds). Forms still use the TS OpenAPI fixture.

### Recommendation

| Horizon | Approach |
|---------|----------|
| **Default demo** | `make dev-demo` — TS + IndexedDB (survives reload). |
| **WASM demo** | `make dev-demo-wasm` — Rust core in browser for showcase / “core is WASM” demos. |
| **Long-term** | Extract shared repository trait used by native SQLx **and** WASM store to reduce drift. |
| **Avoid** | Compiling the full Axum app to WASM. |

---

## Related commands (today vs future)

| Command | Today | After this plan |
|---------|--------|-----------------|
| `make dev` | Backend + frontend + MCP + SSH docker | Unchanged (live) |
| `make dev-demo` | — | Frontend only, `VITE_SELFOS_DEMO=1` |
| `make seed` | Python Faker → SQLite | Unchanged (live DB) |
| `make dev-demo` seed | — | IndexedDB seed in browser |

When implementation starts, load `/selfos-docs` after shipping and mark this plan **Status: implemented** with a short “as-built” section.
