# SelfOS Frontend

**Stack:** Bun · TanStack Start/Router · TanStack Query/Table · shadcn/ui · Tailwind v4 · xterm.js · Framer Motion

**Last updated:** 2026-07-13

## Demo mode

Showcase the admin UI **without** the Rust backend. REST calls go through `frontend/src/lib/api.ts`; when `VITE_SELFOS_DEMO=1`, the client serves data from **IndexedDB** (or Rust WASM with `VITE_SELFOS_DEMO_WASM=1`) instead of the network.

```bash
make dev-demo         # IndexedDB fake API
make dev-demo-wasm    # WASM store
```

WebSockets (SSH, job logs) are out of scope for demo. Full guide: [demo-fake-backend.md](./demo-fake-backend.md).

## Routes

Root layout: `routes/__root.tsx` (QueryClient, ThemeProvider, AppShell, page transitions).

### Core & entity routes

| Path | File | Purpose |
|------|------|---------|
| `/` | `index.tsx` | Dashboard — KPI tiles, world map, status chart, attention panel |
| `/$sectionId` | `$sectionId.tsx` | Section changelist (cards/table). `?add=1` opens create modal |
| `/$sectionId/add` | `$sectionId.add.tsx` | Redirect → `/$sectionId?add=1` |
| `/$sectionId/$recordId` | `$sectionId.$recordId.tsx` | Full-page entity detail |

### Navigation hubs

| Path | File | Purpose |
|------|------|---------|
| `/groups/$groupId` | `groups/$groupId.tsx` | Section group hub + workspace entry cards |
| `/settings/` | `settings/index.tsx` | Database admin, backend connection |
| `/settings/modules` | `settings/modules.tsx` | Sidebar module visibility |
| `/finance/calendar` | `finance/calendar.tsx` | Invoice/renewal calendar |
| `/finance/dashboard` | `finance/dashboard.tsx` | Finance asset dashboard |
| `/projects/manager` | `projects/manager/index.tsx` | Project manager index (redirects to first project) |
| `/projects/manager/$projectId` | `projects/manager/$projectId.tsx` | Project manager workspace |
| `/relations/graph` | `relations/graph.tsx` | Interactive entity relation graph |

### SSH terminal

| Path | File | Purpose |
|------|------|---------|
| `/ssh` | `ssh/route.tsx` | Tab bar + workspace layout |
| `/ssh/` | `ssh/index.tsx` | Server picker when no active sessions |
| `/ssh/$sessionId` | `ssh/$sessionId.tsx` | Active terminal tab |

### DNS Manager

| Path | File | Purpose |
|------|------|---------|
| `/domains/dns-manager` | `domains/dns-manager/route.tsx` | Layout shell |
| `/domains/dns-manager/` | `domains/dns-manager/index.tsx` | Auto-redirect to first managed domain |
| `/domains/dns-manager/$domainId` | `domains/dns-manager/$domainId.tsx` | Live DNS workspace |

### Linode Manager

| Path | File | Purpose |
|------|------|---------|
| `/servers/linode-manager` | `servers/linode-manager/route.tsx` | Layout shell |
| `/servers/linode-manager/` | `servers/linode-manager/index.tsx` | Auto-redirect to first Linode account |
| `/servers/linode-manager/$accountId` | `servers/linode-manager/$accountId.tsx` | Live instance browser (`?instance=` selects detail) |

### Arvan Manager

| Path | File | Purpose |
|------|------|---------|
| `/servers/arvan-manager` | `servers/arvan-manager/route.tsx` | Layout shell |
| `/servers/arvan-manager/` | `servers/arvan-manager/index.tsx` | Auto-redirect to first Arvan account |
| `/servers/arvan-manager/$accountId` | `servers/arvan-manager/$accountId.tsx` | Live server browser (`?server=` selects detail) |

### Deploy hub

| Path | File | Purpose |
|------|------|---------|
| `/deploy` | `deploy/index.tsx` | App picker (Madmail, Bedrud, Relay) |
| `/deploy/$appId` | `deploy/$appId.tsx` | Deployment wizard |
| `/deploy/jobs/$jobId` | `deploy/jobs.$jobId.tsx` | Job progress + live logs |
| `/deploy/jobs/$jobId/result` | `deploy/jobs.$jobId.result.tsx` | Post-deploy summary |
| `/deploy/services/` | `deploy/services.index.tsx` | Deployed services list |
| `/deploy/services/$jobId` | `deploy/services.$jobId.tsx` | Service detail (Madmail stats, relay config) |

### OAuth

| Path | File | Purpose |
|------|------|---------|
| `/azure/oauth/callback` | `azure/oauth/callback.tsx` | Azure OAuth popup callback |

### Group → workspace entry cards

| Group | Card | Destination |
|-------|------|---------------|
| `meta` | `DeployGroupCard` | `/deploy` |
| `finance` | `FinanceCalendarCard` | `/finance/calendar` |
| `domains` | `DnsManagerCard` | `/domains/dns-manager` |
| `servers` | `LinodeManagerCard`, `ArvanManagerCard` | `/servers/linode-manager`, `/servers/arvan-manager` |
| `relations` | `RelationGraphCard` | `/relations/graph` |
| `core` / projects | Project manager entry (when present) | `/projects/manager` |

## Section registry

`frontend/src/sections.ts` — **42 sections** with `id`, `title`, `path` (REST API), `group`, optional `taggableType`. Full table: [sections-reference.md](./sections-reference.md).

| Group | Sections |
|-------|----------|
| Core (10) | providers, provider-accounts, cloudflare/linode/hetzner/ovh/azure/arvan-accounts, blobs, projects |
| People (1) | people |
| Websites (2) | websites, website-accounts |
| Domains (4) | domains, dns-records, domain-activities, porkbun-accounts |
| Servers (8) | servers, person-keys, person-key-access, server-access, server-services, server-service-accounts, server-systemd-units, server-activities |
| Finance (9) | domain-invoices, server-invoices, hetzner-invoices, subscriptions, subscription-invoices, payouts, wallets, wallet-transactions, exchange-rates |
| Relations (6) | server-projects, project-people, project-domains, project-dns-records, hetzner-invoice-items, blob-references |
| Meta (2) | tags, tag-assignments |

Sidebar groups: `lib/section-groups.ts`.

## Data layer

| File | Role |
|------|------|
| `lib/api.ts` | `apiGet`, `apiPost`, `apiPut`, `apiPatch`, `apiDelete`, `apiPostForm` |
| `form-builder/` | OpenAPI → form schema, submit parsing, relation labels |
| `form-builder/tags.ts` | Tag CRUD + assignments |
| `relations.ts` | FK field → API path; taggable type registry |
| `lib/entity-relations.ts` | Incoming relations for entity detail pages |

### API client modules (`lib/`)

| Category | Files |
|----------|-------|
| Provider wizards | `*-wizard-api.ts` (cloudflare, porkbun, linode, hetzner, ovh, azure, arvan) |
| Account delete | `*-account-delete-api.ts` (all 7 providers) |
| Live DNS | `cloudflare-dns-api.ts`, `porkbun-dns-api.ts`, `arvan-dns-api.ts` |
| Linode | `linode-manager-api.ts`, `linode-create-api.ts` |
| Hetzner | `hetzner-create-api.ts`, `hetzner-invoice-import-api.ts`, `server-hetzner-provision-api.ts` |
| Server ops | `server-introspect-api.ts`, `server-delete-api.ts`, `server-delete-dns-api.ts`, `server-local-ssh-api.ts` |
| Deployment | `deployment-api.ts`, `background-jobs-api.ts`, `job-logs-ws.ts`, `madmail-stats-api.ts`, `relay-registration-api.ts` |
| SSH | `ssh-sessions-api.ts`, `ssh-ws.ts`, `ssh-connection.ts` |
| Blobs | `blob-upload-api.ts` |
| Admin | `database-admin-api.ts`, `me-api.ts`, `global-search-api.ts` |

### Common query keys

| Key | Data |
|-----|------|
| `['section-list', sectionId]` | Section record list |
| `['entity-detail', sectionId, recordId]` | Detail page (record + relations) |
| `['entity-record', sectionId, recordId]` | Single record |
| `['tags']` | All tags |
| `['tag-assignments', taggableType, taggableId]` | Record tag assignments |
| `['dashboard-stats']` | Dashboard KPIs |
| `['ssh-sessions']` | Terminal sessions |
| `['dns-manager-domains']` | DNS Manager domain list |
| `['linode-manager-accounts']` | Linode Manager accounts |
| `['deployment-job', jobId]` | Deploy job status |

## Key components

### App shell

| Component | Purpose |
|-----------|---------|
| `app-shell.tsx` | Root providers: notifications, jobs, command palette, popups |
| `app-sidebar.tsx` | Main nav; swaps to manager sidebars on DNS/Linode paths |
| `command-palette.tsx` | Global jump (`Ctrl+K`) |
| `page-transition.tsx` | Route enter animation |
| `sidebar-panel-transition.tsx` | Animated sidebar swap |

### Section list

| Component | Purpose |
|-----------|---------|
| `section-changelist.tsx` | Main list; section-specific views, wizards, sync |
| `section-record-cards.tsx` | Default card grid |
| `data-table.tsx` | Table view |
| `add-modal.tsx` | OpenAPI-driven create form |
| `blob-add-modal.tsx` | Blob upload create |
| `view-mode-toggle.tsx` | Cards ↔ table (persisted) |

Section-specific: `*-section-cards.tsx`, `domain-section-view.tsx`, `server-section-view.tsx`, etc.

### Entity detail

| Component | Purpose |
|-----------|---------|
| `entity-detail-view.tsx` | Routes to section-specific detail pages |
| `entity-detail-page.tsx` | Default detail (properties, tags, relations) |
| `entity-page-shell.tsx` | Shared header, editable title, brand gradients |
| `entity-detail-views/*.tsx` | Custom layouts per section |
| `relation-add-button.tsx` | Prefilled create from FK fields |
| `server-introspect-dialog.tsx` | SSH creds for sync |

Custom detail pages exist for all 7 provider accounts, domains, activities, hetzner invoices, exchange rates, and blobs.

### Provider wizards

Each provider has: `*-account-wizard.tsx`, `*-account-section-cards.tsx`, `entity-detail-views/*-account-detail-page.tsx`, `*-account-delete-dialog.tsx`, `use-*-account-sync.ts`.

Server provisioning: Linode and Hetzner have create wizards/panels; OVH and Arvan have import buttons; Azure has add button + OAuth.

### Manager workspaces

| Workspace | Components |
|-----------|------------|
| DNS Manager | `dns-manager-card.tsx`, `dns-manager-sidebar.tsx`, `dns-manager-workspace.tsx` |
| Linode Manager | `linode-manager-card.tsx`, `linode-manager-sidebar.tsx`, `linode-manager-workspace.tsx`, `linode-manager-instance-detail.tsx` |

DNS Manager merges Cloudflare, Porkbun, and Arvan domains. Linode Manager shows live instances with stats, transfer, boot/delete.

### Deployment

`deployment-app-picker.tsx`, `deployment-wizard-panel.tsx`, `deployment-progress-page.tsx`, `deployment-result-page.tsx`, `deployment-services-page.tsx`, `deployment-service-detail-page.tsx`, `job-log-viewer.tsx`, `relay-deploy-config-form.tsx`.

### SSH terminal

`ssh-terminal-workspace.tsx`, `ssh-terminal-view.tsx`, `ssh-server-picker.tsx`, `ssh-terminal-layout.tsx`.

See [ssh.md](./ssh.md).

### Dashboard

`dashboard-section-cards.tsx`, `section-cards.tsx`, `dashboard-world-map.tsx`, `chart-area-interactive.tsx`, `dashboard-attention-panel.tsx`.

See [dashboard.md](./dashboard.md).

## Hooks (`hooks/`)

### Context providers

| Provider | Purpose |
|----------|---------|
| `SshSessionsProvider` | Terminal session state |
| `JobsProvider` | Background job polling/notifications |
| `use-command-palette` | `Ctrl+K` palette |
| `use-section-popup` / `use-entity-record-popup` | Alt+click preview modals |
| `use-entity-edit-mode` | Inline edit on detail pages |

### Data hooks

Entity: `use-entity-detail.ts`, `use-section-tag-assignments.ts`, `use-blob-reference-lookups.ts`.

Provider sync: `use-*-account-sync.ts` and `use-*-account-stats.ts` for all 7 providers.

Managers: `use-cloudflare-dns.ts`, `use-porkbun-dns.ts`, `use-arvan-dns.ts`, `use-linode-manager.ts`.

Server: `use-server-introspect.ts`, `use-server-*-provision-sync.ts`, `use-open-ssh-session.ts`.

Deployment: `use-deployment-job.ts`, `use-madmail-stats-sync.ts`, `use-relay-registration.ts`.

Finance: `use-finance-calendar-data.ts`.

## Interaction conventions

| Pattern | Behavior |
|---------|----------|
| Record card click | Navigate to `/$sectionId/$recordId` or detail modal |
| `SectionLink` click | Navigate to section |
| `SectionLink` Alt+click | Section popup modal |
| Relation link Alt+click | Record popup modal |
| Relation section **+** | Right-aligned; prefilled create modal |
| Tag picker **+** | Left of search; creates and auto-assigns tag |
| SSH tab right-click | Close / Reconnect |
| SSH tab double-click | Rename session |
| Dashboard/manager cards | **225×180px** (`w-[225px] h-[180px]`) |
| No skeletons on lists | Empty text or `—` while loading |
| Manager workspaces | Dedicated skeleton components |

## Create modal prefill

`add-modal.tsx` accepts optional `initialValues`. Used by relation **+** buttons and `RelationAddButton` in form fields.

## Dev

```bash
cd frontend && BACKEND_URL=http://127.0.0.1:8070 bun run dev
# or: make frontend / make dev
```

Vite proxies `/api`, `/api-docs`, `/health`, `/ws`, `/swagger-ui` → backend.

```bash
cd frontend && bun run build
cd frontend && bunx shadcn@latest add <component>
```

## Related docs

- [components-reference.md](./components-reference.md) — full component catalog
- [hooks.md](./hooks.md) — hooks + context providers
- [entity-detail.md](./entity-detail.md) — record pages, relation **+**
- [form-builder.md](./form-builder.md) — OpenAPI create forms
- [relations.md](./relations.md) — FK maps
- [tagging.md](./tagging.md) — tag picker
- [dashboard.md](./dashboard.md) — home page widgets
- [ssh.md](./ssh.md) — terminal workspace
- [deployment.md](./deployment.md) — deploy pipeline
- [provider-wizards.md](./provider-wizards.md) — cloud provider UI
- [blobs.md](./blobs.md) — file upload/download

## Troubleshooting

**Stale HMR / undefined symbol errors:**

```bash
make dev-stop-all
rm -rf frontend/node_modules/.vite frontend/dist
make dev
# Hard refresh: Ctrl+Shift+R
```