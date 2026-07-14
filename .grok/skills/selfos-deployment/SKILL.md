---
name: selfos-deployment
description: >
  Implement SelfOS app deployment pipeline: Madmail/Bedrud provisioning on Linode,
  DNS setup, SSH install scripts, background jobs, and progress UI. Use when editing
  /deploy routes, deployment jobs, or install scripts.
  Triggers: /selfos-deployment, deploy, madmail, bedrud, deployment job, provision app.
---

# SelfOS Deployment

Full docs: `docs/deployment.md`.

End-to-end: create Linode (or reuse server) → optional Cloudflare DNS A record → SSH-install Madmail or Bedrud → verify running.

## Frontend routes

| Path | Page |
|------|------|
| `/deploy` | App picker (Madmail / Bedrud) |
| `/deploy/madmail` | Deploy form |
| `/deploy/bedrud` | Deploy form |
| `/deploy/jobs/{jobId}` | Live progress + logs |
| `/deploy/jobs/{jobId}/result` | Completion summary |

Components: `deployment-wizard-panel.tsx`, deploy form routes under `frontend/src/routes/deploy/`.

## API

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/v1/deployments` | Start deployment → `{ job_id }` |
| GET | `/api/v1/deployment-jobs/{job_id}` | Poll status + summary |
| DELETE | `/api/v1/deployments/{job_id}` | Cancel (if supported) |
| POST | `/api/v1/deployment-jobs/{job_id}/bedrud/update-release` | Update Bedrud from GitHub release (replace binary + restart) |
| POST | `/api/v1/deployment-jobs/{job_id}/bedrud/replace-binary` | Upload local binary/archive + restart |

Job statuses: `pending` → `running` → `completed` | `failed`

## Backend

| File | Role |
|------|------|
| `src/deployment/api.rs` | REST routes |
| `src/deployment/jobs.rs` | Job lifecycle |
| `src/deployment/runner.rs` | Main orchestration |
| `src/deployment/scripts.rs` | Remote install scripts |
| `src/deployment/releases.rs` | App release URLs |
| `src/deployment/verify.rs` | Post-install health check |
| `src/deployment/madmail_admin.rs` | Madmail-specific setup |
| `src/deployment/delete.rs` | Teardown |

Uses `src/background_jobs/` for persistence and `src/linode_wizard/` for server creation.

## Start deployment body (key fields)

| Field | Notes |
|-------|-------|
| `app` | `madmail` or `bedrud` |
| `linode_account_id`, `region`, `instance_type`, `label`, `image` | Linode create |
| `root_pass` | SSH during install (min 8 chars) |
| `use_domain`, `domain_id`, `dns_host`, `app_domain` | Optional DNS |
| `acme_email` | Let's Encrypt contact |
| `existing_server_id` | Skip Linode create |

## Job logs

Live log streaming via WebSocket: `/ws/job-logs/{job_id}` (`src/background_jobs/ws.rs`).

Frontend polls `GET /deployment-jobs/{job_id}` and subscribes to WS for live output.

## Verify

```bash
cargo test && cargo clippy -- -D warnings
cd frontend && bun run build
# Manual: /deploy → form → progress page → result
```