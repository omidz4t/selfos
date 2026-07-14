---
name: selfos-blobs
description: >
  Implement SelfOS blob/file storage: upload, download, dedup by SHA256, blob references,
  and UI upload/download components. Use when editing file uploads, blob manager, or
  blob-references linking files to entities.
  Triggers: /selfos-blobs, blob, file upload, blob reference, blob manager, download.
---

# SelfOS Blobs

Binary file storage with content-addressed dedup and entity linking via `blob-references`.

## Data model

| Table | Role |
|-------|------|
| `blobs` | Stored file metadata (path, filename, mime, size, sha256) |
| `blob_references` | Links blob to any entity (`referencer_type`, `referencer_id`) |

Sections: `blobs` (Blob Manager), `blob-references` (Relations group).

## Backend

| File | Role |
|------|------|
| `src/blobs/api.rs` | Upload + download routes |
| `src/blobs/store.rs` | Filesystem storage + dedup |
| `src/blobs/mod.rs` | Module exports |
| `src/entities/blob.rs` | Generated CRUD entity |
| `src/entities/blob_reference.rs` | Generated join entity |

### API (non-CRUD)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/v1/blobs/upload` | Multipart upload (`file` or `blob` field) |
| GET | `/api/v1/blobs/{id}/download` | Stream file with correct headers |

Upload response: `{ blob: Blob, created: bool }` — `created: false` if SHA256 dedup hit.

Standard CRUD on `/api/v1/blobs` and `/api/v1/blob-references` via generated entities.

Mounted in `src/app.rs`: `.merge(blobs::api::routes())`.

## Frontend

| File | Role |
|------|------|
| `lib/blob-upload-api.ts` | `uploadBlob()`, `blobDownloadUrl()` |
| `components/blob-upload-drop-zone.tsx` | Drag-and-drop upload |
| `components/blob-download-link.tsx` | Download link component |
| `entity-detail-views/blob-detail-page.tsx` | Custom blob detail page |
| `entity-property-value.tsx` | Blob field rendering (if applicable) |

Dispatch custom detail in `entity-detail-view.tsx` for `blobs` section.

## Upload flow

```typescript
const formData = new FormData()
formData.append('file', file, file.name)
await apiPostForm('/api/v1/blobs/upload', formData)
```

Download URL: `/api/v1/blobs/{id}/download`

## Link blob to entity

Create `blob-references` record with `blob_id`, `referencer_type`, `referencer_id`.

Add incoming relation in `entity-relations.ts` if parent detail page should list attached files.

## Verify

```bash
cargo test && cargo clippy -- -D warnings
cd frontend && bun run build
# Manual: upload file, download, create blob-reference
```