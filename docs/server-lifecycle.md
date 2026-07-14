# Server Lifecycle

**Last updated:** 2026-06-27

End-to-end server operations: import, provision, sync, introspect, SSH access, shutdown, and delete — across manual servers and cloud providers.

See also: [provider-wizards.md](./provider-wizards.md), [server-introspect.md](./server-introspect.md), [ssh.md](./ssh.md), [linode-manager.md](./linode-manager.md).

## Server sources

| Source | How created | Remote id column |
|--------|-------------|------------------|
| Manual CRUD | `AddModal` on servers section | — |
| Linode wizard | Account import or server import | `linode_instance_id` |
| Hetzner wizard | Account import or server import | `hetzner_server_id` |
| OVH wizard | Account import or server import | `ovh_server_id` |
| Azure wizard | Account import or VM import | `azure_vm_id` |
| Arvan wizard | Account import or server import | `arvan_server_id` |
| Linode/Hetzner create | Provision wizard | respective `*_server_id` |
| Deployment | `POST /deployments` | `linode_instance_id` after provision |

## Provision (create new)

### Linode

1. `GET /linode-accounts/{id}/create/regions|types|images|ssh-keys`
2. `POST /linode-accounts/{id}/create/instance` → creates `servers` row + starts Linode API order
3. `POST /servers/{id}/linode-provision-sync` → poll until IPv4 ready, fill geolocation

**Frontend:** `hetzner-create-server-wizard.tsx`, `linode-create-server-panel.tsx`

### Hetzner

Same pattern with `/hetzner-accounts/{id}/create/server` and `hetzner-provision-sync`.

**Frontend:** `hetzner-create-server-wizard.tsx`, `hetzner-create-server-panel.tsx`

## Import (existing remote)

| Provider | Preview | Import |
|----------|---------|--------|
| Linode | `POST /servers/wizard/linode/preview` | `POST /servers/wizard/linode/import` |
| Hetzner | `POST /servers/wizard/hetzner/preview` | `POST /servers/wizard/hetzner/import` |
| OVH | `POST /servers/wizard/ovh/preview` | `POST /servers/wizard/ovh/import` |
| Azure | `POST /servers/wizard/azure/preview` | `POST /servers/wizard/azure/import` |
| Arvan | `POST /servers/wizard/arvan/preview` | `POST /servers/wizard/arvan/import` |

Poll `/{provider}-wizard-jobs/{job_id}` until complete.

## Account sync

`POST /{provider}-accounts/{id}/sync` re-fetches remote inventory and upserts `servers` rows. Also runs DNS IP linking (`dns_server_link.rs`) and geolocation fill (`ip_geolocation.rs`).

## Introspect (SSH discovery)

`POST /api/v1/servers/{id}/introspect` with SSH credentials.

Updates:
- `servers` — hostname, specs, OS
- `server_systemd_units` — running units
- `server_services` — discovered services (`notes=discovered`)
- `server_activities` — audit log entry

See [server-introspect.md](./server-introspect.md).

## SSH access

| Method | Path | Purpose |
|--------|------|---------|
| Browser terminal | `/ssh` + WebSocket | Persistent tabs |
| Quick connect | Server detail → SSH button | `use-open-ssh-session.ts` |
| Local key probe | `POST /servers/{id}/probe-local-ssh-key` | Test `~/.ssh` key |
| Server access records | `server-access` CRUD | Per-person grants |

Credentials: `server-access` rows, person keys, or dialog prompt.

## Shutdown

| Provider | Endpoint |
|----------|----------|
| Linode | `POST /servers/{id}/linode-shutdown` |
| Deployment | `POST /deployment-jobs/{id}/shutdown` |

Graceful shutdown via provider API or SSH script.

## Delete

### Remote delete (Linode)

1. `POST /servers/{id}/linode-delete` — start Linode API delete
2. `POST /servers/{id}/linode-delete-sync` — poll completion
3. Optionally remove SelfOS `servers` row

**Linode Manager:** `POST /linode-manager/.../instances/{id}/delete`

### DNS/domain cleanup

Before deleting a server, preview impact:

| Endpoint | Shows |
|----------|-------|
| `GET /servers/{id}/delete-dns-preview` | DNS records pointing at server IP |
| `GET /servers/{id}/delete-domain-preview` | Domains linked to server |
| `POST /servers/{id}/delete-dns-records` | Execute DNS cleanup |
| `POST /servers/{id}/delete-domains` | Execute domain cleanup |

**Frontend:** `server-delete-dialog.tsx`, `server-delete-dns-api.ts`

### Manual delete

`DELETE /api/v1/servers/{id}` — removes DB record only (no remote API call).

## Server status

Migration `010_server_status.sql` defines lifecycle status on `servers.status`:

| Status | Meaning |
|--------|---------|
| `active` | Running / in use |
| `provisioning` | Being created at provider |
| `stopped` | Powered off |
| `decommissioned` | Retired, kept for history |

## People & key access

| Section | Purpose |
|---------|---------|
| `person-keys` | SSH/GPG keys per person |
| `person-key-access` | Share keys between people |
| `server-access` | Per-person server login grants |

`use-server-people-access-sync.ts` syncs access records from server introspect or wizard import.

## Deployment-created servers

`POST /deployments` may create a new Linode or use `existing_server_id`. On completion, `summary_json` includes server id, IPv4, domain, and job id for service tracking.

See [deployment.md](./deployment.md).

## Verify checklist

```bash
make dev
# 1. Import Linode account → confirm servers appear
# 2. Create server via Hetzner wizard → poll provision
# 3. Introspect server → confirm systemd units
# 4. Open SSH tab → connect
# 5. Delete-dns-preview → confirm no unexpected domains
```