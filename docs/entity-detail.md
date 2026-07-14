# Entity Detail Pages

Full record pages at `/$sectionId/$recordId` with properties, tags, forward relations, and incoming relation groups.

**Last updated:** 2026-06-27

## Routing

- Route: `frontend/src/routes/$sectionId.$recordId.tsx`
- Guard: `supportsEntityRecordPage()` in `lib/entity-record-route.ts`
- Composite-key sections (`server-projects`, `project-people`, `project-domains`, `project-dns-records`) have **no** detail page

## View dispatch

`entity-detail-view.tsx` picks the layout:

| Section | Component |
|---------|-----------|
| `cloudflare-accounts` | `cloudflare-account-detail-page.tsx` |
| `porkbun-accounts` | `porkbun-account-detail-page.tsx` |
| `linode-accounts` | `linode-account-detail-page.tsx` |
| `hetzner-accounts` | `hetzner-account-detail-page.tsx` |
| `ovh-accounts` | `ovh-account-detail-page.tsx` |
| `azure-accounts` | `azure-account-detail-page.tsx` |
| `arvan-accounts` | `arvan-account-detail-page.tsx` |
| `domains` | `domain-detail-page.tsx` |
| `domain-activities` | `domain-activity-detail-page.tsx` |
| `server-activities` | `server-activity-detail-page.tsx` |
| `hetzner-invoices` | `hetzner-invoice-detail-page.tsx` |
| `exchange-rates` | `exchange-rate-detail-page.tsx` |
| `blobs` | `blob-detail-page.tsx` |
| *(default)* | `entity-detail-page.tsx` |

## Data hook

`hooks/use-entity-detail.ts` — query key `['entity-detail', sectionId, recordId]`

Returns:

| Field | Contents |
|-------|----------|
| `record` | Full record from `GET /api/v1/{section}/{id}` |
| `properties` | Display keys (excludes `id`, timestamps) |
| `forwardRelations` | Outgoing `*_id` FK fields resolved to linked records |
| `relationGroups` | Incoming relations (see below) |
| `tags` / `tagAssignments` | If section has `taggableType` |

## Incoming relations

Registry: `lib/entity-relations.ts` → `incomingRelationsBySection`

Each entry defines:

```typescript
{
  sectionId: string      // join table or child section to query
  filterField: string    // FK on child pointing to current record
  groupLabel?: string    // override section title
  resolve?: {            // optional: show target entity instead of join row
    targetSectionId: string
    idField: string
    roleField?: string   // shown as badge
  }
}
```

### Relation group create metadata

Every group includes `create` for the **+** button:

```typescript
create: {
  sectionId: string      // section to create in (join table when resolved)
  prefillField: string   // FK field prefilled with current record id
  prefillValue: number
}
```

- Empty groups are shown (count `0`, “No connections yet.”)
- **+** is right-aligned in the section header
- Opens `AddModal` with `initialValues` prefilled
- On success: invalidates `['entity-detail', sectionId, recordId]`

### Resolved relations example

On a **server** page, “Projects” comes from `server-projects` filtered by `server_id`, resolved to `projects` via `project_id`. The **+** opens `server-projects` create form with `server_id` prefilled.

## Server detail extras

On `servers` detail pages (`entity-detail-page.tsx`):

| Action | Component |
|--------|-----------|
| SSH | Opens terminal session |
| Quick connect | Connect with stored SSH config |
| Sync from server | `server-introspect-dialog.tsx` → background introspect job |

Introspect updates `servers`, `server_systemd_units`, `server_services`, `server_activities` in the database.

## Tags

Sections with `taggableType` show `TagCell` on the detail page.

`tag-picker-modal.tsx`:

- Search available tags
- **+** left of search → create new tag via `AddModal`
- Auto-assigns created tag and closes picker

## Navigation patterns

| Component | Click | Alt+click |
|-----------|-------|-----------|
| `entity-relation-link.tsx` | Navigate to record page | Open popup modal |
| `entity-relation-property-link.tsx` | Same for property FK values | Same |
| `section-link.tsx` | Navigate to section | Section popup |

Popup modal: `entity-record-popup-modal.tsx` + `use-entity-record-popup.tsx`

## Adding relations for a new section

1. Add incoming entries to `lib/entity-relations.ts`
2. Ensure child section exists in `sections.ts`
3. If resolved, set `resolve.targetSectionId` and `idField`
4. Detail page picks up groups automatically — no component changes needed