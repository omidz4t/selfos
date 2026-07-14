# Tagging System

**Last updated:** 2026-07-13

## Overview

SelfOS uses polymorphic tagging: tags are global definitions, assignments link a tag to any taggable entity.

```
tags (id, name, color, description)
  ↓
tag_assignments (tag_id, taggable_type, taggable_id)
  ↓
any entity with taggableType in sections.ts
```

## Backend

| Endpoint | Purpose |
|----------|---------|
| `GET/POST /api/v1/tags` | List / create tags |
| `GET/PUT/DELETE /api/v1/tags/{id}` | Tag CRUD |
| `GET/POST /api/v1/tag-assignments` | List / create assignments |
| `DELETE /api/v1/tag-assignments/{id}` | Remove assignment |

### Filters

```
GET /api/v1/tag-assignments?tag_id=1
GET /api/v1/tag-assignments?taggable_type=servers&taggable_id=5
```

`taggable_type` uses snake_case table-style values (e.g. `servers`, `domain_invoices`), not URL slugs.

## Frontend registries

### `sections.ts` — `taggableType`

Sections with `taggableType` can be tagged in the UI:

```typescript
{ id: 'servers', ..., taggableType: 'servers' }
```

**35 of 42** sections are taggable. Exceptions: composite join tables (`server-projects`, `project-people`, `project-domains`, `project-dns-records`), `hetzner-invoice-items`, and meta sections (`tags`, `tag-assignments`).

### `relations.ts` — `taggableTypes`

Maps `taggable_type` value → API path + label fields for display in tag assignment views.

### `lib/entity-record-route.ts` — `sectionForTaggableType()`

Reverse lookup: `taggable_type` → `Section` for navigation from assignments.

## UI surfaces

| Surface | Component | Behavior |
|---------|-----------|----------|
| Entity detail page | `tag-cell.tsx` | Badge list + remove + add button |
| Section list rows | `tag-cell.tsx` | Inline tags on cards/table |
| Record context menu | `record-tags-menu.tsx` | Add/remove via context menu |
| Tag picker modal | `tag-picker-modal.tsx` | Search tags; **+** creates new tag |
| Tag assignment menu | `tag-assignment-context-menu.tsx` | Change tag / untag on relation cards |
| Tags section | `tag-section-cards.tsx` | Tag list with assignment groups |

## Tag picker flow

1. User clicks **+** on `TagCell` or context menu "Add tag"
2. `TagPickerModal` opens with searchable list of unassigned tags
3. **+** left of search → `AddModal` for `tags` section
4. On tag created: invalidate `['tags']`, auto-assign via `assignTag()`, close modal

## Tag assignment on detail page

From a **tag** detail page (`/tags/{id}`):

- Incoming relation group "Tagged records" lists all entities with that tag
- **+** opens `tag-assignments` create form with `tag_id` prefilled
- User picks `taggable_type` + `taggable_id` in the form

## API helpers

`frontend/src/form-builder/tags.ts`:

| Function | Purpose |
|----------|---------|
| `fetchTags()` | All tags |
| `createTag(data)` | Create tag |
| `fetchTagAssignments(filters)` | Query assignments |
| `assignTag(tagId, type, id)` | Create assignment |
| `updateTagAssignment(id, data)` | Change tag on assignment |
| `removeTagAssignment(id)` | Delete assignment |

## Query keys

| Key | Invalidated when |
|-----|------------------|
| `['tags']` | Tag created/updated |
| `['tag-assignments', taggableType, taggableId]` | Assign/remove on record |
| `['tag-assignments', 'section', taggableType]` | Section-wide tag data |
| `['section-list', 'tag-assignments']` | Assignment list page |

## Adding tagging to a new entity

1. Add `taggableType: 'table_name'` to `sections.ts` entry (snake_case matching DB table)
2. Add entry to `taggableTypes` in `relations.ts`
3. `TagCell` works automatically on detail page and list (if wired in changelist)
4. No backend changes — `tag_assignments` table is polymorphic