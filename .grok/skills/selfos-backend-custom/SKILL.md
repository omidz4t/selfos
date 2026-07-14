---
name: selfos-backend-custom
description: >
  Add custom Rust backend modules beyond generated CRUD: Axum routes, background jobs,
  WebSocket handlers, and AppState integration. Use when adding non-CRUD API endpoints,
  background jobs, or custom services outside src/entities/.
  Triggers: /selfos-backend-custom, custom API, background job, axum route, non-CRUD endpoint,
  add backend module.
---

# SelfOS Custom Backend Modules

Generated CRUD lives in `src/entities/` — **do not hand-edit**. Custom features are separate modules mounted in `src/app.rs`.

## Router assembly (`src/app.rs`)

```rust
.nest("/api/v1",
    background_jobs::api::routes()
        .merge(hetzner_wizard::api::routes())
        .merge(linode_wizard::api::routes())
        // ... provider wizards, deployment, entities, blobs, ssh, etc.
)
```

WebSockets at root: `/ws/ssh`, `/ws/ssh/{id}`, `/ws/job-logs/{job_id}`.

## Existing custom modules

| Module | Path prefix | Purpose |
|--------|-------------|---------|
| `src/ssh/` | `/api/v1/ssh-sessions`, `/ws/ssh` | Browser terminal |
| `src/server_introspect/` | `/api/v1/servers/{id}/introspect` | Server discovery |
| `src/background_jobs/` | `/api/v1/background-jobs` | Job store + WS logs |
| `src/deployment/` | `/api/v1/deployments` | App provisioning |
| `src/blobs/` | `/api/v1/blobs/upload` | File storage |
| `src/cloudflare_wizard/` | `/api/v1/cloudflare-accounts/wizard/*` | CF import |
| `src/linode_wizard/` | `/api/v1/linode-accounts/*` | Linode ops |
| `src/hetzner_wizard/` | `/api/v1/hetzner-accounts/*` | Hetzner ops |
| `src/ovh_wizard/` | `/api/v1/ovh-accounts/*` | OVH ops |
| `src/cloudflare_dns/` | `/api/v1/cloudflare-dns/*` | DNS operations |
| `src/provider_favicon/` | `/api/v1/provider-favicons/*` | Favicon fetch |
| `src/me_person/` | `/api/v1/me/person` | Current user person |
| `src/server_local_ssh/` | `/api/v1/servers/{id}/local-ssh` | Local SSH config |
| `src/server_delete_dns/` | `/api/v1/servers/{id}/delete-dns` | DNS cleanup |
| `src/account_project.rs` | — | Account-project linking helper |
| `src/ip_geolocation.rs` | — | Server geo lookup |
| `src/server_status.rs` | — | Server status checks |

Account delete modules: `src/{provider}_account_delete/`.

## Add a new custom module

1. Create `src/my_feature/mod.rs` + `api.rs` (+ service files)
2. Export in `src/lib.rs`: `pub mod my_feature;`
3. Add `.merge(my_feature::api::routes())` in `src/app.rs`
4. Add OpenAPI paths in `src/openapi.rs` if Swagger docs needed
5. Add tests in `tests/my_feature_test.rs`
6. Add frontend API wrapper in `frontend/src/lib/my-feature-api.ts`

## Background job pattern

1. Create job row via `background_jobs::store`
2. Spawn Tokio task with `AppState` clone
3. Update job status + message as steps progress
4. Stream logs via `background_jobs::logs` + WS `/ws/job-logs/{job_id}`
5. Expose typed poll endpoint (e.g. `/deployment-jobs/{id}`)

Reference: `src/deployment/jobs.rs`, `src/hetzner_wizard/jobs.rs`.

## Error handling

Use `crate::error::{AppError, AppResult}` — maps to JSON error responses.

## AppState (`src/state.rs`)

Shared pool, config, WebSocket connection counter. Clone for background tasks.

## Verify

```bash
cargo test && cargo clippy -- -D warnings
# Add integration test for new endpoints
```