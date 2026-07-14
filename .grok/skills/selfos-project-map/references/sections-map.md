# SelfOS Section Registry

Canonical mapping: **section id** (URL slug) → **API path** → **Rust entity** → **DB table**.

| Group | Section ID | Title | API Path | Entity Module | Table |
|-------|------------|-------|----------|---------------|-------|
| Core | `providers` | Providers | `/api/v1/providers` | `entities/provider.rs` | `providers` |
| Core | `provider-accounts` | Provider Accounts | `/api/v1/provider-accounts` | `entities/provider_account.rs` | `provider_accounts` |
| Core | `cloudflare-accounts` | Cloudflare Accounts | `/api/v1/cloudflare-accounts` | `entities/cloudflare_account.rs` | `cloudflare_accounts` |
| Core | `linode-accounts` | Linode Accounts | `/api/v1/linode-accounts` | `entities/linode_account.rs` | `linode_accounts` |
| Core | `hetzner-accounts` | Hetzner Accounts | `/api/v1/hetzner-accounts` | `entities/hetzner_account.rs` | `hetzner_accounts` |
| Core | `ovh-accounts` | Ovh Accounts | `/api/v1/ovh-accounts` | `entities/ovh_account.rs` | `ovh_accounts` |
| Core | `blobs` | Blob Manager | `/api/v1/blobs` | `entities/blob.rs` | `blobs` |
| Core | `projects` | Projects | `/api/v1/projects` | `entities/project.rs` | `projects` |
| People | `people` | People | `/api/v1/people` | `entities/person.rs` | `people` |
| Websites | `websites` | Websites | `/api/v1/websites` | `entities/website.rs` | `websites` |
| Websites | `website-accounts` | Website Accounts | `/api/v1/website-accounts` | `entities/website_account.rs` | `website_accounts` |
| Domains | `domains` | Domains | `/api/v1/domains` | `entities/domain.rs` | `domains` |
| Domains | `dns-records` | Dns Records | `/api/v1/dns-records` | `entities/dns_record.rs` | `dns_records` |
| Domains | `domain-activities` | Domain Activities | `/api/v1/domain-activities` | `entities/domain_activity.rs` | `domain_activities` |
| Servers | `servers` | Servers | `/api/v1/servers` | `entities/server.rs` | `servers` |
| Servers | `person-keys` | Managed Keys | `/api/v1/person-keys` | `entities/person_key.rs` | `person_keys` |
| Servers | `person-key-access` | Key Access | `/api/v1/person-key-access` | `entities/person_key_access.rs` | `person_key_access` |
| Servers | `server-access` | Server Access | `/api/v1/server-access` | `entities/server_access.rs` | `server_access` |
| Servers | `server-services` | Server Services | `/api/v1/server-services` | `entities/server_service.rs` | `server_services` |
| Servers | `server-service-accounts` | Service Accounts | `/api/v1/server-service-accounts` | `entities/server_service_account.rs` | `server_service_accounts` |
| Servers | `server-systemd-units` | Systemd Units | `/api/v1/server-systemd-units` | `entities/server_systemd_unit.rs` | `server_systemd_units` |
| Servers | `server-activities` | Server Activities | `/api/v1/server-activities` | `entities/server_activity.rs` | `server_activities` |
| Finance | `domain-invoices` | Domain Invoices | `/api/v1/domain-invoices` | `entities/domain_invoice.rs` | `domain_invoices` |
| Finance | `server-invoices` | Server Invoices | `/api/v1/server-invoices` | `entities/server_invoice.rs` | `server_invoices` |
| Finance | `hetzner-invoices` | Hetzner Invoices | `/api/v1/hetzner-invoices` | `entities/hetzner_invoice.rs` | `hetzner_invoices` |
| Finance | `exchange-rates` | Exchange Rates | `/api/v1/exchange-rates` | `entities/exchange_rate.rs` | `exchange_rates` |
| Relations | `server-projects` | Server Projects | `/api/v1/server-projects` | `entities/server_project.rs` | `server_projects` |
| Relations | `project-people` | Project People | `/api/v1/project-people` | `entities/project_person.rs` | `project_people` |
| Relations | `project-domains` | Project Domains | `/api/v1/project-domains` | `entities/project_domain.rs` | `project_domains` |
| Relations | `project-dns-records` | Project Dns Records | `/api/v1/project-dns-records` | `entities/project_dns_record.rs` | `project_dns_records` |
| Relations | `hetzner-invoice-items` | Hetzner Invoice Items | `/api/v1/hetzner-invoice-items` | `entities/hetzner_invoice_item.rs` | `hetzner_invoice_items` |
| Relations | `blob-references` | Blob References | `/api/v1/blob-references` | `entities/blob_reference.rs` | `blob_references` |
| Meta | `tags` | Tags | `/api/v1/tags` | `entities/tag.rs` | `tags` |
| Meta | `tag-assignments` | Tag Assignments | `/api/v1/tag-assignments` | `entities/tag_assignment.rs` | `tag_assignments` |

## Frontend source of truth

- Section list: `frontend/src/sections.ts` (34 sections)
- Dashboard shortcuts (8 areas): `frontend/src/lib/dashboard-sections.ts`
- FK / tag maps: `frontend/src/relations.ts`
- Detail-page incoming relations: `frontend/src/lib/entity-relations.ts`

## Detail page support

| Section ID | Has detail page | Notes |
|------------|-----------------|-------|
| All except composite join sections | Yes | Route `/$sectionId/$recordId` |
| `domain-activities` | Custom layout | `domain-activity-detail-page.tsx` |
| `server-activities` | Custom layout | `server-activity-detail-page.tsx` |
| `servers` | + SSH + introspect | Header actions |
| `cloudflare-accounts` | Custom layout | `cloudflare-account-detail-page.tsx` |
| `linode-accounts` | Custom layout | `linode-account-detail-page.tsx` |
| `hetzner-accounts` | Custom layout | `hetzner-account-detail-page.tsx` |
| `ovh-accounts` | Custom layout | `ovh-account-detail-page.tsx` |
| `hetzner-invoices` | Custom layout | `hetzner-invoice-detail-page.tsx` |
| `blobs` | Custom layout | `blob-detail-page.tsx` |
| `server-projects`, `project-people`, `project-domains`, `project-dns-records`, `hetzner-invoice-items` | No | Composite join tables |

## Non-CRUD API (not in table above)

| Path | Module |
|------|--------|
| `/api/v1/ssh-sessions` | `src/ssh/api.rs` |
| `/ws/ssh`, `/ws/ssh/{id}` | `src/ssh/handler.rs` |
| `/api/v1/servers/{id}/introspect` | `src/server_introspect/api.rs` |
| `/api/v1/blobs/upload`, `/api/v1/blobs/{id}/download` | `src/blobs/api.rs` |
| `/api/v1/deployments` | `src/deployment/api.rs` |
| `/ws/job-logs/{job_id}` | `src/background_jobs/ws.rs` |
| `/api/v1/{provider}-accounts/wizard/*` | `src/{provider}_wizard/` |

## Backend source of truth

- SQL schema: `migrations/`
- Entity generator: `scripts/generate_entities.py` → `src/entities/*.rs`

## Dashboard area → sections

| Dashboard Area | Primary Section | All Section IDs |
|----------------|-----------------|-----------------|
| Providers | `providers` | `providers` |
| Projects | `projects` | `projects` |
| People | `people` | `people` |
| Domains | `domains` | `domains` |
| Websites | `websites` | `websites` |
| DNS | `dns-records` | `dns-records` |
| Server | `servers` | `servers` |
| Invoices | `domain-invoices` | `domain-invoices`, `server-invoices` |