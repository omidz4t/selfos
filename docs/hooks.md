# Frontend Hooks Reference

**Last updated:** 2026-06-27

React hooks and context providers in `frontend/src/hooks/`. Most data hooks use TanStack Query.

See also: [frontend.md](./frontend.md).

## Context providers

| Hook / file | Export | Purpose |
|-------------|--------|---------|
| `use-ssh-sessions.tsx` | `SshSessionsProvider`, `useSshSessions` | Terminal tabs, connect/disconnect/rename |
| `jobs-context.tsx` | `JobsProvider`, `useJobs` | Background job polling + toasts |
| `use-notifications.tsx` | `NotificationsProvider` | Toast/notification sheet |
| `use-command-palette.tsx` | `CommandPaletteProvider` | `Ctrl+K` palette state |
| `use-section-popup.tsx` | `SectionPopupProvider` | Alt+click section preview |
| `use-entity-record-popup.tsx` | `EntityRecordPopupProvider` | Alt+click record preview |
| `use-entity-edit-mode.tsx` | `EntityEditModeProvider` | Inline edit on detail pages |

Mounted in `app-shell.tsx`.

## Entity & sections

| Hook | Query key(s) | Purpose |
|------|--------------|---------|
| `use-entity-detail.ts` | `entity-detail`, `entity-record` | Detail page data + relations |
| `use-project-detail.ts` | project-specific | Project modal aggregation |
| `use-section-tag-assignments.ts` | tag assignments bulk | Section list tag cells |
| `use-tag-assignment-actions.ts` | — | Assign/untag mutations |
| `use-tag-assignment-entities.ts` | — | Resolve tagged entity labels |
| `use-blob-reference-lookups.ts` | — | Blob reference display |

## Dashboard

| Hook | Query key | Purpose |
|------|-----------|---------|
| `use-dashboard-stats.ts` | `dashboard-stats` | KPI counts per section |
| `use-dashboard-servers.ts` | — | Server coordinates for world map |

## Provider account sync

| Hook | Mutation target |
|------|-----------------|
| `use-cloudflare-account-sync.ts` | `POST /cloudflare-accounts/{id}/sync` |
| `use-porkbun-account-sync.ts` | `POST /porkbun-accounts/{id}/sync` |
| `use-linode-account-sync.ts` | `POST /linode-accounts/{id}/sync` |
| `use-hetzner-account-sync.ts` | `POST /hetzner-accounts/{id}/sync` |
| `use-ovh-account-sync.ts` | `POST /ovh-accounts/{id}/sync` |
| `use-azure-account-sync.ts` | `POST /azure-accounts/{id}/sync` |
| `use-arvan-account-sync.ts` | `POST /arvan-accounts/{id}/sync` |

Each polls wizard job until `completed` \| `failed`.

## Provider account stats

| Hook | Data source |
|------|-------------|
| `use-porkbun-account-stats.ts` | Account + domains |
| `use-linode-account-stats.ts` | Instances + invoices |
| `use-hetzner-account-stats.ts` | Servers + billing |
| `use-ovh-account-stats.ts` | Servers + server_invoices |
| `use-arvan-account-stats.ts` | Balance + usage from `/stats` |
| `use-hetzner-server-names.ts` | Hetzner server name lookup |
| `use-linode-instance-labels.ts` | Linode instance labels |

## DNS Manager

| Hook | Provider |
|------|----------|
| `use-cloudflare-dns.ts` | Cloudflare |
| `use-porkbun-dns.ts` | Porkbun |
| `use-arvan-dns.ts` | Arvan |

Each exposes: domains query, records query, create/update/delete mutations.

## Instance/server managers

| Hook | Manager |
|------|---------|
| `use-linode-manager.ts` | Linode Manager |
| `use-arvan-manager.ts` | Arvan Manager |
| `use-manager-search-fallback.ts` | Shared search fallback |

## Server operations

| Hook | Purpose |
|------|---------|
| `use-server-introspect.ts` | Introspect job lifecycle |
| `use-server-linode-provision-sync.ts` | Poll Linode provision |
| `use-server-hetzner-provision-sync.ts` | Poll Hetzner provision |
| `use-server-linode-delete-sync.ts` | Poll Linode delete |
| `use-server-people-access-sync.ts` | Sync people/key access |
| `use-open-ssh-session.ts` | Open SSH tab from server record |

## Deployment

| Hook | Purpose |
|------|---------|
| `use-deployment-job.ts` | Poll deployment job + logs |
| `use-relay-registration.ts` | Relay registration sync |
| `use-madmail-stats-sync.ts` | Madmail stats for deployed service |

## Finance

| Hook | Purpose |
|------|---------|
| `use-finance-calendar-data.ts` | Calendar invoice events |
| `use-finance-calendar-month.ts` | Month navigation |

## Metadata fetch

| Hook | Purpose |
|------|---------|
| `use-provider-fetch-info.ts` | Scrape provider favicon/title |
| `use-website-fetch-info.ts` | Scrape website favicon/title |

## List view preferences

| Hook | Storage | Purpose |
|------|---------|---------|
| `use-view-mode.ts` | localStorage | Cards ↔ table |
| `use-domain-group-by.ts` | localStorage | Domain list grouping |
| `use-server-group-by.ts` | localStorage | Server list grouping |
| `use-server-access-group-by.ts` | localStorage | Server access grouping |
| `use-tag-assignment-group-by.ts` | localStorage | Tag assignment grouping |
| `use-ssh-picker-view-mode.ts` | localStorage | SSH picker cards/table |

## UI utilities

| Hook | Purpose |
|------|---------|
| `use-mobile.ts` | Mobile breakpoint (`md`) |
| `use-route-change.ts` | Route change side effects |

## Invalidation patterns

| After action | Invalidate |
|--------------|------------|
| Create record (`AddModal`) | `section-list`, `dashboard-stats`, `entity-detail` |
| Tag assign/untag | `tag-assignments`, `entity-detail` |
| Provider sync | `section-list`, `entity-detail`, account stats |
| Introspect complete | `entity-detail`, `server-systemd-units`, `server-services` |
| Deployment complete | `deployment-job`, `servers`, `background-jobs` |