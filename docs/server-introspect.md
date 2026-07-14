# Server Introspect

Background SSH job that discovers server specs, systemd units, open ports, and writes results to the database.

**Last updated:** 2026-06-27

## User flow

1. Open server detail page (`/servers/{id}`)
2. Click **Sync from server**
3. Enter SSH password or private key (skipped for test docker — uses `root`/`root`)
4. Job runs in background; UI polls until complete
5. Server record + related tables updated

## API

| Method | Path | Body | Response |
|--------|------|------|----------|
| POST | `/api/v1/servers/{id}/introspect` | `{ password?, private_key? }` | `{ job_id, server_id, status: "pending" }` |
| GET | `/api/v1/introspect-jobs/{job_id}` | — | Job status + summary |

One of `password` or `private_key` is required (unless test server auto-fill).

### Job statuses

| Status | Meaning |
|--------|---------|
| `pending` | Queued |
| `running` | SSH connected, script executing |
| `completed` | Success — DB updated |
| `failed` | Error message in response |

## Backend

| File | Role |
|------|------|
| `src/server_introspect/api.rs` | REST routes |
| `src/server_introspect/jobs.rs` | In-memory job manager |
| `src/server_introspect/runner.rs` | SSH exec + parse + persist |
| `src/ssh/exec.rs` | One-shot SSH command helper |

### Remote script

Runs a shell script on the target via SSH that outputs structured key=value lines:

- `hostname`, `kernel`, `cpu_cores`, `ram_mb`, `storage_gb`
- `os_name`, `os_version`
- `===SYSTEMD===` section — unit list (up to 100)
- `===PORTS===` section — listening TCP ports (up to 50)

### Database updates (on success)

| Table | Action |
|-------|--------|
| `servers` | Update hostname, OS, CPU, RAM, storage, kernel |
| `server_systemd_units` | Delete all for server → re-insert discovered units |
| `server_services` | Delete `notes='discovered'` → insert port-based services |
| `server_activities` | Insert `introspect` activity with command output metadata |

Discovered services are named by port heuristic (e.g. `ssh (22)`, `http (80)`).

## Frontend

| File | Role |
|------|------|
| `hooks/use-server-introspect.ts` | Start job + poll loop |
| `lib/server-introspect-api.ts` | API wrappers |
| `components/server-introspect-dialog.tsx` | Credential dialog |
| `entity-detail-page.tsx` | "Sync from server" button |

Polling interval and timeout handled in `use-server-introspect.ts`. On completion, invalidates `['entity-detail', 'servers', recordId]`.

## SSH connection

Uses server record fields:

- `hostname` or `ipv4` as host
- `ssh_user` (default `root`)
- `ssh_port` (default `22`)

Credentials come from dialog (or hardcoded for test docker via `isTestDockerServer()`).

## Adding introspect fields

1. Extend remote script in `runner.rs` (`INTROSPECT_SCRIPT`)
2. Update `ParsedIntrospect` struct + parser
3. Update `persist_introspect()` SQL
4. Frontend detail page picks up new server fields automatically via `use-entity-detail`