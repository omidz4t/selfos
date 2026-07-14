---
name: selfos-dashboard
description: >
  Build SelfOS dashboard home page: KPI tiles, shortcut cards, world map, command
  palette, and group drill-down. Use when editing /, dashboard widgets, or Ctrl+K palette.
  Triggers: /selfos-dashboard, dashboard, command palette, world map, KPI, shortcut cards.
---

# SelfOS Dashboard

Full docs: `docs/dashboard.md`.

## Layout (`routes/index.tsx`)

| Widget | Component | Data |
|--------|-----------|------|
| KPI tiles | `section-cards.tsx` | `use-dashboard-stats.ts` |
| Shortcut cards | `dashboard-section-cards.tsx` | `lib/dashboard-sections.ts` |
| World map | `dashboard-world-map.tsx` | `use-dashboard-servers.ts` |
| Area chart | `chart-area-interactive.tsx` | Demo/static |
| Groups panel | `dashboard-groups-panel.tsx` | Section groups |

## Dashboard areas

`lib/dashboard-sections.ts` — 8 shortcut tiles:

| Area | Primary section |
|------|-----------------|
| `providers` | `providers` |
| `projects` | `projects` |
| `people` | `people` |
| `domains` | `domains` |
| `websites` | `websites` |
| `dns` | `dns-records` |
| `server` | `servers` |
| `invoices` | `domain-invoices` (+ server-invoices) |

Click navigates to primary section. Right-click: navigate or popup modal.

## Card sizing (required)

```css
w-[225px] h-[180px] flex-none
```

Do not stretch on wide screens.

## KPI stats

`use-dashboard-stats.ts` — query key `['dashboard-stats']`

Parallel `GET /api/v1/{section}` count fetches. Invalidated on record create/delete (`add-modal.tsx`).

## World map

`dashboard-world-map.tsx` + `use-dashboard-servers.ts`:

- Leaflet map with server `latitude` / `longitude`
- Marker popup links to server detail
- Skips servers missing coordinates

## Group drill-down

Route: `/groups/$groupId` → `routes/groups/$groupId.tsx`

Shows all sections in a sidebar group as cards.

## Command palette

`Ctrl+K` / `Cmd+K` → `command-palette.tsx`

| Group | Actions |
|-------|---------|
| Navigation | Jump to any section |
| Records | Search across sections |
| SSH | Connect, open terminal |
| Theme | Light / dark / system |
| Create | Open `?add=1` for any section |

## Add dashboard shortcut for new area

1. Update `lib/dashboard-sections.ts`
2. Ensure section exists in `sections.ts`
3. Optionally add KPI in `use-dashboard-stats.ts`

## Verify

```bash
cd frontend && bun run build
# Manual: / loads, counts populate, Ctrl+K works, card sizes correct
```