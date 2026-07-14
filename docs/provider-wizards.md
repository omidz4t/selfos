# Provider Wizards

**Last updated:** 2026-06-27

Cloud provider integrations beyond standard CRUD: account import, server sync, provisioning, billing, and account delete. All wizards follow a **preview → import job → poll** pattern unless noted.

**Adding a new provider?** See [adding-a-provider.md](./adding-a-provider.md) for the full checklist (migration → wizard → frontend).

See also: [api.md](./api.md) (endpoint list), [schema.md](./schema.md) (tables), [entity-detail.md](./entity-detail.md) (detail pages), [relations.md](./relations.md) (FK maps).

## Overview

| Provider | Section | Backend module | Job poll endpoint |
|----------|---------|----------------|-------------------|
| Cloudflare | `cloudflare-accounts` | `src/cloudflare_wizard/` | `GET /api/v1/cloudflare-wizard-jobs/{job_id}` |
| Porkbun | `porkbun-accounts` | `src/porkbun_wizard/` | `GET /api/v1/porkbun-wizard-jobs/{job_id}` |
| Linode | `linode-accounts` | `src/linode_wizard/` | `GET /api/v1/linode-wizard-jobs/{job_id}` |
| Hetzner | `hetzner-accounts` | `src/hetzner_wizard/` | `GET /api/v1/hetzner-wizard-jobs/{job_id}` |
| OVH | `ovh-accounts` | `src/ovh_wizard/` | `GET /api/v1/ovh-wizard-jobs/{job_id}` |
| Azure | `azure-accounts` | `src/azure_wizard/` | `GET /api/v1/azure-wizard-jobs/{job_id}` |
| Arvan | `arvan-accounts` | `src/arvan_wizard/` | `GET /api/v1/arvan-wizard-jobs/{job_id}` |

Account delete (cascade/unlink): `src/{provider}_account_delete/` for each provider above.

**Live DNS managers:** `src/cloudflare_dns/`, `src/porkbun_dns/`, `src/arvan_dns/` — used by DNS Manager UI.

**Linode Manager:** `src/linode_manager/` — live instance operations separate from wizard sync.

Routes are mounted in `src/app.rs` under `/api/v1`.

## Common wizard flow

```
1. POST /{provider}-accounts/wizard/preview   → preview_id + remote inventory
2. POST /{provider}-accounts/wizard/import    → { job_id, status: "pending" }
3. GET  /{provider}-wizard-jobs/{job_id}      → poll until completed | failed
4. POST /{provider}-accounts/{id}/sync          → re-sync (same job pattern)
```

Job responses include `status`, `message`, optional `summary`, `started_at`, `finished_at`.

Live logs (when wired to background jobs): `GET /ws/job-logs/{job_id}` — see [api.md](./api.md).

### Frontend pattern

| Piece | Location |
|-------|----------|
| Account wizard modal | `frontend/src/components/{provider}-account-wizard.tsx` |
| Section cards + sync | `frontend/src/components/{provider}-account-section-cards.tsx` |
| Detail page | `frontend/src/components/entity-detail-views/{provider}-account-detail-page.tsx` |
| Sync hook | `frontend/src/hooks/use-{provider}-account-sync.ts` |
| API client | `frontend/src/lib/{provider}-wizard-api.ts` |
| Dispatch | `frontend/src/components/entity-detail-view.tsx` |

Changelist wiring: `frontend/src/components/section-changelist.tsx` (Add wizard, cards view, table context-menu sync).

---

## Cloudflare

**Auth:** API token, or Global API Key + account email.

**Sync imports:** zones → `domains`, DNS records → `dns_records` (via `src/cloudflare_wizard/zones_apply.rs`).

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/cloudflare-accounts/wizard/preview` | Validate credentials, list zones |
| POST | `/cloudflare-accounts/wizard/import` | Import zones/domains |
| POST | `/cloudflare-accounts/{id}/sync` | Re-sync zones and DNS |
| GET | `/cloudflare-wizard-jobs/{job_id}` | Poll job |

Also: `src/cloudflare_dns/` for managed-domain DNS operations.

---

## Linode

**Auth:** Personal Access Token (`api_token` on `linode_accounts`).

**Account sync:** instances → `servers`, invoices → `server_invoices` (line items matched by Linode instance id), DNS IP linking, geolocation fill.

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/linode-accounts/wizard/preview` | Profile + instance list |
| POST | `/linode-accounts/wizard/import` | Create account + import servers |
| POST | `/linode-accounts/{id}/sync` | Re-sync instances + invoices |
| GET | `/linode-accounts/{id}/create/regions` | Regions for provisioning |
| GET | `/linode-accounts/{id}/create/types` | Instance types |
| GET | `/linode-accounts/{id}/create/images` | OS images |
| GET | `/linode-accounts/{id}/create/ssh-keys` | Account SSH keys |
| GET | `/linode-accounts/{id}/create/tags` | Tags |
| POST | `/linode-accounts/{id}/create/instance` | Provision new Linode |
| POST | `/servers/wizard/linode/preview` | Preview import into existing account |
| POST | `/servers/wizard/linode/import` | Import selected instances |
| POST | `/servers/{id}/linode-provision-sync` | Poll provision until IPv4 ready |
| POST | `/servers/{id}/linode-delete` | Start Linode delete |
| POST | `/servers/{id}/linode-delete-sync` | Poll delete completion |
| GET | `/linode-wizard-jobs/{job_id}` | Poll job |

**Invoices:** synced into `server_invoices` per linked server during account sync (`src/linode_wizard/invoices.rs`). External API: Linode `/account/invoices` + line items.

**Prebills:** after importing closed invoices (`status = paid`), sync upserts **one** estimated bill per account per open service month (`status = prebill`) for the current month plus the next two. Amount is the sum of each still-open instance (from `monthly_cost`, type monthly price, or highest recent paid line). Invoice number: `linode:prebill:{YYYY-MM}:{linode_account_id}`. Due date: **1st of the following month** (when Linode actually invoices — July usage → `2026-08-01`). When every instance in a period has a real invoice, that account prebill is removed. Shows as a single amber dashed event on `/finance/calendar`.

---

## Hetzner

**Auth:** API token (`api_token` on `hetzner_accounts`).

**Account sync:** servers → `servers`, invoices → `server_invoices`, DNS IP linking, geolocation fill.

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/hetzner-accounts/wizard/preview` | Validate token, list servers |
| POST | `/hetzner-accounts/wizard/import` | Create account + import servers |
| POST | `/hetzner-accounts/{id}/sync` | Re-sync servers + billing records |
| GET | `/hetzner-accounts/{id}/create/regions` | Locations |
| GET | `/hetzner-accounts/{id}/create/types` | Server types (filtered) |
| GET | `/hetzner-accounts/{id}/create/type-catalog` | Full type catalog |
| GET | `/hetzner-accounts/{id}/create/images` | OS images |
| GET | `/hetzner-accounts/{id}/create/ssh-keys` | SSH keys |
| GET | `/hetzner-accounts/{id}/create/labels` | Labels |
| POST | `/hetzner-accounts/{id}/create/server` | Provision new server |
| POST | `/hetzner-accounts/{id}/invoices/import` | PDF invoice import (multipart) |
| POST | `/hetzner-invoices/{id}/sync-items` | Sync line items to servers |
| POST | `/servers/wizard/hetzner/preview` | Preview import into existing account |
| POST | `/servers/wizard/hetzner/import` | Import selected servers |
| POST | `/servers/{id}/hetzner-provision-sync` | Poll provision status |
| GET | `/hetzner-wizard-jobs/{job_id}` | Poll job |

**Invoices (two paths):**

1. **API sync** — during account sync, Hetzner billing API → `server_invoices` (`src/hetzner_wizard/invoices.rs`).
2. **PDF import** — dedicated `hetzner_invoices` + `hetzner_invoice_items` tables (`migrations/018_hetzner_invoices.sql`, `021_hetzner_invoice_items.sql`). UI: `hetzner-invoice-add-button.tsx`, detail page sections for imported vs synced invoices.

---

## OVH

**Auth:** Three-key OVH API signature (not a single bearer token).

| Field | Column on `ovh_accounts` |
|-------|--------------------------|
| Application key (AK) | `application_key` |
| Application secret (AS) | `application_secret` |
| Consumer key (CK) | `consumer_key` |
| API region | `endpoint` — `ovh-eu`, `ovh-us`, or `ovh-ca` (default) |

**Endpoints (base URLs):**

| `endpoint` value | API base |
|------------------|----------|
| `ovh-eu` | `https://eu.api.ovh.com/1.0` |
| `ovh-us` | `https://api.us.ovhcloud.com/1.0` |
| `ovh-ca` | `https://ca.api.ovh.com/1.0` |

Signature: `$1$` + SHA1(`AS+CK+METHOD+URL+BODY+TIMESTAMP`). Client: `src/ovh_wizard/client.rs`. Reference SDK: `context/python-ovh/`.

### Creating API credentials

1. Create an application at the OVH API portal for your region (EU / US / CA).
2. Note the **application key** and **application secret**.
3. Request a **consumer key** with the grants you need (at minimum: `GET /me`, `GET /vps/*`, `GET /dedicated/server/*` for server sync).
4. For future invoice sync, also grant `GET /me/bill` and `GET /me/bill/*`.

Wildcard paths require a trailing slash in grant rules (e.g. `/vps/` not `/vps`).

### API endpoints (SelfOS)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/ovh-accounts/wizard/preview` | Validate keys, fetch `/me`, list VPS + dedicated |
| POST | `/ovh-accounts/wizard/import` | Create account + import servers |
| POST | `/ovh-accounts/{id}/sync` | Re-sync profile + servers |
| POST | `/servers/wizard/ovh/preview` | Preview import into existing account |
| POST | `/servers/wizard/ovh/import` | Import selected servers |
| GET | `/ovh-wizard-jobs/{job_id}` | Poll job |
| GET | `/ovh-accounts/{id}/delete-preview?cascade=` | Delete impact preview |
| POST | `/ovh-accounts/{id}/delete-with-options` | Delete with `{ "cascade": bool }` |

### Account sync (implemented)

`POST /ovh-accounts/{id}/sync` runs an async job (`src/ovh_wizard/sync.rs`):

1. **Profile** — `GET /me` → update `account_name`, `account_email` (when not conflicting).
2. **Servers** — list VPS (`GET /vps/`, details per service) and dedicated (`GET /dedicated/server/`) → create or update `servers` rows. Remote id stored as `ovh_server_id` (`vps:{name}` or `dedicated:{name}`).
3. **DNS linking** — match `dns_records` A/AAAA values to server IPs (`src/dns_server_link.rs`).
4. **Geolocation** — fill country/lat/lon from IPv4 (`src/ip_geolocation.rs`).

Job summary fields: `servers_created`, `servers_updated`, `servers_skipped`.

### Server import (implemented)

From the OVH account detail page or server add flow:

- **Import existing** — `OvhServerImportButton` → preview/import wizard (no API ordering).
- Servers link via `servers.ovh_account_id` and `servers.ovh_server_id`.

**Not implemented:** API-based server create/provision (OVH ordering is region/product-specific; use import + manual create at OVH, then sync).

### Invoices (not implemented)

The OVH account detail page shows an **Invoices** section and a **Paid till now** stat, but these read existing `server_invoices` linked through OVH servers — **sync does not import OVH bills**.

| Capability | Linode | Hetzner | OVH |
|------------|--------|---------|-----|
| Auto-sync invoices on account sync | Yes → `server_invoices` | Yes → `server_invoices` | **No** |
| Dedicated invoice entity | — | `hetzner_invoices` + items | — |
| PDF import | — | Yes | — |

**OVH API (available, unused):** `GET /me/bill`, `GET /me/bill/{billId}`, `GET /me/bill/{billId}/details/{billDetailId}` — documented in `context/python-ovh/README.rst`. A future implementation would map bill line items to synced servers and upsert `server_invoices` (similar to `src/linode_wizard/invoices.rs`).

Until then, add `server_invoices` manually per server, or use the relation **+** button on the detail page.

### Database (`migrations/022_ovh.sql`)

**`ovh_accounts`**

| Column | Notes |
|--------|-------|
| `account_email` | UNIQUE; from `/me` on import/sync |
| `application_key`, `application_secret`, `consumer_key` | API credentials |
| `endpoint` | Default `ovh-ca` |
| `account_name` | Display label |
| `project_id` | Optional FK → `projects` |

**`servers` additions:** `ovh_account_id`, `ovh_server_id` (indexed).

**`ovh_wizard_previews`:** Staging table for preview/import (auth + response JSON).

Entity prefix: `oac` (OVH Account).

### Frontend files (OVH)

| File | Role |
|------|------|
| `ovh-account-wizard.tsx` | Connect new account |
| `ovh-account-detail-page.tsx` | Sync button, servers, invoices (read-only) |
| `ovh-account-section-cards.tsx` | Dashboard cards + context-menu sync |
| `ovh-account-status-card.tsx` | Server count, monthly estimate, paid totals |
| `ovh-server-import-button.tsx` | Import wizard entry |
| `use-ovh-account-sync.ts` | Sync mutation + job polling |
| `use-ovh-account-stats.ts` | Stats from servers + `server_invoices` |
| `lib/ovh-wizard-api.ts` | API client |
| `lib/ovh-brand.tsx` | Brand color `#123F6D` |

Incoming relations (`entity-relations.ts`): `servers:ovh_account_id`, `server-invoices:ovh_account_id:through`.

---

## Porkbun

**Auth:** API key + secret API key (`api_key`, `secret_api_key` on `porkbun_accounts`).

**Sync imports:** domains → `domains`, DNS records → `dns_records`. Domains link via `domains.porkbun_account_id`.

**Cloudflare dual-link:** sync/import also calls Porkbun `getNs`, detects Cloudflare nameservers, sets `dns_provider=Cloudflare` + `nameservers`, and fills `cloudflare_account_id` / `cloudflare_zone_id` when the zone is known in SelfOS (existing domain row or live zones from stored Cloudflare accounts). Porkbun DNS records are **not** imported for CF-parked domains.

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/porkbun-accounts/wizard/preview` | Validate keys, list domains |
| POST | `/porkbun-accounts/wizard/import` | Import account + domains |
| POST | `/porkbun-accounts/{id}/sync` | Re-sync domains and DNS |
| GET | `/porkbun-wizard-jobs/{job_id}` | Poll job |
| POST | `/porkbun-accounts/{id}/webhook/register` | Register webhook |
| POST | `/porkbun-accounts/{id}/webhook/test` | Test webhook |

Also: `src/porkbun_dns/` for DNS Manager operations. Webhook receiver: `POST /porkbun/webhook/{account_id}`.

**Frontend:** `porkbun-account-wizard.tsx`, `porkbun-account-status-card.tsx`, brand color `#E91E8C`.

---

## Azure

**Auth:** OAuth (popup flow via `/azure/oauth/callback`) or service principal (`tenant_id`, `client_id`, `client_secret`, `subscription_id`).

**Sync imports:** VMs → `servers` via `servers.azure_account_id` + `servers.azure_vm_id`.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/azure-accounts/oauth/status` | OAuth config status |
| GET | `/azure-accounts/oauth/authorize` | Start OAuth redirect |
| POST | `/azure-accounts/oauth/exchange` | Exchange auth code |
| POST | `/azure-accounts/wizard/preview-oauth` | Preview via OAuth |
| POST | `/azure-accounts/wizard/preview` | Preview via service principal |
| POST | `/azure-accounts/wizard/import` | Import account + VMs |
| POST | `/azure-accounts/{id}/sync` | Re-sync VMs |
| POST | `/servers/wizard/azure/preview` | Preview server import |
| POST | `/servers/wizard/azure/import` | Import VMs |
| GET | `/azure-wizard-jobs/{job_id}` | Poll job |

Entity prefix: `azc`. Migration: `024_azure.sql`, `025_azure_oauth.sql`.

**Frontend:** `azure-account-wizard.tsx`, `azure-account-pick-card.tsx`, OAuth callback at `/azure/oauth/callback`, brand color `#0078D4`.

---

## Arvan

**Auth:** API key (`api_key` on `arvan_accounts`). Iranian CDN/cloud provider.

**Sync imports:** servers → `servers` via `servers.arvan_account_id` + `servers.arvan_server_id`. Billing stats cached on account row.

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/arvan-accounts/wizard/preview` | Validate key, list servers |
| POST | `/arvan-accounts/wizard/import` | Import account + servers |
| POST | `/arvan-accounts/{id}/sync` | Re-sync servers + billing |
| GET | `/arvan-accounts/{id}/stats` | Balance and usage stats |
| POST | `/servers/wizard/arvan/preview` | Preview server import |
| POST | `/servers/wizard/arvan/import` | Import servers |
| GET | `/arvan-wizard-jobs/{job_id}` | Poll job |

Also: `src/arvan_dns/` for DNS Manager operations on Arvan-managed domains.

Entity prefix: `arc`. Migration: `030_arvan.sql`, `031_arvan_domains.sql`.

**Frontend:** `arvan-account-wizard.tsx`, `arvan-account-status-card.tsx`, `arvan-account-pick-card.tsx`, brand color `#00A3A3`.

**Arvan Manager:** live server browser at `/servers/arvan-manager`. See [arvan-manager.md](./arvan-manager.md).

---

## Live DNS Managers

Three providers expose live DNS CRUD for the DNS Manager UI (`/domains/dns-manager`). Full guide: [dns-manager.md](./dns-manager.md).

| Provider | Module | API prefix |
|----------|--------|------------|
| Cloudflare | `src/cloudflare_dns/` | `/cloudflare-dns/domains/...` |
| Porkbun | `src/porkbun_dns/` | `/porkbun-dns/domains/...` |
| Arvan | `src/arvan_dns/` | `/arvan-dns/domains/...` |

Each supports: list domains, list/create/update/delete records for a domain.

**Frontend hooks:** `use-cloudflare-dns.ts`, `use-porkbun-dns.ts`, `use-arvan-dns.ts`.

---

## Linode Manager

Live Linode instance operations separate from account sync. UI at `/servers/linode-manager`. Full guide: [linode-manager.md](./linode-manager.md).

| Capability | Endpoint prefix |
|------------|-----------------|
| List accounts + instances | `/linode-manager/accounts/...` |
| Stats + transfer | `/instances/{id}/stats`, `/transfer` |
| Boot / delete | `/instances/{id}/boot`, `/delete` |
| DNS/domain cleanup | `/delete-dns-preview`, `/delete-dns-records`, `/delete-domain-preview`, `/delete-domains` |

**Frontend:** `linode-manager-workspace.tsx`, `use-linode-manager.ts`.

---

## Server remote IDs

| Provider | Column | Format |
|----------|--------|--------|
| Linode | `linode_instance_id` | Numeric instance id |
| Hetzner | `hetzner_server_id` | Numeric server id |
| OVH | `ovh_server_id` | `vps:{serviceName}` or `dedicated:{serviceName}` |
| Azure | `azure_vm_id` | Azure resource id |
| Arvan | `arvan_server_id` | Arvan server id |

---

## Account delete

Each provider exposes delete preview + execute:

| Provider | Preview | Delete |
|----------|---------|--------|
| Cloudflare | `GET /cloudflare-accounts/{id}/delete-preview` | `POST /cloudflare-accounts/{id}/delete-with-options` |
| Porkbun | `GET /porkbun-accounts/{id}/delete-preview` | `POST /porkbun-accounts/{id}/delete-with-options` |
| Linode | `GET /linode-accounts/{id}/delete-preview` | `POST /linode-accounts/{id}/delete-with-options` |
| Hetzner | `GET /hetzner-accounts/{id}/delete-preview` | `POST /hetzner-accounts/{id}/delete-with-options` |
| OVH | `GET /ovh-accounts/{id}/delete-preview` | `POST /ovh-accounts/{id}/delete-with-options` |
| Azure | `GET /azure-accounts/{id}/delete-preview` | `POST /azure-accounts/{id}/delete-with-options` |
| Arvan | `GET /arvan-accounts/{id}/delete-preview` | `POST /arvan-accounts/{id}/delete-with-options` |

Query/body: `cascade` — when `true`, delete linked servers (and related records per preview); when `false`, unlink and keep servers.

---

## Verify after changes

```bash
make verify
cargo test && cargo clippy -- -D warnings
cd frontend && bun run build
```

Manual smoke test: import account → poll job → sync → confirm servers on detail page. For OVH, confirm API keys have correct regional endpoint and grants.