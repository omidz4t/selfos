---
name: selfos-form-builder
description: >
  Build and customize SelfOS OpenAPI-driven create forms: form-builder pipeline,
  field kinds, relation selects, prefill, and submit parsing. Use when editing
  AddModal, form-fields, create forms, or OpenAPI form schema issues.
  Triggers: /selfos-form-builder, form builder, add modal, create form, form-fields,
  openapi form.
---

# SelfOS Form Builder

Full docs: `docs/form-builder.md`.

## Pipeline

```
GET /api-docs/openapi.json
  → form-builder/openapi.ts
  → form-builder/schema.ts (buildFormSchema)
  → form-builder/types.ts
  → components/form-fields.tsx
  → form-builder/values.ts (emptyValues, parseSubmit)
  → apiPost(section.path, payload)
```

## Key files

| File | Role |
|------|------|
| `form-builder/openapi.ts` | Fetch/cache OpenAPI spec |
| `form-builder/schema.ts` | POST body → form fields |
| `form-builder/use-form-schema.ts` | React Query `['form-schema', path]` |
| `form-builder/values.ts` | Defaults, submit parsing, labels |
| `components/add-modal.tsx` | Create dialog |
| `components/form-fields.tsx` | Field renderer |
| `relations.ts` | `fieldRelations` for `*_id` dropdowns |

## Field kinds

| Kind | Detection | UI |
|------|-----------|-----|
| `text` | string | Input |
| `number` | integer/number | Input |
| `boolean` | boolean | Checkbox |
| `color` | field name heuristic | Color picker |
| `relation` | `*_id` in `fieldRelations` | Searchable select + **+** |
| `taggable` | `taggable_type` + `taggable_id` pair | Type + entity select |

## Relation fields

When field ends with `_id` and exists in `fieldRelations`:

- Searchable dropdown with `relationLabel(record, labelFields)`
- **+** opens nested `AddModal` for related section
- On create: invalidate `['relation-options']`, select new ID

## Prefill

`AddModal` accepts `initialValues?: Record<string, string | number | boolean>`.

Used by relation **+** on entity detail pages and any caller passing initial values.
Merged into `emptyValues(schema)` when modal opens.

## Submit parsing (`values.ts`)

- Skips `id`, `created_at`, `updated_at`
- Trims strings; omits empty optional fields
- Relation fields sent as numeric IDs

## Add form support for new entity

1. Entity in generator → `make generate`
2. Section in `sections.ts`
3. FK fields in `relations.ts`
4. OpenAPI + form builder pick it up automatically
5. `make verify` (backend on `:3000` for `verify_admin_forms.py`)

## Customize field rendering

1. Check kind detection in `form-builder/schema.ts`
2. Add case in `components/form-fields.tsx`
3. For relation-like fields, ensure `fieldRelations` entry

## Verify

```bash
make dev   # backend :3000 required
make verify
cd frontend && bun run build
```