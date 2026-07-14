---
name: selfos-entity-detail
description: >
  Implement SelfOS entity detail pages: record routes, properties, forward/incoming
  relations, relation + buttons, tag picker, server introspect, and popup modals.
  Use when working on /$sectionId/$recordId, relation groups, AddModal prefill,
  tag assignment UI, or "entity page", "relation section". Triggers: /selfos-entity-detail,
  entity detail, relation button, tag picker.
---

# SelfOS Entity Detail Pages

Full docs: `docs/entity-detail.md`.

## Quick map

| Concern | File |
|---------|------|
| Route | `frontend/src/routes/$sectionId.$recordId.tsx` |
| Record page guard | `frontend/src/lib/entity-record-route.ts` |
| View dispatch | `frontend/src/components/entity-detail-view.tsx` |
| Default layout | `frontend/src/components/entity-detail-page.tsx` |
| Activity layouts | `entity-detail-views/domain-activity-detail-page.tsx`, `server-activity-detail-page.tsx` |
| Data hook | `frontend/src/hooks/use-entity-detail.ts` |
| Incoming relation registry | `frontend/src/lib/entity-relations.ts` |
| Relation **+** button | `frontend/src/components/relation-add-button.tsx` |
| Create with prefill | `frontend/src/components/add-modal.tsx` (`initialValues`) |
| Tag picker **+** | `frontend/src/components/tag-picker-modal.tsx` |
| Alt+click popup | `EntityRecordLink`, `entity-record-popup-modal.tsx`, `use-entity-record-popup.tsx` — load `/selfos-alt-click` |
| Server introspect | `server-introspect-dialog.tsx`, `hooks/use-server-introspect.ts` |
| Backend introspect | `src/server_introspect/` |

## Relation groups

Built in `use-entity-detail.ts` from `incomingRelationsBySection`:

```typescript
type RelationGroup = {
  key, sectionId, label, items,
  create?: { sectionId, prefillField, prefillValue }
}
```

- Groups show even when empty (count 0).
- **+** is right-aligned in section header.
- Resolved relations (e.g. `server-projects` → Projects): create in **join section** with parent FK prefilled.
- On create success: `invalidateQueries(['entity-detail', sectionId, recordId])`.

## Adding relations for a section

1. Add entries to `lib/entity-relations.ts` (`sectionId`, `filterField`, optional `resolve`, `groupLabel`).
2. No component changes unless custom layout needed.
3. Composite sections (`server-projects`, `project-people`) have no detail page.

## Tag picker

`tag-picker-modal.tsx`: search list + **+** before search → `AddModal` for `tags` section.

On tag created: invalidate `['tags']`, call `onSelect(tagId)`, close modal.

## Server detail actions

Only on `section.id === 'servers'` in `entity-detail-page.tsx`:

- **SSH** / **Quick connect** → `use-open-ssh-session.ts`
- **Sync from server** → `POST /api/v1/servers/{id}/introspect`, poll job

## Custom detail page

1. Add branch in `entity-detail-view.tsx`.
2. Create `entity-detail-views/{section}-detail-page.tsx`.
3. Reuse `EntityPageShell`, `useEntityDetail` where possible.

## Verify

```bash
cd frontend && bun run build
# Manual: open /servers/1, test relation +, tag picker +, sync from server
```