# Blob Storage

**Last updated:** 2026-06-27

Binary file storage with SHA256 deduplication and polymorphic entity linking via `blob-references`.

**Backend:** `src/blobs/`  
**Sections:** `blobs` (Blob Manager), `blob-references` (Relations group)

See also: [api.md](./api.md#blobs), [schema.md](./schema.md).

## Data model

| Table | Role |
|-------|------|
| `blobs` | Stored file metadata (`storage_path`, `original_filename`, `mime_type`, `size_bytes`, `sha256`) |
| `blob_references` | Links blob to any entity (`reference_type`, `reference_id`, `role`) |

Files live on disk under `data/blobs/` (content-addressed by SHA256). Migration: `019_files.sql` (as `files`), renamed in `020_blobs.sql`.

`hetzner_invoices.blob_id` links imported PDF invoices to their stored blob.

## API

### Upload / download (custom)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/blobs/upload` | Multipart upload (`file` or `blob` field) |
| GET | `/api/v1/blobs/{id}/download` | Stream file with `Content-Type` and `Content-Disposition` |

Upload response:

```json
{
  "blob": { "id": "...", "original_filename": "invoice.pdf", "sha256": "...", ... },
  "created": true
}
```

`created: false` when an existing blob with the same SHA256 was reused (dedup).

### CRUD (generated)

Standard entity CRUD on `/api/v1/blobs` and `/api/v1/blob-references`.

## Backend files

| File | Role |
|------|------|
| `src/blobs/api.rs` | Upload + download routes |
| `src/blobs/store.rs` | Filesystem storage + dedup |
| `src/blobs/mod.rs` | Module exports |
| `src/entities/blob.rs` | Generated CRUD |
| `src/entities/blob_reference.rs` | Generated join entity |

Mounted in `src/app.rs`: `.merge(blobs::api::routes())`.

## Frontend

| File | Role |
|------|------|
| `lib/blob-upload-api.ts` | `uploadBlob()`, `blobDownloadUrl()` |
| `components/blob-upload-drop-zone.tsx` | Drag-and-drop upload |
| `components/blob-download-link.tsx` | Download link |
| `components/blob-add-modal.tsx` | Create blob from section list |
| `components/blob-section-cards.tsx` | Blob Manager cards |
| `entity-detail-views/blob-detail-page.tsx` | Custom blob detail page |
| `hooks/use-blob-reference-lookups.ts` | Resolve blob reference labels |

Dispatch custom detail in `entity-detail-view.tsx` for the `blobs` section.

## Upload flow

```typescript
const formData = new FormData()
formData.append('file', file, file.name)
const { blob, created } = await apiPostForm('/api/v1/blobs/upload', formData)
```

Download URL: `/api/v1/blobs/{id}/download`

## Link blob to entity

Create a `blob-references` record:

| Field | Value |
|-------|-------|
| `blob_id` | Target blob id |
| `reference_type` | Entity table name (e.g. `servers`) |
| `reference_id` | Entity id |
| `role` | Optional role label (default `attachment`) |

Add incoming relation in `entity-relations.ts` if a parent detail page should list attached files.

## Verify

```bash
cargo test && cargo clippy -- -D warnings
cd frontend && bun run build
# Manual: upload file, download, create blob-reference
```