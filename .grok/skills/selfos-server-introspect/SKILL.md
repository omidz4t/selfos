---
name: selfos-server-introspect
description: >
  Implement SelfOS server introspect: background SSH discovery job, credential dialog,
  polling, and DB updates for specs, systemd units, and ports. Use when editing
  "Sync from server", introspect jobs, or server discovery.
  Triggers: /selfos-server-introspect, introspect, sync from server, server discovery,
  systemd units, discovered services.
---

# SelfOS Server Introspect

Full docs: `docs/server-introspect.md`.

## User flow

1. Open `/servers/{id}` detail page
2. Click **Sync from server**
3. Enter SSH password or private key (test docker auto-fills `root`/`root`)
4. Background job runs; UI polls until complete
5. Server record + related tables updated

## API

| Method | Path | Body |
|--------|------|------|
| POST | `/api/v1/servers/{id}/introspect` | `{ password?, private_key? }` |
| GET | `/api/v1/introspect-jobs/{job_id}` | — |

Job statuses: `pending` → `running` → `completed` | `failed`

## Backend

| File | Role |
|------|------|
| `src/server_introspect/api.rs` | REST routes |
| `src/server_introspect/jobs.rs` | In-memory job manager |
| `src/server_introspect/runner.rs` | SSH exec + parse + persist |
| `src/ssh/exec.rs` | One-shot SSH helper (shared with SSH module) |

Remote script outputs key=value lines: hostname, kernel, CPU, RAM, storage, OS, plus `===SYSTEMD===` and `===PORTS===` sections.

### DB updates on success

| Table | Action |
|-------|--------|
| `servers` | Update hostname, OS, CPU, RAM, storage, kernel |
| `server_systemd_units` | Delete all → re-insert discovered |
| `server_services` | Delete `notes='discovered'` → insert port services |
| `server_activities` | Insert `introspect` activity |

## Frontend

| File | Role |
|------|------|
| `hooks/use-server-introspect.ts` | Start job + poll loop |
| `lib/server-introspect-api.ts` | API wrappers |
| `components/server-introspect-dialog.tsx` | Credential dialog |
| `entity-detail-page.tsx` | "Sync from server" button (servers only) |

On completion: invalidate `['entity-detail', 'servers', recordId]`.

## SSH connection

Uses server record: `hostname` or `ipv4`, `ssh_user` (default `root`), `ssh_port` (default `22`).

Test server: `make ssh-test` (docker `:2222`, root/root).

## Verify

```bash
make ssh-test
cargo test && cargo clippy -- -D warnings
cd frontend && bun run build
# Manual: /servers/{id} → Sync from server
```