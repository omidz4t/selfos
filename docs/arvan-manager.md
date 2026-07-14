# Arvan Manager

**Last updated:** 2026-06-27

Live Arvan Cloud server browser — parallel to Linode Manager but for Arvan accounts.

**Route:** `/servers/arvan-manager` → `/servers/arvan-manager/$accountId`  
**Entry:** Servers group card on `/groups/servers` (when Arvan accounts exist)

See also: [provider-wizards.md](./provider-wizards.md#arvan), [api.md](./api.md).

## Overview

```
/servers/arvan-manager/
  → auto-redirect to first Arvan account
/servers/arvan-manager/$accountId
  → live server list + detail panel (?server= selects server)
```

## API

**Backend:** `src/arvan_manager/`

| Method | Path | Description |
|--------|------|-------------|
| GET | `/arvan-manager/accounts` | List Arvan accounts from DB |
| GET | `/arvan-manager/accounts/{account_id}/servers` | Live servers from Arvan API |

Mounted in `src/app.rs` alongside other manager routes.

## Frontend files

| File | Role |
|------|------|
| `routes/servers/arvan-manager/` | Route layout, index redirect, account workspace |
| `components/arvan-manager-card.tsx` | Entry tile on servers group |
| `components/arvan-manager-sidebar.tsx` | Account + server list |
| `components/arvan-manager-workspace.tsx` | Server table + detail |
| `components/arvan-manager-server-detail.tsx` | Server specs and status |
| `components/arvan-manager-servers-skeleton.tsx` | Loading skeleton |
| `hooks/use-arvan-manager.ts` | Accounts + live servers |
| `lib/arvan-manager-api.ts` | API client |
| `lib/arvan-manager-path.ts` | Route helpers (`ARVAN_MANAGER_BASE`) |
| `lib/arvan-manager-server-id.ts` | Server id normalization/matching |

## Server detail panel

- Live status from Arvan API
- Specs: cores, RAM, region
- Link to synced SelfOS `servers` record when `arvan_server_id` matches
- Sidebar uses `layoutId` animation for active server highlight

## Query keys

| Key | Data |
|-----|------|
| `['arvan-manager-accounts']` | Account list |
| `['arvan-manager-servers', accountId]` | Live servers |

## Prerequisites

1. Import Arvan account via wizard ([provider-wizards.md](./provider-wizards.md#arvan))
2. Valid `api_key` on account

## Verify

```bash
make dev
# Import Arvan account → open Arvan Manager → confirm live server list
```