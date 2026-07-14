# Settings

**Last updated:** 2026-07-13

Application settings page: theme, backend connection status, database backup/restore, identity tools, and sidebar module visibility.

**Routes:** `/settings/` · `/settings/modules`  
**Entry:** Sidebar settings link or command palette

See also: [api.md](./api.md#database-admin), [development.md](./development.md).

## Sections

`frontend/src/components/settings-page.tsx` composes:

| Section | Component | Purpose |
|---------|-----------|---------|
| Appearance | inline in `settings-page.tsx` | Light / dark / system theme |
| Backend connection | inline | URL, health, last request, WebSocket count |
| Database | `settings-database-section.tsx` | Export, import, wipe all data, file info |
| Identity | inline | Link to people/me, SSH key tools |
| Sidebar modules | `settings-sidebar-modules-page.tsx` (`/settings/modules`) | Toggle which nav modules appear |

Database export/import operates on the **local** SQLite file only. Do not commit export files or paste table dumps into docs.

## Appearance

Uses `next-themes` via `useTheme()`:

| Choice | Behavior |
|--------|----------|
| Light | Bright surfaces, dark text |
| Dark | Dim surfaces for low-light |
| System | Follows OS `prefers-color-scheme` |

Persisted in browser; respects `prefers-reduced-motion` elsewhere in the app.

## Backend connection

Displays:

| Field | Source |
|-------|--------|
| Backend URL | `lib/backend-url.ts` → `resolveBackendUrl()` |
| Connection mode | `resolveConnectionMode()` — dev proxy vs direct |
| Health status | `GET /health` polled every 15s |
| Last successful request | `lib/backend-status.ts` |
| Active WebSocket count | From health response `websocket_connections` |

`backend-connection-dialog.tsx` (elsewhere in app shell) allows changing the backend URL at runtime for multi-environment testing.

## Database admin

**Backend:** `src/database_admin/`

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/database/info` | File size, table counts, migration version |
| GET | `/api/v1/database/export` | Download SQLite backup (`.db` file) |
| POST | `/api/v1/database/import` | Upload and replace database |
| POST | `/api/v1/database/wipe` | Delete all rows (schema kept; no cloud deletes) |

**Frontend:** `settings-database-section.tsx` + `lib/database-admin-api.ts`

### Export flow

1. Click Export → downloads `selfos-export-{timestamp}.db`
2. Safe to use as backup before schema migrations

### Import flow

1. Upload `.db` file via multipart form
2. Backend replaces active database file and reconnects pool
3. **Warning:** overwrites all data — export first

### Wipe (delete all data) flow

1. Settings → Database → **Delete all database data…**
2. Type `DELETE ALL DATA` to confirm
3. Backend writes a pre-wipe backup (`*.db.pre-wipe-{timestamp}`) next to the live file
4. All application tables are cleared; `_sqlx_migrations` and schema remain
5. Default “Me” identity is re-bootstrapped
6. **Does not** call cloud provider APIs — servers, domains, DNS, and accounts at the provider stay intact

## Identity / SSH keys

Links and actions for the current person (`GET /api/v1/me`):

| Action | Endpoint |
|--------|----------|
| Sync local keys | `POST /api/v1/me/sync-local-keys` |
| Generate SSH key | `POST /api/v1/me/generate-ssh-key` |

Managed via `lib/me-api.ts`. Keys appear in `person-keys` section.

## Frontend files

| File | Role |
|------|------|
| `routes/settings/index.tsx` | Route |
| `components/settings-page.tsx` | Main settings layout |
| `components/settings-database-section.tsx` | DB export/import UI |
| `components/backend-connection-dialog.tsx` | Runtime backend URL change |
| `lib/database-admin-api.ts` | Database API client |
| `lib/backend-url.ts` | URL resolution |
| `lib/backend-status.ts` | Connection health tracking |

## Verify

```bash
make dev
# Open /settings → export DB → import same file → confirm data intact
```