# DNS Manager

**Last updated:** 2026-06-27

Live DNS record management for domains linked to Cloudflare, Porkbun, or Arvan accounts. Changes go directly to the provider API — not just the SelfOS database.

**Route:** `/domains/dns-manager` → `/domains/dns-manager/$domainId`  
**Entry:** Domains group card on `/groups/domains`

See also: [provider-wizards.md](./provider-wizards.md), [api.md](./api.md#live-dns-managers), [frontend.md](./frontend.md).

## Overview

```
/domains/dns-manager/
  → auto-redirect to first eligible domain
/domains/dns-manager/$domainId
  → unified workspace (provider-specific API under the hood)
```

Eligible domains are those imported via a provider wizard and linked in SelfOS (`domains.cloudflare_account_id`, `domains.porkbun_account_id`, or Arvan-managed domains).

## Supported providers

| Provider | Backend module | API prefix | Brand color |
|----------|----------------|------------|-------------|
| Cloudflare | `src/cloudflare_dns/` | `/cloudflare-dns/` | `#f38020` |
| Porkbun | `src/porkbun_dns/` | `/porkbun-dns/` | `#E91E8C` |
| Arvan | `src/arvan_dns/` | `/arvan-dns/` | `#00A3A3` |

## Unified domain model

`frontend/src/lib/dns-manager-domain.ts` merges provider-specific domain lists into `UnifiedDnsManagerDomain`:

| Field | Purpose |
|-------|---------|
| `id` | SelfOS `domains.id` |
| `name` | Domain FQDN |
| `provider` | `cloudflare` \| `porkbun` \| `arvan` |
| `accountSectionId` | Provider account section slug |
| `accountId` | Provider account id |

`mergeDnsManagerDomains()` sorts alphabetically across all three providers.

## API operations

Per domain, the workspace calls the matching provider DNS API:

| Method | Path pattern | Action |
|--------|--------------|--------|
| GET | `/{provider}-dns/domains` | List managed domains |
| GET | `/{provider}-dns/domains/{domain_id}/records` | List live records |
| POST | `/{provider}-dns/domains/{domain_id}/records` | Create record |
| PATCH | `/{provider}-dns/domains/{domain_id}/records/{record_id}` | Update record |
| DELETE | `/{provider}-dns/domains/{domain_id}/records/{record_id}` | Delete record |

## Frontend files

| File | Role |
|------|------|
| `routes/domains/dns-manager/` | Route layout, index redirect, domain workspace |
| `components/dns-manager-card.tsx` | Entry tile on domains group |
| `components/dns-manager-sidebar.tsx` | Domain list, search, back navigation |
| `components/dns-manager-workspace.tsx` | Main record table + CRUD |
| `components/dns-manager-record-dialog.tsx` | Create/edit record form |
| `components/dns-manager-records-skeleton.tsx` | Loading skeleton (manager-specific) |
| `components/manager-search-fallback.tsx` | Search with entity fallback |
| `hooks/use-cloudflare-dns.ts` | Cloudflare domains + records + mutations |
| `hooks/use-porkbun-dns.ts` | Porkbun domains + records + mutations |
| `hooks/use-arvan-dns.ts` | Arvan domains + records + mutations |
| `lib/dns-manager-path.ts` | Route helpers |
| `lib/*-dns-api.ts` | Provider API clients |
| `lib/*-dns-cache.ts` | Client-side DNS cache helpers |

## Sidebar behavior

On DNS Manager paths, `app-sidebar.tsx` swaps to `DnsManagerSidebar` (animated via `sidebar-panel-transition.tsx`):

- Back link to `/groups/domains`
- Search across domains
- Provider badge per domain
- Click domain → navigate to `/domains/dns-manager/$domainId`

## Workspace UI

- Header: domain name, provider badge, refresh button
- Search filter on record table
- **+** opens `DnsManagerRecordDialog` for create
- Row actions: edit, delete (with confirm)
- Server links: A/AAAA values link to matching servers (Alt+click → popup)
- Empty state: centered CTA back to domains group

## Record dialog

`dns-manager-record-dialog.tsx` handles:

- Record type selection (A, AAAA, CNAME, MX, TXT, etc. — provider-dependent)
- Host/name, value, TTL, priority (MX)
- Create vs edit mode
- Provider-specific validation via API error messages

## Query keys

| Key | Data |
|-----|------|
| `['dns-manager-domains']` | Merged domain list |
| Provider-specific keys in `use-*-dns.ts` | Per-provider domains and records |

## Prerequisites

1. Import a provider account via wizard ([provider-wizards.md](./provider-wizards.md))
2. Sync domains so `domains` rows exist with correct `*_account_id` FK
3. Open DNS Manager from domains group or navigate directly

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Empty domain list | Run account sync; confirm domains linked to provider account |
| API 401/403 | Re-check provider API credentials on account detail page |
| Record create fails | Check provider-specific record type limits (e.g. Cloudflare proxy flag) |
| Stale records after sync | Click refresh in workspace header |

## Verify

```bash
make dev
# Import Cloudflare/Porkbun/Arvan account → sync → open DNS Manager → CRUD a TXT record
```