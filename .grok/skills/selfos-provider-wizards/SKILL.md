---
name: selfos-provider-wizards
description: >
  Implement SelfOS cloud provider wizards: Cloudflare, Linode, Hetzner, and OVH account
  import/sync, server create/import, invoice import, and account delete flows.
  Use when editing provider account wizards, server provisioning, or cloud API integration.
  Triggers: /selfos-provider-wizards, hetzner wizard, linode wizard, cloudflare wizard,
  ovh wizard, import account, create server, provision.
---

# SelfOS Provider Wizards

Full docs: `docs/provider-wizards.md` · New provider: `docs/adding-a-provider.md`

Provider-specific flows beyond standard CRUD. Each follows a **preview → import job → poll** pattern.

## Backend modules

| Provider | Module | Job endpoint |
|----------|--------|--------------|
| Cloudflare | `src/cloudflare_wizard/` | `cloudflare-wizard-jobs/{job_id}` |
| Linode | `src/linode_wizard/` | `linode-wizard-jobs/{job_id}` |
| Hetzner | `src/hetzner_wizard/` | `hetzner-wizard-jobs/{job_id}` |
| OVH | `src/ovh_wizard/` | `ovh-wizard-jobs/{job_id}` |

Account delete: `src/{provider}_account_delete/` (Cloudflare, Linode, Hetzner, OVH).

All mounted in `src/app.rs` under `/api/v1`.

## Common wizard pattern

1. **Preview** — `POST /{provider}-accounts/wizard/preview` with credentials
2. **Import** — `POST /{provider}-accounts/wizard/import` with `preview_id` → `{ job_id }`
3. **Poll** — `GET /{provider}-wizard-jobs/{job_id}` until `completed` | `failed`
4. **Sync** — `POST /{provider}-accounts/{id}/sync` for re-sync

## Hetzner-specific

| Endpoint | Purpose |
|----------|---------|
| `/hetzner-accounts/{id}/create/regions` | Server create regions |
| `/hetzner-accounts/{id}/create/types` | Server types catalog |
| `/hetzner-accounts/{id}/create/images` | OS images |
| `POST /hetzner-accounts/{id}/create` | Provision new server |
| `/hetzner-accounts/{id}/invoices/import` | PDF invoice import |
| `/hetzner-invoices/{id}/sync-items` | Line item sync |
| `/servers/{id}/hetzner-provision-sync` | Poll provision status |

Backend: `src/hetzner_wizard/{create,import,sync,provision_sync,invoice_import,invoice_items}.rs`

Frontend: `hetzner-account-wizard.tsx`, `hetzner-create-server-wizard.tsx`, `hetzner-invoice-*.tsx`, `lib/hetzner-*-api.ts`

## Linode-specific

| Endpoint | Purpose |
|----------|---------|
| `/linode-accounts/{id}/create/types` | Instance types |
| `/linode-accounts/{id}/create/regions` | Regions |
| `/linode-accounts/{id}/create/images` | Images |
| `POST /linode-accounts/{id}/create` | Provision server |
| `/linode-accounts/{id}/servers/import` | Import existing |

Frontend: `linode-account-wizard.tsx`, `linode-create-server-wizard.tsx`, `lib/linode-wizard-api.ts`

## Cloudflare-specific

| Endpoint | Purpose |
|----------|---------|
| `/cloudflare-accounts/wizard/preview` | Validate API token |
| `/cloudflare-accounts/wizard/import` | Import zones/domains |
| `/cloudflare-accounts/{id}/sync` | Re-sync |

Also: `src/cloudflare_dns/` for DNS operations, `src/cloudflare_wizard/zones_apply.rs`.

Frontend: `cloudflare-account-wizard.tsx`, `lib/cloudflare-wizard-api.ts`

## OVH-specific

| Endpoint | Purpose |
|----------|---------|
| `/ovh-accounts/wizard/preview` | Three-key auth + `/me` + VPS/dedicated list |
| `/ovh-accounts/wizard/import` | Import account + servers |
| `/ovh-accounts/{id}/sync` | Profile + servers + DNS (no invoices yet) |
| `/servers/wizard/ovh/preview` | Import into existing account |
| `/servers/wizard/ovh/import` | Import servers |

Auth: `application_key`, `application_secret`, `consumer_key`, `endpoint` (`ovh-ca` default). No API server create. **Invoices not implemented** — UI shows `server_invoices` through servers only; future: `GET /me/bill`.

Backend: `src/ovh_wizard/{client,preview,import,sync,servers}.rs`

Frontend: `ovh-account-wizard.tsx`, `ovh-account-detail-page.tsx`, `lib/ovh-wizard-api.ts`, `use-ovh-account-sync.ts`

## Custom detail pages

Provider accounts often have custom detail layouts:

- `entity-detail-views/cloudflare-account-detail-page.tsx`
- `entity-detail-views/linode-account-detail-page.tsx`
- `entity-detail-views/hetzner-account-detail-page.tsx`
- `entity-detail-views/ovh-account-detail-page.tsx`

Dispatch in `entity-detail-view.tsx`.

## Background jobs

Wizard jobs use `src/background_jobs/` store. Job logs stream via `/ws/job-logs/{job_id}`.

## Verify

```bash
cargo test && cargo clippy -- -D warnings
cd frontend && bun run build
# Manual: import account wizard, create server, poll job completion
```