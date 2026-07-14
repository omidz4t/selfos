# Global Search & Command Palette

**Last updated:** 2026-07-13

Fast navigation across sections, records, servers, and actions via `Ctrl+K` command palette and backend full-text search.

See also: [dashboard.md](./dashboard.md), [api.md](./api.md#global-search).

## Command palette

**Shortcut:** `Ctrl+K` (or `Cmd+K` on macOS)  
**Component:** `frontend/src/components/command-palette.tsx`  
**Provider:** `hooks/use-command-palette.tsx`

### Static groups (no query)

When the search input is empty, the palette shows:

| Group | Items |
|-------|-------|
| Navigation | Dashboard, section groups, SSH terminal, Deploy hub |
| Sections | All **42** sections grouped by sidebar group |
| Actions | Theme toggle, create shortcuts |
| Recent | Recently visited records (if tracked) |

### Search mode (with query)

When typing, the palette calls `GET /api/v1/search?q=` and merges results with local section name matching.

## Backend search API

**Module:** `src/global_search/`  
**Endpoint:** `GET /api/v1/search?q={query}`

Searches across:

| Entity kind | Matched fields |
|-------------|----------------|
| Servers | name, hostname, ipv4, notes |
| Domains | name, registrar notes |
| Websites | name, url |
| Projects | name, description |
| People | full_name, email, company |

Response: `GlobalSearchResponse` with grouped hits per kind, each with `id`, `label`, `sectionId`, optional metadata.

**Client:** `frontend/src/lib/global-search-api.ts`

```typescript
fetchGlobalSearch(query) → GlobalSearchResponse
globalSearchHasResults(response) → boolean
serverHasMapCoordinates(server) → boolean  // for "show on map" action
```

## Palette result actions

| Result type | Enter | Alt+Enter |
|-------------|-------|-----------|
| Section | Navigate to `/$sectionId` | Section popup modal |
| Record | Navigate to `/$sectionId/$recordId` | Record popup modal |
| Server | Navigate to server detail | Open SSH session |
| Server (with coords) | — | "Show on map" → `/?mapServer={id}` |

## Server-specific actions

For server hits, additional palette items:

- **Open SSH** — `use-open-ssh-session.ts` with stored credentials
- **Copy SSH command** — `formatSshCommand()` from `ssh-ws.ts`
- **Show on map** — dashboard with `?mapServer=` scroll anchor

## Dashboard map integration

`/?mapServer={serverId}` scrolls to `dashboard-world-map.tsx` and highlights the matching marker with a focus ring (~1.8s).

## Section name matching

Even without backend hits, the palette filters `sections.ts` by title and id substring match — so typing "hetzner" shows the hetzner-accounts section instantly.

## Backend connection

Search requires a running backend. If offline, palette falls back to local section matching only. Connection status from `lib/backend-status.ts`.

## Frontend files

| File | Role |
|------|------|
| `components/command-palette.tsx` | Dialog UI, result rendering |
| `hooks/use-command-palette.tsx` | Open/close state, keyboard shortcut |
| `lib/global-search-api.ts` | Search API client |
| `lib/section-route.ts` | Section path builders |
| `lib/entity-record-route.ts` | Record path builders |

## Extending search

To add a new searchable entity:

1. Add search SQL in `src/global_search/service.rs`
2. Add response mapping in service layer
3. Add palette icon/group in `command-palette.tsx`
4. Document hit fields in this file

## Verify

```bash
make dev
# Ctrl+K → type server name → Enter navigates to detail
# Ctrl+K → type domain → Alt+Enter opens popup
```