# Background Jobs

**Last updated:** 2026-06-27

Persistent job tracking for long-running operations: deployments, provider sync/import, server introspect, and provisioning polls.

**Backend:** `src/background_jobs/`  
**Table:** `background_jobs` (not entity-generated)

See also: [api.md](./api.md#background-jobs), [schema.md](./schema.md), [deployment.md](./deployment.md).

## Job types

| `job_type` | Source module | Purpose |
|------------|---------------|---------|
| `deployment` | `src/deployment/` | Madmail/Bedrud/Relay install |
| `cloudflare_sync` | `src/cloudflare_wizard/` | Zone/DNS import |
| `porkbun_sync` | `src/porkbun_wizard/` | Domain/DNS import |
| `linode_sync` | `src/linode_wizard/` | Instance/invoice sync |
| `hetzner_sync` | `src/hetzner_wizard/` | Server/billing sync |
| `ovh_sync` | `src/ovh_wizard/` | VPS/dedicated sync |
| `azure_sync` | `src/azure_wizard/` | VM sync |
| `arvan_sync` | `src/arvan_wizard/` | Server/billing sync |
| `introspect` | `src/server_introspect/` | SSH server discovery |

Typed poll endpoints (`/deployment-jobs/{id}`, `/cloudflare-wizard-jobs/{id}`, etc.) filter by `job_type`. Use `/background-jobs/{id}` for any job.

## Database schema

| Column | Purpose |
|--------|---------|
| `id` | UUID primary key |
| `job_type` | Discriminator (see above) |
| `status` | `pending` \| `running` \| `completed` \| `failed` |
| `title` | Human label (`Deploy madmail`, `Sync Linode account`) |
| `message` | Current step or final message |
| `payload_json` | Request snapshot at job start |
| `summary_json` | Typed result on success |
| `log_temp_dir` / `log_archive_path` / `log_archive_blob` | Log capture (migration `014`) |
| `deleted_at` | Soft delete marker (migration `015`) |
| `started_at` / `finished_at` | Timestamps |

Migrations: `013_background_jobs.sql`, `014_background_job_logs.sql`, `015_background_jobs_deleted_at.sql`.

## API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/background-jobs?limit=50` | List recent jobs + `active_count` (max 200) |
| GET | `/api/v1/background-jobs/{job_id}` | Get any job |
| GET | `/api/v1/background-jobs/{job_id}/logs/download` | Download gzip log archive |

### WebSocket log stream

| Path | Description |
|------|-------------|
| `GET /ws/job-logs/{job_id}` | Live log stream |

Server messages:

| `type` | Payload |
|--------|---------|
| `history` | Buffered lines from job start |
| `line` | Single new log line |
| `finished` | Job completed (`status`, `summary`) |
| `error` | Job failed (`message`) |

## Backend files

| File | Role |
|------|------|
| `src/background_jobs/mod.rs` | Module exports |
| `src/background_jobs/api.rs` | REST routes |
| `src/background_jobs/store.rs` | SQLite job persistence |
| `src/background_jobs/logs.rs` | Log capture and archive |
| `src/background_jobs/ws.rs` | WebSocket log handler |

`AppState` holds in-memory job registries for active tasks. Jobs are persisted to SQLite for history and restart resilience.

## Frontend

| File | Role |
|------|------|
| `lib/background-jobs-api.ts` | List/detail/log download |
| `lib/job-logs-ws.ts` | WebSocket client |
| `hooks/jobs-context.tsx` | `JobsProvider` — polling + notifications |
| `components/job-log-viewer.tsx` | Live log display |
| `components/deployment-progress-page.tsx` | Deployment job UI |
| `routes/deploy/jobs.$jobId.tsx` | Job progress route |

The jobs context polls `/background-jobs` and surfaces completion toasts. Deployment and wizard flows navigate to typed progress pages that subscribe to `/ws/job-logs/{job_id}`.

## Typical flow

```
1. POST /{feature}          → { job_id, status: "pending" }
2. GET  /ws/job-logs/{id}   → subscribe to live output
3. GET  /background-jobs/{id} or typed endpoint → poll status
4. On completed: summary_json has typed result
```

## Verify

```bash
cargo test && cargo clippy -- -D warnings
# Manual: start a sync job, confirm WebSocket logs and final status
```