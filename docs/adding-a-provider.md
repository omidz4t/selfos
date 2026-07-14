# Adding a New Cloud Provider

**Last updated:** 2026-06-27

Step-by-step guide for integrating a new provider (e.g. DigitalOcean, Vultr, Scaleway) into SelfOS. Use **OVH** (`migrations/022_ovh.sql`, `src/ovh_wizard/`) as the reference for a server-sync provider; use **Hetzner** or **Linode** if you also need API provisioning and invoice sync.

See also: [provider-wizards.md](./provider-wizards.md) (per-provider API reference), [generator.md](./generator.md), [relations.md](./relations.md), [entity-detail.md](./entity-detail.md).

---

## What you are building

A new provider adds:

1. An **`{provider}_accounts`** table and admin section
2. A **wizard module** (`src/{provider}_wizard/`) — preview credentials, import/sync via background jobs
3. **Server linking** — `{provider}_account_id` + `{provider}_server_id` on `servers`
4. **Frontend** — account wizard, section cards, custom detail page, sync hook, API client
5. **Optional** — server create/import UI, invoice sync, account delete, token docs

```
User enters credentials
  → POST /{provider}-accounts/wizard/preview  (validate + list remote inventory)
  → POST /{provider}-accounts/wizard/import   (background job)
  → GET  /{provider}-wizard-jobs/{job_id}     (poll)
  → servers + account row in SQLite
```

---

## Checklist

Copy this list when starting a provider named `{provider}` (slug: `acme`, section: `acme-accounts`):

```
[ ] Migration: acme_accounts table + servers FK columns + wizard_previews staging
[ ] entity_id_types row (prefix, e.g. aac)
[ ] scripts/generate_entities.py — AcmeAccount entity + server filter fields
[ ] scripts/verify_schema.py — REFERENCE + SECTIONS
[ ] make generate && make verify
[ ] src/acme_wizard/ — client, preview, import, sync, jobs, api
[ ] src/acme_account_delete/ — optional delete preview + cascade
[ ] src/lib.rs + src/app.rs — mount routes
[ ] src/openapi.rs — document new endpoints (if using utoipa on custom routes)
[ ] frontend/src/sections.ts
[ ] frontend/src/relations.ts — acme_account_id FK
[ ] frontend/src/lib/entity-relations.ts — incoming servers on account detail
[ ] frontend/src/lib/acme-wizard-api.ts
[ ] frontend/src/lib/acme-brand.tsx
[ ] frontend/src/components/acme-account-wizard.tsx
[ ] frontend/src/components/acme-account-section-cards.tsx
[ ] frontend/src/components/entity-detail-views/acme-account-detail-page.tsx
[ ] frontend/src/hooks/use-acme-account-sync.ts
[ ] frontend/src/components/section-changelist.tsx — wizard, cards, sync menu
[ ] frontend/src/components/entity-detail-view.tsx — dispatch detail page
[ ] frontend/src/content/provider-tokens/acme.md + provider-token-docs.ts (if token-based auth)
[ ] docs/provider-wizards.md — API table for the new provider
[ ] cargo test && cd frontend && bun run build
```

---

## 1. Database migration

Create `migrations/0NN_{provider}.sql`.

### Account table (minimum)

```sql
CREATE TABLE acme_accounts (
    id TEXT PRIMARY KEY,
    account_email TEXT NOT NULL UNIQUE,
    api_token TEXT,                    -- or provider-specific auth columns
    account_name TEXT,
    project_id TEXT REFERENCES projects(id),
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

Store credentials the way the remote API requires (OVH uses three keys; Cloudflare supports token or global key).

### Server columns

```sql
ALTER TABLE servers ADD COLUMN acme_account_id TEXT REFERENCES acme_accounts(id);
ALTER TABLE servers ADD COLUMN acme_server_id TEXT;

CREATE INDEX idx_servers_acme_account_id ON servers(acme_account_id);
CREATE INDEX idx_servers_acme_server_id ON servers(acme_server_id);
```

`acme_server_id` must be **stable and unique per account** (remote instance id or a namespaced key like OVH's `vps:{name}`).

### Wizard preview staging

All wizards stash preview state before import:

```sql
CREATE TABLE acme_wizard_previews (
    id TEXT PRIMARY KEY,
    preview_kind TEXT NOT NULL DEFAULT 'account',
    account_name TEXT,
    acme_account_id TEXT,
    auth_json TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### Entity ID prefix

```sql
INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('acme_accounts', 'aac', 'Acme Account');
```

Prefixes are registered in `src/ids/` and used for Sonyflake-style string IDs.

---

## 2. Entity generator

Edit `scripts/generate_entities.py`:

1. Add `AcmeAccount` to `ENTITIES` with fields matching the migration.
2. Add `acme_account_id` / `acme_server_id` to `Server` fields and filters.
3. Add section to `SECTION_GROUPS` (usually **Core**).
4. Add `acme_account_id` to `FIELD_RELATIONS` and `SECTION_LABEL_FIELDS`.
5. Add composite/join sections to `NO_DETAIL_PAGE_SECTIONS` if any.

Run:

```bash
make generate
```

Update `REFERENCE` in `scripts/verify_schema.py`, then `make verify`.

---

## 3. Backend wizard module

Create `src/acme_wizard/` with this layout (copy from `ovh_wizard` or `hetzner_wizard`):

| File | Responsibility |
|------|----------------|
| `mod.rs` | Module exports |
| `client.rs` | HTTP client, auth, remote types |
| `preview.rs` | Validate credentials, list servers, write `acme_wizard_previews` |
| `import.rs` | Tokio job: create account row, upsert servers |
| `sync.rs` | Re-sync profile + servers for existing account |
| `servers.rs` | Optional: import into existing account only |
| `jobs.rs` | In-memory or DB-backed job status (`AcmeWizardJobResponse`) |
| `api.rs` | Axum routes |

### Standard routes (`api.rs`)

```rust
pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/acme-accounts/wizard/preview", post(preview_acme_account))
        .route("/acme-accounts/wizard/import", post(import_acme_account))
        .route("/acme-accounts/{id}/sync", post(sync_acme_account))
        .route("/servers/wizard/acme/preview", post(preview_acme_servers))  // optional
        .route("/servers/wizard/acme/import", post(import_acme_servers))    // optional
        .route("/acme-wizard-jobs/{job_id}", get(get_acme_wizard_job))
}
```

### Preview flow (`preview.rs`)

1. Accept credentials + optional `account_name`.
2. Call remote API (profile + server list).
3. Map each remote instance to `ServerPreview` (include `server_exists` / `existing_server_id` by matching `acme_server_id`).
4. Insert row into `acme_wizard_previews` with `auth_json` + `response_json`.
5. Return `{ preview_id, servers, summary, … }`.

### Import flow (`import.rs`)

1. Load preview by `preview_id`.
2. Spawn async job (update `jobs.rs` status: `pending` → `running` → `completed` | `failed`).
3. Insert or update `acme_accounts`.
4. For each selected server in preview: insert/update `servers` with `acme_account_id`, `acme_server_id`, IPs, status, specs.
5. Call shared helpers:
   - `dns_server_link` — link `dns_records` A/AAAA to server IPs
   - `ip_geolocation` — fill country/lat/lon from IPv4
   - `server_status` — normalize status strings

### Sync flow (`sync.rs`)

Same as import but keyed by existing `acme_accounts.id`; refresh profile fields and upsert servers without creating a duplicate account.

### Mount in `src/app.rs`

```rust
.merge(acme_wizard::api::routes())
.merge(acme_account_delete::api::routes())  // if implemented
```

And `pub mod acme_wizard;` in `src/lib.rs`.

---

## 4. Account delete (recommended)

Copy `src/ovh_account_delete/`:

- `GET /acme-accounts/{id}/delete-preview?cascade=`
- `POST /acme-accounts/{id}/delete-with-options` with `{ "cascade": bool }`

Preview counts linked servers, invoices, DNS, etc. `cascade: false` nulls FKs on servers; `true` deletes dependent rows per preview.

---

## 5. Frontend registries

### `frontend/src/sections.ts`

```typescript
{
  id: 'acme-accounts',
  title: 'Acme Accounts',
  path: '/api/v1/acme-accounts',
  group: 'Core',
  taggableType: 'acme_accounts',
},
```

### `frontend/src/relations.ts`

```typescript
acme_account_id: { path: '/api/v1/acme-accounts', labelFields: ['account_email', 'account_name'] },
```

Add `acme_accounts` to `taggableTypes` if taggable.

### `frontend/src/lib/entity-relations.ts`

On `projects`:

```typescript
{ sectionId: 'acme-accounts', filterField: 'project_id' },
```

On `acme-accounts`:

```typescript
'acme-accounts': [
  { sectionId: 'servers', filterField: 'acme_account_id' },
  {
    sectionId: 'server-invoices',
    filterField: 'acme_account_id',
    resolve: {
      targetSectionId: 'server-invoices',
      idField: 'id',
      through: { joinSectionId: 'servers', joinFilterField: 'acme_account_id', linkField: 'server_id' },
    },
  },
],
```

Adjust `resolve` to match how invoices link (see OVH/Hetzner entries).

---

## 6. Frontend UI

### API client — `lib/acme-wizard-api.ts`

Wrap preview, import, sync, and job poll endpoints. Mirror types from backend `WizardPreviewResponse` / `AcmeWizardJob`.

### Account wizard — `components/acme-account-wizard.tsx`

Multi-step dialog (match Hetzner/Linode/OVH):

1. **Connect** — account name + credentials
2. **Fetching** — spinner while preview runs
3. **Preview** — server checklist, import summary
4. **Importing** — poll `acme-wizard-jobs/{job_id}`

Wire in `section-changelist.tsx`:

```typescript
) : section.id === 'acme-accounts' ? (
  <AcmeAccountWizard open={addOpen} onOpenChange={...} />
```

### Section cards — `acme-account-section-cards.tsx`

Dashboard-style cards for list view; optional stats (server count, monthly cost).

### Detail page — `entity-detail-views/acme-account-detail-page.tsx`

- Header: sync button, server import/add actions
- `EntityPageShell` + relation groups from `useEntityDetail`
- Dispatch in `entity-detail-view.tsx`:

```typescript
} else if (section.id === 'acme-accounts') {
  return <AcmeAccountDetailPage section={section} recordId={recordId} />
```

### Sync hook — `hooks/use-acme-account-sync.ts`

`POST /acme-accounts/{id}/sync` → poll job → invalidate `entity-detail` and `section-list` queries.

### Section changelist extras

In `section-changelist.tsx`:

- Card view branch for `acme-accounts`
- Table context menu: **Sync from Acme** (use sync hook)
- `useAcmeAccountSync` for syncing state label

### Brand — `lib/acme-brand.tsx`

`acmeBrandColor` + `AcmeBrandIcon` SVG for wizard headers and cards.

### Token documentation (optional)

If auth is token-based:

1. Add `frontend/src/content/provider-tokens/acme.md`
2. Register in `lib/provider-token-docs.ts`
3. Add `<ProviderTokenDocsLink docId="acme" />` in the wizard credential step

---

## 7. Optional features

| Feature | Reference | Notes |
|---------|-----------|-------|
| API server create | `hetzner_wizard/create.rs`, `linode_wizard/create.rs` | Regions/types/images endpoints + provision job + `provision_sync` on servers |
| Import only (no create) | `ovh_wizard/servers.rs` | Sufficient when ordering happens in provider UI |
| Invoice sync → `server_invoices` | `linode_wizard/invoices.rs`, `hetzner_wizard/invoices.rs` | Map remote line items to synced servers by remote id |
| Dedicated invoice tables | `hetzner_invoices`, Hetzner PDF import | Only if provider needs PDF or separate billing entity |
| Deployment integration | `src/deployment/` | Today deployment targets Linode; extend `runner.rs` for new providers |
| Provider favicon | `src/provider_favicon/` | Auto-fetch logo for `providers` table |

Implement the **minimum** first: account import, server sync, detail page, delete. Add provisioning and billing in follow-up PRs.

---

## 8. Testing

### Backend

Add integration tests under `tests/`:

- Preview with invalid credentials → 400
- Preview + import round-trip (mock HTTP or recorded fixtures)
- Sync updates existing server row

Run:

```bash
cargo test acme
cargo clippy -- -D warnings
```

### Frontend

```bash
cd frontend && bun run build
```

### Manual smoke test

1. `make dev` → `/acme-accounts?add=1`
2. Enter credentials → preview shows remote servers
3. Import → job completes → servers appear on account detail
4. Sync → counts update
5. Delete preview with/without cascade

---

## 9. Documentation updates

After merging:

| File | Update |
|------|--------|
| [provider-wizards.md](./provider-wizards.md) | API table, auth, sync behavior, invoice status |
| [api.md](./api.md) | New endpoints under Resources + wizard section |
| [schema.md](./schema.md) | New tables and server columns |
| `.grok/skills/selfos-project-map/references/sections-map.md` | New section row |
| `.grok/skills/selfos-provider-wizards/SKILL.md` | Provider row in table |

---

## Reference implementations

| Goal | Best reference |
|------|----------------|
| Single API token + server list | Hetzner (`src/hetzner_wizard/`) |
| PAT + provision new instance | Linode (`src/linode_wizard/create.rs`) |
| Multi-key / regional API | OVH (`src/ovh_wizard/client.rs`) |
| DNS/zones (not servers) | Cloudflare (`src/cloudflare_wizard/`) |
| Invoice PDF + line items | Hetzner (`hetzner_invoice_import`, `invoice_items`) |
| Minimal import-only provider | OVH (no create, no invoice API sync yet) |

---

## Common pitfalls

- **Wrong API region** — OVH/Hetzner/Linode have regional endpoints; store endpoint on the account row.
- **Unstable remote IDs** — always persist the provider's canonical id; never match servers by hostname alone.
- **Hand-editing `src/entities/*.rs`** — always change `generate_entities.py` and run `make generate`.
- **Missing `verify_schema.py`** — `make verify` fails until REFERENCE and sections match.
- **Account-level vs user-level tokens** — Cloudflare `cfat_` vs `cfut_`; document in token guide.
- **Forgetting changelist wiring** — wizard opens from Add button only after `section-changelist.tsx` branch exists.