# Sections Reference

**Last updated:** 2026-07-13

Complete registry of all **42** admin sections from `frontend/src/sections.ts`. Each section maps to a generated CRUD API path unless noted.

See also: [schema.md](./schema.md), [relations.md](./relations.md), [tagging.md](./tagging.md).

## Core (10)

| ID | Title | API path | Taggable | Notes |
|----|-------|----------|----------|-------|
| `providers` | Providers | `/api/v1/providers` | yes | Cloud/hosting registry |
| `provider-accounts` | Provider Accounts | `/api/v1/provider-accounts` | yes | Generic provider logins |
| `cloudflare-accounts` | Cloudflare Accounts | `/api/v1/cloudflare-accounts` | yes | Wizard + DNS Manager |
| `linode-accounts` | Linode Accounts | `/api/v1/linode-accounts` | yes | Wizard + Linode Manager |
| `hetzner-accounts` | Hetzner Accounts | `/api/v1/hetzner-accounts` | yes | Wizard + invoice import |
| `ovh-accounts` | Ovh Accounts | `/api/v1/ovh-accounts` | yes | Three-key API |
| `azure-accounts` | Azure Accounts | `/api/v1/azure-accounts` | yes | OAuth + service principal |
| `arvan-accounts` | Arvan Accounts | `/api/v1/arvan-accounts` | yes | Wizard + Arvan Manager |
| `blobs` | Blob Manager | `/api/v1/blobs` | yes | Binary file metadata |
| `projects` | Projects | `/api/v1/projects` | yes | Grouping entity |

## People (1)

| ID | Title | API path | Taggable |
|----|-------|----------|----------|
| `people` | People | `/api/v1/people` | yes |

## Websites (2)

| ID | Title | API path | Taggable |
|----|-------|----------|----------|
| `websites` | Websites | `/api/v1/websites` | yes |
| `website-accounts` | Website Accounts | `/api/v1/website-accounts` | yes |

## Domains (4)

| ID | Title | API path | Taggable | Notes |
|----|-------|----------|----------|-------|
| `domains` | Domains | `/api/v1/domains` | yes | Deep relation graph |
| `dns-records` | Dns Records | `/api/v1/dns-records` | yes | Linked to domains/servers |
| `domain-activities` | Domain Activities | `/api/v1/domain-activities` | yes | Audit log |
| `porkbun-accounts` | Porkbun Accounts | `/api/v1/porkbun-accounts` | yes | Registrar/DNS provider |

## Servers (8)

| ID | Title | API path | Taggable | Notes |
|----|-------|----------|----------|-------|
| `servers` | Servers | `/api/v1/servers` | yes | Introspect, SSH, provision |
| `person-keys` | Managed Keys | `/api/v1/person-keys` | yes | SSH/GPG keys |
| `person-key-access` | Key Access | `/api/v1/person-key-access` | yes | Key sharing |
| `server-access` | Server Access | `/api/v1/server-access` | yes | Per-person grants |
| `server-services` | Server Services | `/api/v1/server-services` | yes | Running services |
| `server-service-accounts` | Service Accounts | `/api/v1/server-service-accounts` | yes | Service credentials |
| `server-systemd-units` | Systemd Units | `/api/v1/server-systemd-units` | yes | From introspect |
| `server-activities` | Server Activities | `/api/v1/server-activities` | yes | Audit log |

## Finance (9)

| ID | Title | API path | Taggable | Notes |
|----|-------|----------|----------|-------|
| `domain-invoices` | Domain Invoices | `/api/v1/domain-invoices` | yes | Finance calendar |
| `server-invoices` | Server Invoices | `/api/v1/server-invoices` | yes | Finance calendar |
| `hetzner-invoices` | Hetzner Invoices | `/api/v1/hetzner-invoices` | yes | PDF import |
| `subscriptions` | Subscriptions | `/api/v1/subscriptions` | yes | Recurring SaaS/media bills |
| `subscription-invoices` | Subscription Invoices | `/api/v1/subscription-invoices` | yes | Per-subscription payments |
| `payouts` | Payouts | `/api/v1/payouts` | yes | Scheduled person payments |
| `wallets` | Wallets | `/api/v1/wallets` | yes | **Public** crypto addresses only |
| `wallet-transactions` | Wallet Transactions | `/api/v1/wallet-transactions` | yes | Tx history + notes; optional payout link |
| `exchange-rates` | Exchange Rates | `/api/v1/exchange-rates` | yes | Currency conversion |

## Relations (6)

| ID | Title | API path | Taggable | Detail page |
|----|-------|----------|----------|-------------|
| `server-projects` | Server Projects | `/api/v1/server-projects` | no | no (composite key) |
| `project-people` | Project People | `/api/v1/project-people` | no | no (composite key) |
| `project-domains` | Project Domains | `/api/v1/project-domains` | no | no (composite key) |
| `project-dns-records` | Project Dns Records | `/api/v1/project-dns-records` | no | no (composite key) |
| `hetzner-invoice-items` | Hetzner Invoice Items | `/api/v1/hetzner-invoice-items` | no | no |
| `blob-references` | Blob References | `/api/v1/blob-references` | yes | no |

Composite-key API paths: `/{key1}/{key2}` instead of `/{id}`.

## Meta (2)

| ID | Title | API path | Taggable |
|----|-------|----------|----------|
| `tags` | Tags | `/api/v1/tags` | no |
| `tag-assignments` | Tag Assignments | `/api/v1/tag-assignments` | no |

**Taggable count:** 35 of 42 sections. Non-taggable: four composite joins, `hetzner-invoice-items`, `tags`, `tag-assignments`.

## Sidebar groups

From `frontend/src/lib/section-groups.ts` and `sections.ts` `group` field:

| Group | Section count | Sections |
|-------|---------------|----------|
| Core | 10 | providers, provider-accounts, seven cloud accounts, blobs, projects |
| People | 1 | people |
| Websites | 2 | websites, website-accounts |
| Domains | 4 | domains, dns-records, domain-activities, porkbun-accounts |
| Servers | 8 | servers, keys, access, services, systemd, activities |
| Finance | 9 | invoices, subscriptions, payouts, wallets, exchange-rates |
| Relations | 6 | join tables, hetzner items, blob-references |
| Meta | 2 | tags, tag-assignments |

## Entity id prefixes

From `entity_id_types` table (migration `006_entity_ids.sql`):

| Table | Prefix | Example (placeholder) |
|-------|--------|------------------------|
| `servers` | `srv` | `srv_abc123` |
| `domains` | `dom` | `dom_xyz789` |
| `cloudflare_accounts` | `cfc` | — |
| `linode_accounts` | `lac` | — |
| `hetzner_accounts` | `hac` | — |
| `ovh_accounts` | `oac` | — |
| `azure_accounts` | `azc` | — |
| `arvan_accounts` | `arc` | — |
| `porkbun_accounts` | `pba` | — |
| `blobs` | `blb` | — |

Full list in `migrations/006_entity_ids.sql` and `scripts/generate_entities.py`. Examples above are synthetic.

## Custom detail pages

Sections with bespoke detail layouts (see [entity-detail.md](./entity-detail.md)):

- All 7 provider account sections
- `domains`, `domain-activities`, `server-activities`
- `hetzner-invoices`, `exchange-rates`, `blobs`
- Finance entities with rich detail (`subscriptions`, `payouts`, `wallets` as implemented)

## Section-specific list views

`section-changelist.tsx` dispatches custom views:

| Section | Custom component |
|---------|------------------|
| `domains` | `domain-section-view.tsx` |
| `servers` | `server-section-view.tsx` |
| `server-access` | `server-access-section-view.tsx` |
| `server-systemd-units` | `server-systemd-units-section-view.tsx` |
| `exchange-rates` | `exchange-rates-section-view.tsx` |
| Provider accounts | `*-account-section-cards.tsx` |
| `tags` | `tag-section-cards.tsx` |
| `blobs` | `blob-section-cards.tsx` |

## Adding a section

1. Migration + `generate_entities.py` entry
2. `make generate`
3. Add to `sections.ts` with correct `group` and optional `taggableType`
4. Update `relations.ts` FK fields
5. Update `entity-relations.ts` incoming relations
6. `make verify`

See [generator.md](./generator.md), [adding-a-provider.md](./adding-a-provider.md).
