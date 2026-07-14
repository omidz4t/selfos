# Linode Manager

**Last updated:** 2026-06-27

Live Linode instance browser with stats, transfer usage, boot/delete, and DNS/domain cleanup previews.

**Route:** `/servers/linode-manager` → `/servers/linode-manager/$accountId`  
**Entry:** Servers group card on `/groups/servers`

See also: [provider-wizards.md](./provider-wizards.md#linode-manager), [api.md](./api.md#linode-manager), [server-lifecycle.md](./server-lifecycle.md).

## Overview

Unlike account sync (which updates the SelfOS database), Linode Manager talks to the **live Linode API** for real-time instance state, utilization charts, and remote operations.

```
/servers/linode-manager/
  → auto-redirect to first Linode account
/servers/linode-manager/$accountId
  → instance list + detail panel (?instance= selects instance)
```

## API

**Backend:** `src/linode_manager/`

| Method | Path | Description |
|--------|------|-------------|
| GET | `/linode-manager/accounts` | List Linode accounts from DB |
| GET | `/linode-manager/accounts/{account_id}/instances` | Live instances from Linode API |
| GET | `.../instances/{instance_id}/stats` | CPU/network utilization |
| GET | `.../instances/{instance_id}/transfer` | Monthly transfer usage |
| POST | `.../instances/{instance_id}/boot` | Boot instance |
| POST | `.../instances/{instance_id}/delete` | Delete instance remotely |
| GET | `.../instances/{instance_id}/delete-dns-preview` | Preview DNS records to remove |
| POST | `.../instances/{instance_id}/delete-dns-records` | Delete linked DNS records |
| GET | `.../instances/{instance_id}/delete-domain-preview` | Preview domains to remove |
| POST | `.../instances/{instance_id}/delete-domains` | Delete linked domains |

## Frontend files

| File | Role |
|------|------|
| `routes/servers/linode-manager/` | Route layout, index redirect, account workspace |
| `components/linode-manager-card.tsx` | Entry tile on servers group |
| `components/linode-manager-sidebar.tsx` | Account + instance list |
| `components/linode-manager-workspace.tsx` | Instance table + detail |
| `components/linode-manager-instance-detail.tsx` | Stats charts, transfer, actions |
| `components/linode-manager-utilization-charts.tsx` | CPU/network charts |
| `components/linode-manager-instance-delete-dialog.tsx` | Delete with DNS/domain options |
| `components/linode-manager-instances-skeleton.tsx` | Loading skeleton |
| `hooks/use-linode-manager.ts` | Accounts, instances, stats, mutations |
| `hooks/use-manager-search-fallback.ts` | Search fallback |
| `lib/linode-manager-api.ts` | API client |
| `lib/linode-manager-path.ts` | Route helpers |
| `lib/linode-manager-instance-id.ts` | Instance id normalization |

## Instance detail panel

When `?instance=` is set (or an instance row is clicked):

- **Status** — running, offline, provisioning (from live API)
- **Specs** — type, region, image, IPv4/IPv6
- **Utilization charts** — CPU and network over time
- **Transfer** — monthly bandwidth used/remaining
- **Actions** — Boot, Delete (with cascade preview)
- **SelfOS link** — jump to synced `servers` record if `linode_instance_id` matches

## Delete flow

`linode-manager-instance-delete-dialog.tsx`:

1. `GET delete-dns-preview` — shows DNS records pointing at instance IP
2. `GET delete-domain-preview` — shows domains that would be affected
3. User selects what to delete
4. `POST delete` on Linode + optional DNS/domain cleanup endpoints

Related wizard endpoints for server-scoped delete: `POST /servers/{id}/linode-delete`, `linode-delete-sync`.

## Sidebar behavior

On Linode Manager paths, `app-sidebar.tsx` swaps to `LinodeManagerSidebar`:

- Back link to `/groups/servers`
- Account selector
- Instance list with status indicators
- Search with `use-manager-search-fallback.ts`

## Query keys

| Key | Data |
|-----|------|
| `['linode-manager-accounts']` | Account list |
| `['linode-manager-instances', accountId]` | Live instances |
| `['linode-manager-stats', accountId, instanceId]` | Utilization |
| `['linode-manager-transfer', accountId, instanceId]` | Transfer usage |

## Prerequisites

1. Import Linode account via wizard
2. Account must have valid `api_token`
3. Instances appear from live API (may differ from synced DB until sync runs)

## Verify

```bash
make dev
# Open Linode Manager → select account → view instance stats → boot/shutdown test instance
```