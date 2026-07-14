# Components Reference

**Last updated:** 2026-06-27

Catalog of major React components in `frontend/src/components/`. shadcn/ui primitives live in `components/ui/` — add via `bunx shadcn@latest add <component>`.

See also: [frontend.md](./frontend.md), [hooks.md](./hooks.md).

## App shell & navigation

| Component | Purpose |
|-----------|---------|
| `app-shell.tsx` | Root layout — providers, palette, popups, sidebar |
| `app-sidebar.tsx` | Main nav; contextual manager sidebars |
| `site-header.tsx` | Top bar, breadcrumbs |
| `site-breadcrumb.tsx` | Breadcrumb trail builder |
| `nav-main.tsx` | Dashboard + primary links |
| `nav-groups.tsx` | Section group links |
| `command-palette.tsx` | `Ctrl+K` global search |
| `page-transition.tsx` | Route enter animation |
| `sidebar-panel-transition.tsx` | Sidebar swap animation |
| `backend-connection-dialog.tsx` | Change backend URL |

## Dashboard

| Component | Purpose |
|-----------|---------|
| `dashboard-section-cards.tsx` | 8 area shortcut tiles (225×180) |
| `section-cards.tsx` | KPI count tiles |
| `dashboard-world-map.tsx` | Leaflet server map |
| `chart-area-interactive.tsx` | Server status area chart |
| `dashboard-attention-panel.tsx` | Domains needing attention |
| `dashboard-groups-panel.tsx` | Section group links |
| `dashboard-tile-context-menu.tsx` | Tile right-click actions |
| `group-section-cards.tsx` | Group hub tiles |

## Section list

| Component | Purpose |
|-----------|---------|
| `section-changelist.tsx` | Main list dispatcher |
| `section-record-cards.tsx` | Default card grid |
| `data-table.tsx` | Table view |
| `view-mode-toggle.tsx` | Cards ↔ table |
| `add-modal.tsx` | OpenAPI create form |
| `add-sheet.tsx` | Sheet variant of create |
| `blob-add-modal.tsx` | Blob upload create |
| `quick-create-modal.tsx` | Multi-entity quick create |
| `record-context-menu.tsx` | Row/card context menu |
| `record-detail-modal.tsx` | Quick-view from list |
| `section-link.tsx` | Navigate vs Alt+popup |
| `form-fields.tsx` | Dynamic form field renderer |
| `relation-add-button.tsx` | Inline FK **+** in forms |

## Entity detail

| Component | Purpose |
|-----------|---------|
| `entity-detail-view.tsx` | Section → detail page router |
| `entity-detail-page.tsx` | Default detail layout |
| `entity-page-shell.tsx` | Header, title edit, brand gradient |
| `entity-properties-list.tsx` | Property key/value grid |
| `entity-property-value.tsx` | Single property renderer |
| `entity-relation-link.tsx` | Linked record card |
| `entity-relation-property-link.tsx` | FK property as link |
| `entity-record-popup-modal.tsx` | Alt+click preview |
| `relation-add-button.tsx` | Relation section **+** |
| `server-introspect-dialog.tsx` | Introspect credentials |
| `server-ssh-connect-dialog.tsx` | Quick SSH connect |
| `grant-person-server-access-dialog.tsx` | Grant access dialog |

## Provider account wizards

| Pattern | Files |
|---------|-------|
| Wizard modal | `*-account-wizard.tsx` (7 providers) |
| Section cards | `*-account-section-cards.tsx` |
| Status card | `*-account-status-card.tsx` (porkbun, arvan, hetzner) |
| Pick card | `*-account-pick-card.tsx` (hetzner, azure, arvan) |
| Delete dialog | `*-account-delete-dialog.tsx` |
| Brand icon/color | `lib/*-brand.tsx`, `provider-section-brand.ts` |

## Server provisioning

| Component | Provider |
|-----------|----------|
| `linode-create-server-wizard.tsx` | Linode |
| `linode-create-server-panel.tsx` | Linode |
| `linode-server-add-button.tsx` | Linode |
| `linode-server-import-button.tsx` | Linode |
| `hetzner-create-server-wizard.tsx` | Hetzner |
| `hetzner-create-server-panel.tsx` | Hetzner |
| `hetzner-server-add-button.tsx` | Hetzner |
| `hetzner-server-import-button.tsx` | Hetzner |
| `ovh-server-add-button.tsx` | OVH |
| `ovh-server-import-button.tsx` | OVH |
| `azure-server-add-button.tsx` | Azure |
| `server-add-modal.tsx` | Generic manual add |
| `server-delete-dialog.tsx` | Delete with options |
| `server-provisioning-card.tsx` | Provision status card |
| `hetzner-plan-table.tsx` | Hetzner type picker |
| `linode-plan-table.tsx` | Linode type picker |

## Manager workspaces

| Component | Workspace |
|-----------|-----------|
| `dns-manager-card.tsx` | DNS Manager entry |
| `dns-manager-sidebar.tsx` | Domain list |
| `dns-manager-workspace.tsx` | Record CRUD table |
| `dns-manager-record-dialog.tsx` | Create/edit record |
| `linode-manager-card.tsx` | Linode Manager entry |
| `linode-manager-sidebar.tsx` | Account/instance list |
| `linode-manager-workspace.tsx` | Instance browser |
| `linode-manager-instance-detail.tsx` | Stats + actions |
| `arvan-manager-card.tsx` | Arvan Manager entry |
| `arvan-manager-sidebar.tsx` | Account/server list |
| `arvan-manager-workspace.tsx` | Server browser |
| `manager-search-fallback.tsx` | Search with entity fallback |

## Deployment

| Component | Purpose |
|-----------|---------|
| `deployment-app-picker.tsx` | Madmail/Bedrud/Relay picker |
| `deployment-hub-nav.tsx` | Jobs/services nav |
| `deployment-wizard-panel.tsx` | Deploy form steps |
| `deployment-full-page.tsx` | Full-page deploy |
| `deployment-progress-page.tsx` | Live job progress |
| `deployment-result-page.tsx` | Completed summary |
| `deployment-jobs-page.tsx` | Jobs index |
| `deployment-services-page.tsx` | Services index |
| `deployment-service-detail-page.tsx` | Per-service admin |
| `deployment-delete-dialog.tsx` | Teardown deploy |
| `relay-deploy-config-form.tsx` | Relay-specific fields |
| `job-log-viewer.tsx` | WebSocket log display |
| `deploy-group-card.tsx` | Meta group entry |

## SSH terminal

| Component | Purpose |
|-----------|---------|
| `ssh-terminal-layout.tsx` | Tab bar shell |
| `ssh-terminal-workspace.tsx` | Mount all xterm instances |
| `ssh-terminal-view.tsx` | Single terminal + WS |
| `ssh-terminal-tabs.tsx` | Chrome-style tabs |
| `ssh-server-picker.tsx` | Server connect list |
| `ssh-picker-view-toggle.tsx` | Picker cards/table |
| `ssh-terminal-context-menu.tsx` | Tab context menu |
| `ssh-session-connecting-overlay.tsx` | Connecting state |
| `ssh-session-failed-overlay.tsx` | Failed connection ring |

## Finance & invoices

| Component | Purpose |
|-----------|---------|
| `finance-calendar.tsx` | Month grid |
| `finance-calendar-event-modal.tsx` | Day events modal |
| `finance-calendar-card.tsx` | Finance group entry |
| `hetzner-invoice-add-button.tsx` | PDF import trigger |
| `hetzner-invoice-line-items.tsx` | Line item table |
| `hetzner-invoice-item-edit-dialog.tsx` | Edit line item |
| `hetzner-invoice-link-servers-dialog.tsx` | Link items to servers |

## Tags

| Component | Purpose |
|-----------|---------|
| `tag-cell.tsx` | Inline tag badges |
| `tag-picker-modal.tsx` | Search + create tag |
| `tag-assignment-groups.tsx` | Assignment list groups |
| `tag-assignment-context-menu.tsx` | Right-click untag |
| `record-tags-menu.tsx` | Context menu tag actions |
| `tag-section-cards.tsx` | Tags section cards |

## Blobs

| Component | Purpose |
|-----------|---------|
| `blob-upload-drop-zone.tsx` | Drag-and-drop upload |
| `blob-download-link.tsx` | Download link |
| `blob-section-cards.tsx` | Blob manager cards |
| `blob-reference-section-cards.tsx` | Reference cards |

## Relation graph

| Component | Purpose |
|-----------|---------|
| `relation-graph-workspace.tsx` | Graph page shell |
| `relation-graph-card.tsx` | Relations group entry |
| `entity-relation-graph-canvas.tsx` | Canvas render |

## Settings

| Component | Purpose |
|-----------|---------|
| `settings-page.tsx` | Settings layout |
| `settings-database-section.tsx` | DB export/import |

## Shared patterns

| Pattern | Implementation |
|---------|----------------|
| Card size | `w-[225px] h-[180px] flex-none` |
| Provider hover | Brand gradient from `provider-section-brand.ts` |
| Empty state | Centered text, no list skeletons |
| Manager skeletons | `*-skeleton.tsx` per manager |
| Alt+click preview | `use-entity-record-popup` + `entity-record-popup-modal` |
| Page padding | `px-4 py-3 lg:px-6` |