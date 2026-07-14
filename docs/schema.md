# SelfOS Database Schema

**Module:** Server Management, Activity Logging, Projects, People, Access, DNS, Cloudflare, Exchange Rates, Domain Tracking, Systemd Units, Advanced Billing, Global Tagging, Websites/Sites, Service Credentials, Domain Billing, Wallets, Payouts

**Last updated:** 2026-07-13  
**Database:** SQLite (applied via `migrations/*.sql`)

## Overview

This schema powers a personal infrastructure and life-management backend. It tracks cloud providers, servers, domains, DNS, billing, people, projects, credentials, and activity logs in a single relational model.

**Privacy:** Document columns and shapes only. Never paste real rows (names, emails, wallet addresses, domains, tokens) into this guide or commits.

## Entity Relationship Summary

```mermaid
erDiagram
    providers ||--o{ provider_accounts : has
    provider_accounts ||--o{ servers : hosts
    people ||--o{ person_keys : owns
    people ||--o{ domains : owns
    people ||--o{ server_access : grants
    websites ||--o{ website_accounts : has
    websites ||--o{ domains : purchased_from
    websites ||--o{ domains : managed_by
    cloudflare_accounts ||--o{ domains : manages
    domains ||--o{ dns_records : has
    domains ||--o{ domain_activities : logs
    domains ||--o{ domain_invoices : bills
    servers ||--o{ dns_records : points_to
    servers ||--o{ server_services : runs
    servers ||--o{ server_systemd_units : manages
    servers ||--o{ server_invoices : bills
    servers ||--o{ server_activities : logs
    server_services ||--o{ server_service_accounts : credentials
    projects ||--o{ server_projects : uses
    projects ||--o{ project_people : members
    servers ||--o{ server_projects : assigned
    people ||--o{ project_people : participates
    tags ||--o{ tag_assignments : applied
```

## Tables

### providers
Cloud/hosting service providers (Hetzner, DigitalOcean, etc.).

| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | Auto-increment |
| name | TEXT UNIQUE | Provider name |
| website | TEXT | Public website URL |
| api_base_url | TEXT | API endpoint base |
| created_at / updated_at | TEXT | ISO timestamps |

### provider_accounts
Generic provider login records (credentials stored locally in SQLite).

| Column | Type | Notes |
|--------|------|-------|
| provider_id | FK → providers | |
| account_email | TEXT | Unique per provider (placeholder in docs/seeds) |
| api_key / api_secret | TEXT | Credentials (local only — never commit DB) |
| totp_secret / totp_enabled | TEXT / INTEGER | 2FA |
| is_active | INTEGER | Boolean |

### cloudflare_accounts
Dedicated Cloudflare account credentials.

### linode_accounts
Linode API token and profile metadata. Migration: `009_linode.sql`. Servers link via `servers.linode_account_id` + `servers.linode_instance_id`.

### hetzner_accounts
Hetzner Cloud API token. Migration: `016_hetzner.sql`. Servers link via `servers.hetzner_account_id` + `servers.hetzner_server_id`.

### hetzner_invoices / hetzner_invoice_items
Imported Hetzner PDF invoices and parsed line items. Migrations: `018_hetzner_invoices.sql`, `021_hetzner_invoice_items.sql`. See [provider-wizards.md](./provider-wizards.md).

### porkbun_accounts
Porkbun registrar/DNS API credentials. Migration: `028_porkbun.sql`.

| Column | Notes |
|--------|-------|
| `api_key`, `secret_api_key` | Porkbun API credentials |
| `webhook_endpoint_id`, `webhook_secret` | Webhook registration |
| `project_id` | Optional FK → `projects` |

Domains link via `domains.porkbun_account_id`. Webhook events stored in `porkbun_webhook_events`.

### azure_accounts
Azure subscription credentials. Migrations: `024_azure.sql`, `025_azure_oauth.sql`.

| Column | Notes |
|--------|-------|
| `tenant_id`, `client_id`, `client_secret` | Service principal or OAuth tokens |
| `subscription_id`, `subscription_name` | Azure subscription |
| `project_id` | Optional FK → `projects` |

Servers link via `servers.azure_account_id` + `servers.azure_vm_id`. Entity prefix: `azc`.

### arvan_accounts
Arvan Cloud (Iranian CDN/provider) API credentials. Migration: `030_arvan.sql`.

| Column | Notes |
|--------|-------|
| `api_key` | Arvan API key |
| `account_balance_rials`, `account_balance_display` | Cached balance |
| `monthly_estimate_rials`, `cdn_domain_count` | Billing stats |
| `instances_used`, `cores_used`, `ram_used_mb` | Usage stats |
| `project_id` | Optional FK → `projects` |

Servers link via `servers.arvan_account_id` + `servers.arvan_server_id`. Entity prefix: `arc`.

### ovh_accounts
OVH API credentials (three-key auth). Migration: `022_ovh.sql`.

| Column | Type | Notes |
|--------|------|-------|
| account_email | TEXT UNIQUE | From `/me` on import/sync |
| application_key | TEXT | OVH application key (AK) |
| application_secret | TEXT | Application secret (AS) |
| consumer_key | TEXT | Consumer key (CK) |
| endpoint | TEXT | `ovh-eu`, `ovh-us`, or `ovh-ca` (default) |
| account_name | TEXT | Display name |
| project_id | FK → projects | Optional |

Entity prefix: `oac`. Wizard previews: `ovh_wizard_previews`. Servers: `servers.ovh_account_id`, `servers.ovh_server_id` (`vps:…` / `dedicated:…`). See [provider-wizards.md](./provider-wizards.md).

### projects
Named initiatives grouping servers and people.

| Column | Type | Notes |
|--------|------|-------|
| color | TEXT | Pastel hex from the 20-color palette (Tailwind 300 / shadcn hues, e.g. `#93c5fd`) |

### people
Contacts, clients, collaborators.

### person_keys
SSH/GPG/API keys belonging to people.

### websites
External panels and registrars (Sav.com, Cloudflare dashboard, cPanel).

| Column | Type | Notes |
|--------|------|-------|
| site_type | TEXT | registrar, dns_manager, hosting, cloudflare, cpanel, wordpress |
| is_cloudflare | INTEGER | Boolean flag |

### website_accounts
Login/API credentials per website panel.

### servers
VPS/dedicated machines with full specs and billing metadata.

| Column | Type | Notes |
|--------|------|-------|
| ipv4 / ipv6 | TEXT | Stored as text (SQLite) |
| tags | TEXT | JSON array |
| monthly_cost | REAL | Billing amount |

### domains
Domain registrations with deep relations.

| Relation | FK | Purpose |
|----------|-----|---------|
| owner_person_id | people | Legal owner |
| purchased_for_person_id | people | Bought on behalf of |
| purchased_from_website_id | websites | Registrar used |
| managed_by_website_id | websites | DNS management panel |
| cloudflare_account_id | cloudflare_accounts | CF account |
| registrar_provider_account_id | provider_accounts | Provider account |

### dns_records
DNS entries linked to domains and optionally servers.

### domain_activities / server_activities
Audit logs with JSON metadata.

### domain_invoices / server_invoices
Billing records with status tracking (pending, paid, etc.).

### server_projects / project_people
Many-to-many join tables (composite primary keys).

### server_access
Per-person server access grants (SSH key, password, etc.).

### server_services / server_service_accounts
Services running on servers (Grafana, Portainer) and their credentials.

### server_systemd_units
Tracked systemd unit state per server.

### exchange_rates
Historical currency conversion rates.

### subscriptions
Personal recurring subscriptions (SaaS, media, tools). Migrations: `032_subscriptions.sql`, `034_person_finance_owner.sql`.

| Column | Purpose |
|--------|---------|
| `name`, `description` | Label / notes |
| `person_id` | Owner person (defaults to **Me**) |
| `amount`, `currency` | Recurring price |
| `billing_cycle` | `monthly` / `yearly` / `weekly` / `quarterly` / etc. |
| `status` | `active` / `paused` / `cancelled` / `trial` |
| `start_date`, `next_billing_date`, `end_date` | Schedule |
| `auto_renew` | Whether renewal is expected |
| `category` | Free-text group (`software`, `media`, …) |
| `website_id`, `website_account_id` | Optional links to Websites |
| `url` | Billing / manage URL |

### subscription_invoices
Payment / invoice lines for a subscription (same shape as domain/server invoices). Migrations: `033_subscription_invoices.sql`, `034_person_finance_owner.sql`. Linked from the subscription detail page **Invoices** section. Includes `person_id` (defaults to **Me**, or inherited from parent subscription when created via **+**).

Domain invoices and server invoices also have `person_id` (default **Me**).

### payouts
Money you send to people you manage (contractors, team, project work). Migration: `041_payouts.sql`.

| Column | Purpose |
|--------|---------|
| `name` | Label (e.g. “Monthly payout”) |
| `person_id` | Recipient (required) |
| `project_id` | Optional project context |
| `amount`, `currency` | Amount (default USD) |
| `frequency` | `weekly` / `biweekly` / `monthly` / `quarterly` / `yearly` / `one_time` |
| `payment_day` | Day of month (1–31) for monthly-style schedules |
| `status` | `active` / `paused` / `ended` |
| `start_date`, `next_payment_date`, `end_date` | Schedule |
| `description`, `notes` | Free text |

Crypto settlement: `wallet_transactions.payout_id` links one or more wallet txs to a payout. Detail page shows **Crypto transactions**.

### blobs / blob_references
Binary file storage with SHA256 dedup. Migrations: `019_files.sql` (as `files`), `020_blobs.sql` (rename).

| Table | Purpose |
|-------|---------|
| `blobs` | File metadata (`storage_path`, `original_filename`, `mime_type`, `size_bytes`, `sha256`) |
| `blob_references` | Polymorphic links (`reference_type`, `reference_id`, `role`) |

Files stored on disk under `data/blobs/`. See [blobs.md](./blobs.md).

### project_domains / project_dns_records
Many-to-many join tables linking projects to domains and DNS records. Migration: `007_project_relations.sql`.

### person_key_access
SSH key access grants between people and keys. Migration: `011_person_key_access.sql`.

### tags / tag_assignments
Polymorphic tagging across any entity type.

### background_jobs
Persistent background task tracking (deployments, provider sync, introspect). Not entity-generated — see `src/background_jobs/`.

| Column | Purpose |
|--------|---------|
| `id` | UUID primary key |
| `job_type` | e.g. `deployment`, `linode_sync`, `introspect` |
| `status` | `pending` \| `running` \| `completed` \| `failed` |
| `title` | Human label (`Deploy madmail`) |
| `message` | Current step or final message |
| `payload_json` | Request snapshot at job start |
| `summary_json` | Typed result on success (deployment: server id, ipv4, domain) |
| `log_temp_dir` / `log_archive_path` / `log_archive_blob` | Log capture (014) |
| `deleted_at` | Soft delete (015) |

See [background-jobs.md](./background-jobs.md).

## Indexes

See `migrations/001_schema.sql` for the full index list covering:
- Website type and account lookups
- Domain purchase/management/expiry queries
- Invoice status filtering
- Server status
- Tag assignment polymorphic lookups

## SQLite Adaptations

| PostgreSQL | SQLite |
|------------|--------|
| SERIAL | INTEGER PRIMARY KEY AUTOINCREMENT |
| BOOLEAN | INTEGER (0/1) |
| DECIMAL | REAL |
| INET | TEXT |
| JSONB | TEXT (JSON string) |
| TEXT[] | TEXT (JSON array string) |
| TIMESTAMP | TEXT (ISO-8601) |
| CHAR(3) | TEXT |

## Migrations

| File | Change |
|------|--------|
| `001_schema.sql` | Initial schema |
| `002_project_color.sql` | `projects.color` hex column |
| `003_ssh_sessions.sql` | `ssh_sessions` + `ssh_session_output` |
| `004_provider_favicon.sql` | Provider favicon columns |
| `005_provider_site_info.sql` | Provider site metadata |
| `006_entity_ids.sql` | `entity_id_types` registry |
| `007_project_relations.sql` | `project_domains`, `project_dns_records` |
| `008_cloudflare_wizard_previews.sql` | Cloudflare wizard staging |
| `009_linode.sql` | `linode_accounts`, server Linode fields |
| `010_server_status.sql` | Server status enum |
| `011_person_key_access.sql` | `person_key_access` table |
| `012_person_visual.sql` | Person avatar/color fields |
| `013_background_jobs.sql` | `background_jobs` table |
| `014_background_job_logs.sql` | Log archive columns |
| `015_background_jobs_deleted_at.sql` | Soft delete on jobs |
| `016_hetzner.sql` | `hetzner_accounts`, server Hetzner fields |
| `017_account_project.sql` | Default project on provider accounts |
| `018_hetzner_invoices.sql` | `hetzner_invoices` |
| `019_files.sql` | `files` + `file_references` (later renamed to blobs) |
| `020_blobs.sql` | Rename files → blobs |
| `021_hetzner_invoice_items.sql` | `hetzner_invoice_items` |
| `022_ovh.sql` | `ovh_accounts`, server OVH fields |
| `023_ovh_consumer_key_expiry.sql` | OVH consumer key expiry |
| `024_azure.sql` | `azure_accounts`, server Azure fields |
| `025_azure_oauth.sql` | Azure OAuth token columns |
| `026_person_default_key.sql` | Default SSH key on people |
| `027_website_favicon.sql` | Website favicon columns |
| `028_porkbun.sql` | `porkbun_accounts`, webhook events |
| `029_porkbun_billing.sql` | Porkbun billing stats columns |
| `030_arvan.sql` | `arvan_accounts`, server Arvan fields |
| `031_arvan_domains.sql` | Arvan domain linking |
| `032_subscriptions.sql` | Personal recurring `subscriptions` |
| `033_subscription_invoices.sql` | `subscription_invoices` linked to subscriptions |
| `034_person_finance_owner.sql` | Person ownership for subscriptions/invoices |
| `035_wallets.sql` | Crypto `wallets` + `wallet_transactions` |
| `036_people_wallet.sql` | Optional public wallet fields on `people` |
| `037_wallet_tx_usd.sql` | USD amount + rate on wallet transactions |
| `038_wallet_tx_category.sql` | User category on wallet transactions |
| `039_person_photo.sql` | Optional `people.photo_blob_id` → blobs |
| `040_wallet_tx_ignored.sql` | Flag noisy txs excluded from finance totals |
| `041_payouts.sql` | People `payouts` + `wallet_transactions.payout_id` |

**41** migration files total (`001`–`041`). Apply via SQLx in sort order.

### wallets / wallet_transactions
Finance asset management: import a **public address only** (no private keys), sync history into the DB, and annotate transactions.

| Table | Purpose |
|-------|---------|
| `wallets` | Label, network, **public** address, person, balance snapshot, last sync |
| `wallet_transactions` | History (synced or manual) with `notes`, optional `payout_id`, `amount_usd`, `category`, `ignored` |

Related on `people` (migration `036`): optional `wallet_network` / `wallet_address` for convenience (public only).

Sync endpoints:

- `POST /api/v1/wallets/{id}/sync` — public history (Bitcoin, major EVM via Blockscout, Solana, Tron)
- `POST /api/v1/people/{id}/ensure-wallet` — create/link wallet row from person public fields
- `POST /api/v1/exchange-rates/sync-crypto` — refresh crypto USD rates

### SSH session tables (003)

| Table | Purpose |
|-------|---------|
| `ssh_sessions` | Session metadata (id, label, host, port, username, status, terminal size) |
| `ssh_session_output` | Scrollback buffer (stdout/stderr blobs per session) |

Not managed by the entity generator — hand-written in `src/ssh/`.