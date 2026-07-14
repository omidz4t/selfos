# Dashboard

Home page at `/` with KPI tiles, shortcut cards, world map, and charts.

**Last updated:** 2026-06-27

## Layout

`frontend/src/routes/index.tsx` composes:

| Widget | Component | Data source |
|--------|-----------|-------------|
| KPI count tiles | `section-cards.tsx` | `use-dashboard-stats.ts` |
| Shortcut cards (8 areas) | `dashboard-section-cards.tsx` | `lib/dashboard-sections.ts` |
| World map | `dashboard-world-map.tsx` | `use-dashboard-servers.ts` |
| Area chart | `chart-area-interactive.tsx` | Server status over time |
| Attention panel | `dashboard-attention-panel.tsx` | Domains/issues needing attention |
| Groups panel | `dashboard-groups-panel.tsx` | Section groups |

## Dashboard areas

`frontend/src/lib/dashboard-sections.ts` — 8 shortcut tiles:

| Area ID | Label | Primary section | All sections |
|---------|-------|-----------------|--------------|
| `providers` | Providers | `providers` | providers |
| `projects` | Projects | `projects` | projects |
| `people` | People | `people` | people |
| `domains` | Domains | `domains` | domains |
| `websites` | Websites | `websites` | websites |
| `dns` | DNS | `dns-records` | dns-records |
| `server` | Server | `servers` | servers |
| `invoices` | Invoices | `domain-invoices` | domain-invoices, server-invoices |

Clicking a shortcut navigates to the primary section. Right-click opens context menu (navigate, open popup).

### Card sizing

Fixed dimensions — do not stretch on wide screens:

```css
w-[225px] h-[180px] flex-none
```

## KPI stats

`hooks/use-dashboard-stats.ts` — query key `['dashboard-stats']`

Fetches record counts per section via parallel `GET /api/v1/{section}` calls. Displayed in `section-cards.tsx` tiles.

Invalidated on record create/delete (`add-modal.tsx`).

## World map

`dashboard-world-map.tsx` + `use-dashboard-servers.ts`:

- Plots servers with `latitude` / `longitude` on Leaflet map
- Marker popup links to server detail page
- Filters servers missing coordinates

## Group drill-down

Route: `/groups/$groupId`

`routes/groups/$groupId.tsx` — shows all sections in a sidebar group as cards.

## Command palette

`Ctrl+K` (or `Cmd+K`) opens global command palette (`command-palette.tsx`).

Groups:

| Group | Actions |
|-------|---------|
| Navigation | Jump to any section |
| Records | Search records across sections |
| SSH | Connect to servers, open terminal |
| Theme | Light / dark / system |
| Create | Open `?add=1` for any section |

Server search uses live `GET /api/v1/servers` data. SSH commands use `use-open-ssh-session.ts`.

## Context menus

| Component | Trigger |
|-----------|---------|
| `dashboard-tile-context-menu.tsx` | Right-click KPI tiles |
| `section-nav-context-menu.tsx` | Right-click sidebar items |
| `dashboard-section-cards` | Uses tile context menu |

## Adding a dashboard shortcut

1. Add entry to `dashboard-sections.ts` (`id`, `label`, `primarySectionId`, `sectionIds`, `icon`)
2. Import icon from `@tabler/icons-react`
3. Card appears automatically in `dashboard-section-cards.tsx`
4. Optionally add to command palette groups in `command-palette.tsx`