---
name: selfos-tagging
description: >
  Implement SelfOS polymorphic tagging: tags, tag-assignments, taggableType registry,
  tag picker, tag cells, and assignment UI. Use when adding tags to entities, tag
  picker +, or tag assignment flows.
  Triggers: /selfos-tagging, tag, taggable, tag picker, tag assignment, tag-cell.
---

# SelfOS Tagging

Full docs: `docs/tagging.md`.

## Data model

```
tags (id, name, color, description)
  → tag_assignments (tag_id, taggable_type, taggable_id)
  → any section with taggableType in sections.ts
```

## Backend

| Endpoint | Purpose |
|----------|---------|
| `GET/POST /api/v1/tags` | List / create |
| `GET/PUT/DELETE /api/v1/tags/{id}` | CRUD |
| `GET/POST /api/v1/tag-assignments` | List / assign |
| `DELETE /api/v1/tag-assignments/{id}` | Remove |

Filters: `?tag_id=1`, `?taggable_type=servers&taggable_id=5`

`taggable_type` uses snake_case table values (`servers`, `domain_invoices`), not URL slugs.

## Frontend registries

| File | Role |
|------|------|
| `sections.ts` → `taggableType` | Which sections can be tagged |
| `relations.ts` → `taggableTypes` | Display labels for assignments |
| `lib/entity-record-route.ts` → `sectionForTaggableType()` | Navigate from assignment |

Non-taggable: composite join sections (`server-projects`, `project-people`, etc.).

## UI surfaces

| Surface | Component |
|---------|-----------|
| Entity detail | `tag-cell.tsx` — badges + add/remove |
| Section list | `tag-cell.tsx` inline |
| Context menu | `record-tags-menu.tsx` |
| Tag picker | `tag-picker-modal.tsx` |
| Assignment menu | `tag-assignment-context-menu.tsx` |
| Tags section | `tag-section-cards.tsx` |

## Tag picker flow

1. User clicks **+** on `TagCell` or "Add tag"
2. `TagPickerModal` — searchable unassigned tags
3. **+** left of search → `AddModal` for `tags` section
4. On create: invalidate `['tags']`, auto-assign via `assignTag()`, close

## Tag detail page (`/tags/{id}`)

- Incoming group "Tagged records" lists all entities with that tag
- **+** opens `tag-assignments` create with `tag_id` prefilled

## Enable tagging on new entity

1. Add `taggableType: '<table_name>'` to section in `sections.ts`
2. Add entry to `taggableTypes` in `relations.ts`
3. Ensure `sectionForTaggableType()` handles the type

## Verify

```bash
cd frontend && bun run build
# Manual: detail page tag +, tag picker create + auto-assign
```