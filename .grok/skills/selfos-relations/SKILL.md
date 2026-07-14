---
name: selfos-relations
description: >
  Configure SelfOS entity relations: forward FK maps (relations.ts), incoming
  detail-page groups (entity-relations.ts), resolved join tables, and prefill create.
  Use when linking entities, relation dropdowns, detail relation sections, or join tables.
  Triggers: /selfos-relations, relations.ts, entity-relations, FK, join table,
  relation group, prefill.
---

# SelfOS Relations

Full docs: `docs/relations.md`.

## Two directions

| Direction | Registry | Used on |
|-----------|----------|---------|
| **Forward** (outgoing FK) | `frontend/src/relations.ts` → `fieldRelations` | Properties, form selects |
| **Incoming** (child → parent) | `frontend/src/lib/entity-relations.ts` | Detail page relation groups |

## Forward relations (`relations.ts`)

Maps `*_id` fields to API paths and label fields:

```typescript
server_id: { path: '/api/v1/servers', labelFields: ['name', 'hostname'] }
```

Consumers: `form-fields.tsx`, `use-entity-detail.ts`, `form-builder/values.ts`.

### Special FK semantics

| Field | Target | Context |
|-------|--------|---------|
| `person_id` | people | Generic |
| `owner_person_id` | people | Domain legal owner |
| `purchased_for_person_id` | people | Bought on behalf of |
| `purchased_from_website_id` | websites | Registrar panel |
| `managed_by_website_id` | websites | DNS management panel |

## Incoming relations (`entity-relations.ts`)

Defines child records on a parent's detail page:

```typescript
servers: [
  { sectionId: 'dns-records', filterField: 'server_id' },
  {
    sectionId: 'server-projects',
    filterField: 'server_id',
    resolve: { targetSectionId: 'projects', idField: 'project_id', roleField: 'role' },
  },
]
```

### Direct vs resolved

| Type | Display | Create via **+** |
|------|---------|----------------|
| **Direct** | Child records | Create in child section, FK prefilled |
| **Resolved** | Target via join table | Create in **join** section, parent FK prefilled |

### Duplicate labels

Use `groupLabel` when same child section appears via different FKs:

```typescript
{ sectionId: 'domains', filterField: 'owner_person_id', groupLabel: 'Domains (owner)' }
```

## Relation groups (runtime)

Built in `use-entity-detail.ts`:

```typescript
type RelationGroup = {
  key, sectionId, label, items,
  create?: { sectionId, prefillField, prefillValue }
}
```

- Groups show even when empty
- **+** right-aligned in section header
- On create success: `invalidateQueries(['entity-detail', sectionId, recordId])`

## Add relations for a section

1. Add entries to `entity-relations.ts`
2. Add FK entries to `relations.ts` if forms/properties need them
3. No component changes unless custom layout needed

Composite sections (`server-projects`, `project-people`, `project-domains`, etc.) have no detail page.

Load `/selfos-entity-detail` for detail page UI wiring.

## Verify

```bash
make verify
cd frontend && bun run build
# Manual: open parent detail page, test relation + prefill create
```