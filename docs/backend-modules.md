# Backend Modules Reference

**Last updated:** 2026-07-13

Complete map of non-generated Rust modules in `src/`. Generated CRUD lives in `src/entities/` — see [generator.md](./generator.md).

Router assembly: `src/app.rs` → `build_app()`.

## Core infrastructure

| Module | Path | Purpose |
|--------|------|---------|
| `app` | `src/app.rs` | Axum router merge, CORS, tracing, Swagger UI |
| `config` | `src/config.rs` | Env-based configuration (`HOST` loopback default) |
| `db` | `src/db.rs` | SQLx pool creation |
| `state` | `src/state.rs` | `AppState` — pool, job stores, WS connection counter |
| `error` | `src/error.rs` | `AppError`, `AppResult`, HTTP error mapping |
| `api` | `src/api.rs` | Shared types (`HealthResponse`, `DeleteResponse`) |
| `openapi` | `src/openapi.rs` | utoipa OpenAPI document |
| `ids` | `src/ids.rs` | Prefixed entity id generation |
| `types` | `src/types.rs` | Shared domain types |
| `tui` | `src/tui/` | Optional ratatui dashboard when run on a TTY |
| `crypto_prices` | `src/crypto_prices.rs` | Shared crypto price helpers |
| `wallet_networks` | `src/wallet_networks.rs` | Supported public wallet networks |
| `payout_fields` / `subscription_fields` | `src/*.rs` | Shared finance field helpers |

## Generated entities

| Module | Path | Purpose |
|--------|------|---------|
| `entities` | `src/entities/` | **42** auto-generated CRUD modules + `mod.rs` router |

Each entity: struct, repository, handlers, OpenAPI annotations. **Never hand-edit.**

## Jobs & deployment

| Module | Routes | Purpose |
|--------|--------|---------|
| `background_jobs` | `/background-jobs`, `/ws/job-logs/{id}` | Job persistence, log capture, WS streaming |
| `deployment` | `/deployments`, `/deployment-jobs/{id}` | Madmail/Bedrud/Relay install pipeline |

Submodules: `deployment/runner.rs`, `scripts.rs`, `madmail_admin.rs`, `relay_registration.rs`, `verify.rs`, `delete.rs`.

See [background-jobs.md](./background-jobs.md), [deployment.md](./deployment.md).

## SSH & server discovery

| Module | Routes | Purpose |
|--------|--------|---------|
| `ssh` | `/ssh-sessions`, `/ws/ssh` | Session CRUD + WebSocket PTY |
| `server_introspect` | `/servers/{id}/introspect`, `/introspect-jobs/{id}` | SSH discovery jobs |
| `server_local_ssh` | `/servers/{id}/probe-local-ssh-key` | Test `~/.ssh` key |
| `server_delete_dns` | `/servers/{id}/delete-dns-*`, `delete-domain*` | Server-scoped DNS cleanup |
| `server_status` | (internal) | Status constants/types |

See [ssh.md](./ssh.md), [server-introspect.md](./server-introspect.md), [server-lifecycle.md](./server-lifecycle.md).

## Storage & admin

| Module | Routes | Purpose |
|--------|--------|---------|
| `blobs` | `/blobs/upload`, `/blobs/{id}/download` | Filesystem blob store + dedup |
| `database_admin` | `/database/info`, `/export`, `/import`, `/wipe` | SQLite backup/restore/wipe |
| `global_search` | `/search` | Cross-entity text search |
| `me_person` | `/me`, `/me/sync-local-keys`, `/me/generate-ssh-key` | User identity |
| `person_default_key` | `/people/{id}/default-key` | Default SSH key assignment |
| `provider_favicon` | `/providers/{id}/fetch-info`, `/websites/{id}/fetch-info` | Favicon/title scrape |
| `wallet_sync` | `/wallets/{id}/sync`, `/people/{id}/ensure-wallet` | Public-address history import |
| `exchange_rate_sync` | `/exchange-rates/sync-crypto` | Crypto USD rate refresh |

See [blobs.md](./blobs.md), [settings.md](./settings.md), [global-search.md](./global-search.md).

## Provider wizards (account import/sync)

| Module | Job poll endpoint | Auth |
|--------|-------------------|------|
| `cloudflare_wizard` | `/cloudflare-wizard-jobs/{id}` | API token or global key |
| `porkbun_wizard` | `/porkbun-wizard-jobs/{id}` | API key + secret |
| `linode_wizard` | `/linode-wizard-jobs/{id}` | Personal access token |
| `hetzner_wizard` | `/hetzner-wizard-jobs/{id}` | API token |
| `ovh_wizard` | `/ovh-wizard-jobs/{id}` | Three-key signature |
| `azure_wizard` | `/azure-wizard-jobs/{id}` | OAuth or service principal |
| `arvan_wizard` | `/arvan-wizard-jobs/{id}` | API key |

Each wizard typically contains: `api.rs`, `preview.rs`, `import.rs`, `sync.rs`, `client.rs`, job runner.

See [provider-wizards.md](./provider-wizards.md).

## Provider account delete

| Module | Pattern |
|--------|---------|
| `cloudflare_account_delete` | `GET delete-preview`, `POST delete-with-options` |
| `porkbun_account_delete` | same |
| `linode_account_delete` | same |
| `hetzner_account_delete` | same |
| `ovh_account_delete` | same |
| `azure_account_delete` | same |
| `arvan_account_delete` | same |

Query/body `cascade`: when `true`, delete linked servers; when `false`, unlink only.

## Live DNS managers

| Module | API prefix |
|--------|------------|
| `cloudflare_dns` | `/cloudflare-dns/` |
| `porkbun_dns` | `/porkbun-dns/` |
| `arvan_dns` | `/arvan-dns/` |

See [dns-manager.md](./dns-manager.md).

## Live instance/server managers

| Module | API prefix |
|--------|------------|
| `linode_manager` | `/linode-manager/` |
| `arvan_manager` | `/arvan-manager/` |

See [linode-manager.md](./linode-manager.md), [arvan-manager.md](./arvan-manager.md).

## Webhooks & misc

| Module | Routes | Purpose |
|--------|--------|---------|
| `porkbun_webhook` | `/porkbun/webhook/{account_id}`, webhook register/test | Inbound Porkbun events |
| `account_project` | (internal) | Link new servers to account's project |
| `dns_server_link` | (internal) | Match DNS A/AAAA to servers by IP |
| `ip_geolocation` | (internal) | IPv4 → lat/lon/country fill |
| `files` | (legacy/internal) | Historical files module path if present |

## Optional features

| Module | Feature flag | Purpose |
|--------|--------------|---------|
| `frontend` | `embed-frontend` | Serve built SPA as Axum fallback |

## Module dependency pattern

```
api.rs (routes)
  → service.rs / runner.rs (business logic)
    → client.rs (external HTTP APIs)
    → entities/*.rs (DB reads/writes)
    → background_jobs/ (job registration + logs)
```

## Adding a custom module

1. Create `src/my_module/mod.rs`, `api.rs`, service files
2. Add `pub mod my_module;` to `src/lib.rs`
3. `.merge(my_module::api::routes())` in `src/app.rs`
4. Add OpenAPI paths to `src/openapi.rs` if public
5. Document in [api.md](./api.md)

See [adding-a-provider.md](./adding-a-provider.md) for the full provider pattern.