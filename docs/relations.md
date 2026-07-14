# Relations

How SelfOS models and displays links between entities.

**Last updated:** 2026-06-27

## Two relation directions

| Direction | Registry | Used on |
|-----------|----------|---------|
| **Forward** (outgoing FK) | `frontend/src/relations.ts` → `fieldRelations` | Detail page properties, form selects |
| **Incoming** (child → parent) | `frontend/src/lib/entity-relations.ts` | Detail page relation groups |

## Forward relations (`relations.ts`)

Maps `*_id` field names to API paths and display label fields:

```typescript
server_id: { path: '/api/v1/servers', labelFields: ['name', 'hostname'] }
```

Used by:

- `form-fields.tsx` — relation dropdowns in create/edit forms
- `use-entity-detail.ts` — resolves property FK values to linked records
- `form-builder/values.ts` — `relationLabel()`, `relationConfigForField()`

### Special FK fields

Some fields point to the same target with different semantics:

| Field | Target | Context |
|-------|--------|---------|
| `person_id` | people | Generic person FK |
| `owner_person_id` | people | Domain legal owner |
| `purchased_for_person_id` | people | Domain bought on behalf of |
| `purchased_from_website_id` | websites | Registrar panel |
| `managed_by_website_id` | websites | DNS management panel |

## Incoming relations (`entity-relations.ts`)

Defines what child records appear on a parent's detail page:

```typescript
servers: [
  { sectionId: 'dns-records', filterField: 'server_id' },
  { sectionId: 'server-access', filterField: 'server_id' },
  {
    sectionId: 'server-projects',
    filterField: 'server_id',
    resolve: { targetSectionId: 'projects', idField: 'project_id', roleField: 'role' },
  },
]
```

### Direct vs resolved

| Type | Query | Display | Create via **+** |
|------|-------|---------|------------------|
| **Direct** | `GET /child?filterField=parentId` | Child records | Create in child section, FK prefilled |
| **Resolved** | Same query on join table | Target entity records | Create in **join** section, parent FK prefilled |

Example: on a server page, "Projects" shows project records resolved from `server-projects` rows. The **+** opens `server-projects` create with `server_id` set.

### Duplicate section labels

When one parent links to the same child section via different FKs (e.g. domains on people: owner vs purchased-for), use `groupLabel`:

```typescript
{ sectionId: 'domains', filterField: 'owner_person_id', groupLabel: 'Domains (owner)' }
```

### Through relations (multi-hop)

When data must traverse an intermediate table, use `through`:

```typescript
{
  sectionId: 'server-invoices',
  filterField: 'hetzner_account_id',
  through: {
    joinSectionId: 'servers',           // query servers where hetzner_account_id = parent
    joinFilterField: 'hetzner_account_id',
    targetFilterField: 'server_id',     // then fetch invoices where server_id IN (...)
    badgeField: 'name',                 // show server name on each invoice row
  },
}
```

Used heavily on provider account pages (invoices via linked servers) and Cloudflare/Porkbun accounts (dns-records via domains).

Provider account invoice through-pattern:

```
hetzner-accounts → servers (hetzner_account_id) → server-invoices (server_id)
cloudflare-accounts → domains (cloudflare_account_id) → dns-records (domain_id)
projects → project-domains → domain-invoices
projects → server-projects → server-invoices
```

## Relation groups on detail pages

Built in `use-entity-detail.ts`:

```typescript
type RelationGroup = {
  key: string           // "{sectionId}:{filterField}"
  sectionId: string     // display section (resolved target or direct)
  label: string
  items: LinkedEntity[]
  create?: {
    sectionId: string   // section to create in
    prefillField: string
    prefillValue: number
  }
}
```

- Groups always render (even empty)
- **+** button right-aligned in header
- Opens `AddModal` with `initialValues` prefilled
- On success: invalidates `['entity-detail', sectionId, recordId]`

See [entity-detail.md](./entity-detail.md).

## Composite-key sections

`server-projects`, `project-people`, `project-domains`, and `project-dns-records` are join tables with two-part API paths. They have **no** detail page (`supportsEntityRecordPage` excludes them).

## Full incoming relation map

| Parent section | Incoming children |
|----------------|-------------------|
| `providers` | provider-accounts, servers (through provider-accounts) |
| `people` | person-keys, key-access (resolved), domains (×2), server-access (resolved), projects (resolved) |
| `projects` | all provider accounts, servers/people/domains/dns (resolved), invoices (through) |
| `websites` | website-accounts, domains (×2) |
| `provider-accounts` | servers |
| `cloudflare-accounts` | domains, dns-records/activities/invoices (through domains) |
| `porkbun-accounts` | domains, dns-records/activities/invoices (through domains) |
| `linode-accounts` | servers, server-invoices (through servers) |
| `hetzner-accounts` | servers, hetzner-invoices, server-invoices (through servers) |
| `ovh-accounts` | servers, server-invoices (through servers) |
| `azure-accounts` | servers, server-invoices (through servers) |
| `arvan-accounts` | servers, server-invoices (through servers) |
| `blobs` | blob-references |
| `domains` | dns-records, domain-activities, domain-invoices, projects (resolved) |
| `dns-records` | projects (resolved) |
| `hetzner-invoices` | hetzner-invoice-items |
| `servers` | dns-records, server-access (resolved to people), services, systemd, invoices, hetzner-invoice-items (resolved), activities, projects (resolved) |
| `server-services` | server-service-accounts |
| `person-keys` | person-key-access (resolved to people) |
| `tags` | tag-assignments → tagged entities |

Visual explorer: [relation-graph.md](./relation-graph.md).

## Adding relations for a new section

1. Add child FK column in schema migration
2. Add FK to `fieldRelations` in `relations.ts`
3. Add incoming entry to parent's list in `entity-relations.ts`
4. If resolved through join table, add `resolve` block
5. `make verify` — no component changes needed