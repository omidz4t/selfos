# Form Builder

OpenAPI-driven create forms for all **42** admin sections.

**Last updated:** 2026-07-13

## Pipeline

```
GET /api-docs/openapi.json
  → form-builder/openapi.ts (fetch spec)
  → form-builder/schema.ts (buildFormSchema)
  → form-builder/types.ts (FormSchema, FormField)
  → components/form-fields.tsx (render)
  → form-builder/values.ts (emptyValues, parseSubmit)
  → apiPost(section.path, payload)
```

## Key files

| File | Role |
|------|------|
| `form-builder/openapi.ts` | Fetch and cache OpenAPI spec |
| `form-builder/schema.ts` | Map POST request body → form fields |
| `form-builder/types.ts` | `FormSchema`, `FormField`, `FormValues` |
| `form-builder/values.ts` | Empty defaults, submit parsing, record labels |
| `form-builder/use-form-schema.ts` | React Query hook (`['form-schema', path]`) |
| `form-builder/tags.ts` | Tag-specific API (separate from OpenAPI forms) |
| `components/add-modal.tsx` | Create dialog |
| `components/form-fields.tsx` | Field renderer |

## Field kinds

| Kind | Source | UI |
|------|--------|-----|
| `text` | `string` property | Input |
| `number` | `integer` / `number` | Input |
| `boolean` | `boolean` | Checkbox |
| `color` | `color` field name heuristic | Color swatch picker |
| `relation` | `*_id` field in `fieldRelations` | Searchable select + **+** |
| `taggable` | `taggable_type` + `taggable_id` pair | Type select + entity select |

## Relation fields in forms

When a field ends with `_id` and exists in `fieldRelations`:

- Renders searchable dropdown of related records
- Shows `relationLabel(record, labelFields)` in options
- **+** button (`RelationAddButton`) opens nested `AddModal` for the related section
- On related record created: invalidates `['relation-options']`, selects new ID

## Prefill support

`AddModal` accepts `initialValues?: Record<string, string | number | boolean>`.

Used by:

- Relation section **+** on entity detail pages (FK prefilled)
- Any caller passing initial values

Merged into `emptyValues(schema)` when modal opens.

## Submit parsing

`parseSubmit(values, schema)` in `values.ts`:

- Skips `id`, `created_at`, `updated_at`
- Trims strings; omits empty optional fields
- Converts numbers; sends booleans only when true or required
- Relation fields sent as numeric IDs

## Record display helpers

| Function | Purpose |
|----------|---------|
| `recordTitle(record)` | Best display string for any record |
| `relationLabel(record, labelFields)` | Label from configured fields |
| `recordDetailKeys(record)` | Property keys for detail page |
| `formatCellValue(field, value)` | Table cell formatting |

## Verification

`scripts/verify_admin_forms.py` checks every `sections.ts` id has a matching OpenAPI `POST` with request body schema. Probes OpenAPI at `http://127.0.0.1:3000` by default (skips if down). With `make dev` the API is on `:8070`.

## Adding form support for a new entity

1. Add entity to generator → `make generate`
2. Add section to `sections.ts`
3. Add FK fields to `relations.ts` if applicable
4. OpenAPI + form builder pick it up automatically
5. `make verify` (with backend running for form check)

## Custom field behavior

To customize how a field renders:

1. Check `form-builder/schema.ts` field kind detection
2. Add case in `form-fields.tsx`
3. For relation-like fields, ensure entry in `fieldRelations`