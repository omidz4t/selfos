# SelfOS API Reference

**Last updated:** 2026-07-13

Base URL (with `make dev`): `http://127.0.0.1:8070/api/v1`  
Bare `cargo run` without `PORT` still defaults to port **3000**.

**Swagger UI:** http://127.0.0.1:8070/swagger-ui/  
**OpenAPI JSON:** http://127.0.0.1:8070/api-docs/openapi.json

All endpoints return JSON unless noted (blob download streams bytes). Timestamps are ISO-8601 strings. Booleans are JSON `true`/`false`.

Do not paste real credentials, wallet addresses, or personal records into examples — use placeholders only.

## Standard CRUD Pattern

**42 generated entity modules** (38 single-id + 4 composite) expose this pattern under `/api/v1/{section}`:

| Method | Path | Description |
|--------|------|-------------|
| GET | `/resource` | List all (entity-specific query filters) |
| POST | `/resource` | Create |
| GET | `/resource/:id` | Get by ID |
| PUT | `/resource/:id` | Full update |
| PATCH | `/resource/:id` | Partial update |
| DELETE | `/resource/:id` | Delete |

**Composite-key tables** use two-segment paths:

| Resource | Path pattern |
|----------|--------------|
| `server-projects` | `/{server_id}/{project_id}` |
| `project-people` | `/{project_id}/{person_id}` |
| `project-domains` | `/{project_id}/{domain_id}` |
| `project-dns-records` | `/{project_id}/{dns_record_id}` |

## Health

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Service health (`status`, `service`, `websocket_connections`) |

## Resources

Sections map 1:1 to `frontend/src/sections.ts` (**42** sections). See [schema.md](./schema.md) and [sections-reference.md](./sections-reference.md) for table details.

### Core

| Section | Path | Notes |
|---------|------|-------|
| Providers | `/providers` | Cloud/hosting provider registry |
| Provider Accounts | `/provider-accounts` | Filter: `?provider_id=` |
| Cloudflare Accounts | `/cloudflare-accounts` | Wizard: [provider-wizards.md](./provider-wizards.md#cloudflare) |
| Linode Accounts | `/linode-accounts` | Wizard + Linode Manager |
| Hetzner Accounts | `/hetzner-accounts` | Wizard + invoice import |
| OVH Accounts | `/ovh-accounts` | Three-key API auth |
| Azure Accounts | `/azure-accounts` | OAuth + service principal |
| Arvan Accounts | `/arvan-accounts` | Iranian CDN/cloud provider |
| Blobs | `/blobs` | Metadata CRUD; binary via [blobs.md](./blobs.md) |
| Projects | `/projects` | Project grouping |

### People

| Section | Path | Notes |
|---------|------|-------|
| People | `/people` | Contacts and collaborators |

### Websites

| Section | Path | Notes |
|---------|------|-------|
| Websites | `/websites` | Registrars, DNS panels, hosting panels |
| Website Accounts | `/website-accounts` | Filter: `?website_id=` |

### Domains

| Section | Path | Notes |
|---------|------|-------|
| Domains | `/domains` | Filters: `?status=`, `?owner_person_id=`, `?purchased_for_person_id=`, `?purchased_from_website_id=`, `?managed_by_website_id=` |
| DNS Records | `/dns-records` | Filter: `?domain_id=` |
| Domain Activities | `/domain-activities` | Filter: `?domain_id=` |
| Porkbun Accounts | `/porkbun-accounts` | Porkbun registrar/DNS |

### Servers

| Section | Path | Notes |
|---------|------|-------|
| Servers | `/servers` | Filters: `?status=`, `?linode_account_id=`, `?hetzner_account_id=`, `?ovh_account_id=`, `?azure_account_id=`, `?arvan_account_id=` |
| Person Keys | `/person-keys` | Filter: `?person_id=` |
| Person Key Access | `/person-key-access` | Key access grants |
| Server Access | `/server-access` | Filter: `?server_id=&person_id=` |
| Server Services | `/server-services` | Filter: `?server_id=` |
| Server Service Accounts | `/server-service-accounts` | Filter: `?server_service_id=` |
| Server Systemd Units | `/server-systemd-units` | Filter: `?server_id=` |
| Server Activities | `/server-activities` | Filter: `?server_id=` |

### Finance

| Section | Path | Notes |
|---------|------|-------|
| Domain Invoices | `/domain-invoices` | Filter: `?domain_id=&status=` |
| Server Invoices | `/server-invoices` | Filter: `?server_id=&status=` |
| Hetzner Invoices | `/hetzner-invoices` | PDF-imported invoices |
| Subscriptions | `/subscriptions` | Filter: `?status=&billing_cycle=&category=&website_id=` |
| Subscription Invoices | `/subscription-invoices` | Filter: `?subscription_id=&status=` |
| Payouts | `/payouts` | People payments; filter `?person_id=&project_id=&status=&frequency=` |
| Wallets | `/wallets` | Public addresses; filter `?network=&person_id=` |
| Wallet Transactions | `/wallet-transactions` | History + notes; filter `?wallet_id=&payout_id=` |
| Wallets (sync) | `POST /wallets/{id}/sync` | Import **public** chain history into DB (no private keys) |
| People (wallet helper) | `POST /people/{id}/ensure-wallet` | Ensure a wallet row for a person public address |
| Exchange Rates | `/exchange-rates` | Filter: `?from_currency=&to_currency=` |
| Exchange Rates (crypto) | `POST /exchange-rates/sync-crypto` | Refresh crypto USD rates |

### Relations

| Section | Path | Notes |
|---------|------|-------|
| Server Projects | `/server-projects` | Composite key |
| Project People | `/project-people` | Composite key |
| Project Domains | `/project-domains` | Composite key |
| Project DNS Records | `/project-dns-records` | Composite key |
| Hetzner Invoice Items | `/hetzner-invoice-items` | Line items from PDF import |
| Blob References | `/blob-references` | Link blobs to entities |

### Meta

| Section | Path | Notes |
|---------|------|-------|
| Tags | `/tags` | Global tag definitions |
| Tag Assignments | `/tag-assignments` | Filter: `?tag_id=&taggable_type=&taggable_id=` |

## Global Search

| Method | Path | Description |
|--------|------|-------------|
| GET | `/search?q=` | Cross-entity text search (servers, domains, websites, projects, people) |

## Me / Identity

| Method | Path | Description |
|--------|------|-------------|
| GET | `/me` | Current person identity |
| POST | `/me/sync-local-keys` | Import keys from `~/.ssh` |
| POST | `/me/generate-ssh-key` | Generate and store a new SSH key pair |

## Person Default Key

| Method | Path | Description |
|--------|------|-------------|
| PATCH | `/people/{person_id}/default-key` | Set default SSH key for a person |

## Database Admin

| Method | Path | Description |
|--------|------|-------------|
| GET | `/database/info` | SQLite file info and table counts |
| GET | `/database/export` | Download SQLite backup |
| POST | `/database/import` | Restore from uploaded backup |
| POST | `/database/wipe` | Delete all local rows (keeps schema; no cloud deletes) |

## Provider Favicon

| Method | Path | Description |
|--------|------|-------------|
| POST | `/providers/{id}/fetch-info` | Scrape favicon/title from provider website |
| POST | `/websites/{id}/fetch-info` | Scrape favicon/title from website URL |

## Blobs

Binary upload/download. See [blobs.md](./blobs.md).

| Method | Path | Description |
|--------|------|-------------|
| POST | `/blobs/upload` | Multipart upload (`file` or `blob` field) |
| GET | `/blobs/{id}/download` | Stream file with correct headers |

## SSH Sessions

Persistent browser terminal sessions. See [ssh.md](./ssh.md).

| Method | Path | Description |
|--------|------|-------------|
| GET | `/ssh-sessions` | List all sessions |
| POST | `/ssh-sessions` | Create session (`label`, `host`, `port`, `username`, optional `password`/`private_key`) |
| GET | `/ssh-sessions/{id}` | Get session |
| PUT/PATCH | `/ssh-sessions/{id}` | Rename session (`label`) |
| DELETE | `/ssh-sessions/{id}` | Disconnect and remove |

### WebSocket

| Path | Description |
|------|-------------|
| `GET /ws/ssh` | New SSH connection (send `SshConnectConfig` JSON as first message) |
| `GET /ws/ssh/{session_id}` | Attach to existing session |

WebSocket messages use tagged JSON (`type`: `stdin`, `resize`, `close` from client; `session`, `stdout`, `stderr`, `history`, `error`, `closed` from server).

## Server Operations

| Method | Path | Description |
|--------|------|-------------|
| POST | `/servers/{id}/introspect` | Start SSH introspect job. Body: `{ "password"?: string, "private_key"?: string }` |
| GET | `/introspect-jobs/{job_id}` | Poll introspect job |
| POST | `/servers/{id}/probe-local-ssh-key` | Test local `~/.ssh` key against server |

### Server Delete DNS

| Method | Path | Description |
|--------|------|-------------|
| GET | `/servers/{id}/delete-dns-preview` | Preview DNS records to delete |
| POST | `/servers/{id}/delete-dns-records` | Delete linked DNS records |
| GET | `/servers/{id}/delete-domain-preview` | Preview domains to delete |
| POST | `/servers/{id}/delete-domains` | Delete linked domains |

## Deployments

Provision Madmail, Bedrud, or Chatmail Relay on Linode (or existing server). See [deployment.md](./deployment.md).

| Method | Path | Description |
|--------|------|-------------|
| POST | `/deployments` | Start deployment job |
| GET | `/deployments/bedrud-releases` | List Bedrud GitHub releases with server tarballs |
| GET | `/deployment-jobs/{job_id}` | Poll typed deployment job (404 if not `job_type=deployment`) |
| POST | `/deployment-jobs/{job_id}/madmail/sync` | Sync Madmail stats |
| POST | `/deployment-jobs/{job_id}/bedrud/users` | List Bedrud users over SSH |
| POST | `/deployment-jobs/{job_id}/bedrud/promote` | Promote Bedrud user over SSH |
| POST | `/deployment-jobs/{job_id}/bedrud/replace-binary` | Upload local binary/archive and restart |
| POST | `/deployment-jobs/{job_id}/bedrud/update-release` | Install chosen GitHub release and restart |
| POST | `/deployment-jobs/{job_id}/bedrud/config/load` | Load Bedrud config YAML over SSH |
| POST | `/deployment-jobs/{job_id}/bedrud/config/save` | Save Bedrud config YAML (optional restart) |
| POST | `/deployment-jobs/{job_id}/relay/registration/sync` | Sync relay registration |
| POST | `/deployment-jobs/{job_id}/relay/registration` | Set relay registration |
| POST | `/deployment-jobs/{job_id}/delete` | Delete deployment |
| POST | `/deployment-jobs/{job_id}/shutdown` | Shutdown deployment |
| GET | `/deployment-jobs/{job_id}/delete-dns-preview` | Preview DNS deletions for deployment |

## Background Jobs

Shared job store for deployments, provider sync, introspect, etc. See [background-jobs.md](./background-jobs.md).

| Method | Path | Description |
|--------|------|-------------|
| GET | `/background-jobs?limit=50` | List recent jobs + `active_count` (max limit 200) |
| GET | `/background-jobs/{job_id}` | Get any job by id |
| GET | `/background-jobs/{job_id}/logs/download` | Download gzip log archive |

### WebSocket

| Path | Description |
|------|-------------|
| `GET /ws/job-logs/{job_id}` | Live job log stream (`history`, `line`, `finished`, `error`) |

## Provider Wizards

Cloud provider flows (preview → import job → poll, plus sync and provisioning). Full behavior: [provider-wizards.md](./provider-wizards.md).

### Cloudflare — `/cloudflare-accounts`

| Method | Path | Description |
|--------|------|-------------|
| POST | `/cloudflare-accounts/wizard/preview` | Validate credentials, list zones |
| POST | `/cloudflare-accounts/wizard/import` | Import zones/domains → `{ job_id }` |
| POST | `/cloudflare-accounts/{id}/sync` | Re-sync zones and DNS |
| GET | `/cloudflare-wizard-jobs/{job_id}` | Poll wizard job |
| GET | `/cloudflare-accounts/{id}/delete-preview` | Delete impact (`?cascade=`) |
| POST | `/cloudflare-accounts/{id}/delete-with-options` | Delete with `{ "cascade": bool }` |

### Porkbun — `/porkbun-accounts`

| Method | Path | Description |
|--------|------|-------------|
| POST | `/porkbun-accounts/wizard/preview` | Validate API keys, list domains |
| POST | `/porkbun-accounts/wizard/import` | Import account + domains |
| POST | `/porkbun-accounts/{id}/sync` | Re-sync domains and DNS |
| GET | `/porkbun-wizard-jobs/{job_id}` | Poll wizard job |
| POST | `/porkbun-accounts/{id}/webhook/register` | Register webhook endpoint |
| POST | `/porkbun-accounts/{id}/webhook/test` | Send test webhook |
| GET | `/porkbun-accounts/{id}/delete-preview` | Delete impact |
| POST | `/porkbun-accounts/{id}/delete-with-options` | Delete with options |

### Linode — `/linode-accounts`

| Method | Path | Description |
|--------|------|-------------|
| POST | `/linode-accounts/wizard/preview` | Profile + instances |
| POST | `/linode-accounts/wizard/import` | Import account + servers |
| POST | `/linode-accounts/{id}/sync` | Re-sync instances + invoices |
| GET | `/linode-accounts/{id}/create/regions` | Regions |
| GET | `/linode-accounts/{id}/create/types` | Instance types |
| GET | `/linode-accounts/{id}/create/images` | Images |
| GET | `/linode-accounts/{id}/create/ssh-keys` | SSH keys |
| POST | `/linode-accounts/{id}/create/sync-managed-keys` | Sync managed keys to Linode |
| GET | `/linode-accounts/{id}/create/tags` | Tags |
| POST | `/linode-accounts/{id}/create/instance` | Provision instance |
| POST | `/servers/wizard/linode/preview` | Preview server import |
| POST | `/servers/wizard/linode/import` | Import servers |
| POST | `/servers/{id}/linode-provision-sync` | Poll provision |
| POST | `/servers/{id}/linode-delete` | Start remote delete |
| POST | `/servers/{id}/linode-delete-sync` | Poll delete |
| POST | `/servers/{id}/linode-shutdown` | Graceful shutdown |
| GET | `/linode-wizard-jobs/{job_id}` | Poll wizard job |
| GET | `/linode-accounts/{id}/delete-preview` | Delete impact |
| POST | `/linode-accounts/{id}/delete-with-options` | Delete with options |

### Hetzner — `/hetzner-accounts`

| Method | Path | Description |
|--------|------|-------------|
| POST | `/hetzner-accounts/wizard/preview` | Validate token, list servers |
| POST | `/hetzner-accounts/wizard/import` | Import account + servers |
| POST | `/hetzner-accounts/{id}/sync` | Re-sync servers + billing |
| GET | `/hetzner-accounts/{id}/create/regions` | Locations |
| GET | `/hetzner-accounts/{id}/create/types` | Server types |
| GET | `/hetzner-accounts/{id}/create/type-catalog` | Type catalog |
| GET | `/hetzner-accounts/{id}/create/images` | Images |
| GET | `/hetzner-accounts/{id}/create/ssh-keys` | SSH keys |
| GET | `/hetzner-accounts/{id}/create/labels` | Labels |
| POST | `/hetzner-accounts/{id}/create/server` | Provision server |
| POST | `/hetzner-accounts/{id}/invoices/import` | PDF invoice import (multipart) |
| POST | `/hetzner-invoices/{id}/sync-items` | Sync invoice line items |
| POST | `/servers/wizard/hetzner/preview` | Preview server import |
| POST | `/servers/wizard/hetzner/import` | Import servers |
| POST | `/servers/{id}/hetzner-provision-sync` | Poll provision |
| GET | `/hetzner-wizard-jobs/{job_id}` | Poll wizard job |
| GET | `/hetzner-accounts/{id}/delete-preview` | Delete impact |
| POST | `/hetzner-accounts/{id}/delete-with-options` | Delete with options |

### OVH — `/ovh-accounts`

Auth: `application_key`, `application_secret`, `consumer_key`, `endpoint` (`ovh-eu` \| `ovh-us` \| `ovh-ca`). Invoice sync not implemented.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/ovh-accounts/wizard/preview` | Validate keys, list VPS + dedicated |
| POST | `/ovh-accounts/wizard/import` | Import account + servers |
| POST | `/ovh-accounts/{id}/sync` | Re-sync profile + servers + DNS |
| POST | `/servers/wizard/ovh/preview` | Preview server import |
| POST | `/servers/wizard/ovh/import` | Import servers |
| GET | `/ovh-wizard-jobs/{job_id}` | Poll wizard job |
| GET | `/ovh-accounts/{id}/delete-preview` | Delete impact |
| POST | `/ovh-accounts/{id}/delete-with-options` | Delete with options |

### Azure — `/azure-accounts`

| Method | Path | Description |
|--------|------|-------------|
| GET | `/azure-accounts/oauth/status` | OAuth configuration status |
| GET | `/azure-accounts/oauth/authorize` | Start OAuth flow (redirect URL) |
| POST | `/azure-accounts/oauth/exchange` | Exchange auth code for tokens |
| POST | `/azure-accounts/wizard/preview-oauth` | Preview via OAuth tokens |
| POST | `/azure-accounts/wizard/preview` | Preview via service principal |
| POST | `/azure-accounts/wizard/import` | Import account + VMs |
| POST | `/azure-accounts/{id}/sync` | Re-sync VMs |
| POST | `/servers/wizard/azure/preview` | Preview server import |
| POST | `/servers/wizard/azure/import` | Import VMs |
| GET | `/azure-wizard-jobs/{job_id}` | Poll wizard job |
| GET | `/azure-accounts/{id}/delete-preview` | Delete impact |
| POST | `/azure-accounts/{id}/delete-with-options` | Delete with options |

### Arvan — `/arvan-accounts`

| Method | Path | Description |
|--------|------|-------------|
| POST | `/arvan-accounts/wizard/preview` | Validate API key, list servers |
| POST | `/arvan-accounts/wizard/import` | Import account + servers |
| POST | `/arvan-accounts/{id}/sync` | Re-sync servers + billing stats |
| GET | `/arvan-accounts/{id}/stats` | Account balance and usage stats |
| POST | `/servers/wizard/arvan/preview` | Preview server import |
| POST | `/servers/wizard/arvan/import` | Import servers |
| GET | `/arvan-wizard-jobs/{job_id}` | Poll wizard job |
| GET | `/arvan-accounts/{id}/delete-preview` | Delete impact |
| POST | `/arvan-accounts/{id}/delete-with-options` | Delete with options |

## Live DNS Managers

Provider-scoped DNS CRUD for the DNS Manager UI (`/domains/dns-manager`).

### Cloudflare DNS — `/cloudflare-dns`

| Method | Path | Description |
|--------|------|-------------|
| GET | `/cloudflare-dns/domains` | List managed domains |
| GET | `/cloudflare-dns/domains/{domain_id}/records` | List records |
| POST | `/cloudflare-dns/domains/{domain_id}/records` | Create record |
| PATCH | `/cloudflare-dns/domains/{domain_id}/records/{record_id}` | Update record |
| DELETE | `/cloudflare-dns/domains/{domain_id}/records/{record_id}` | Delete record |

### Porkbun DNS — `/porkbun-dns`

Same pattern as Cloudflare under `/porkbun-dns/domains/...`.

### Arvan DNS — `/arvan-dns`

Same pattern as Cloudflare under `/arvan-dns/domains/...`.

## Linode Manager

Live Linode instance operations for the Linode Manager UI (`/servers/linode-manager`).

| Method | Path | Description |
|--------|------|-------------|
| GET | `/linode-manager/accounts` | List Linode accounts |
| GET | `/linode-manager/accounts/{account_id}/instances` | List live instances |
| GET | `/linode-manager/accounts/{account_id}/instances/{instance_id}/stats` | CPU/network stats |
| GET | `/linode-manager/accounts/{account_id}/instances/{instance_id}/transfer` | Transfer usage |
| POST | `/linode-manager/accounts/{account_id}/instances/{instance_id}/boot` | Boot instance |
| POST | `/linode-manager/accounts/{account_id}/instances/{instance_id}/delete` | Delete instance |
| GET | `/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-dns-preview` | DNS delete preview |
| POST | `/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-dns-records` | Delete DNS records |
| GET | `/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-domain-preview` | Domain delete preview |
| POST | `/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-domains` | Delete domains |

## Arvan Manager

Live Arvan server browser. See [arvan-manager.md](./arvan-manager.md).

| Method | Path | Description |
|--------|------|-------------|
| GET | `/arvan-manager/accounts` | List Arvan accounts |
| GET | `/arvan-manager/accounts/{account_id}/servers` | Live servers from Arvan API |

## Porkbun Webhook

| Method | Path | Description |
|--------|------|-------------|
| POST | `/porkbun/webhook/{account_id}` | Inbound webhook receiver (public) |

## Error Responses

```json
{
  "error": "not found",
  "message": "provider with id 99 not found"
}
```

| Status | Meaning |
|--------|---------|
| 400 | Bad request / validation error |
| 404 | Resource not found |
| 409 | Conflict (unique constraint) |
| 500 | Internal server error |

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `sqlite:selfos.db` | SQLite connection string |
| `HOST` | `127.0.0.1` | Bind address (loopback-only by default) |
| `PORT` | `3000` binary default; **`8070`** via `make dev` / `make run` | Listen port |
| `RUST_LOG` | `selfos_backend=info` | Log level |

Frontend Vite proxy uses `BACKEND_URL` (Makefile default `http://127.0.0.1:8070`).

Agent tools: see [../mcp/README.md](../mcp/README.md) (`make mcp`, HTTP on `:8072`).