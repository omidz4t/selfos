# Deployment

**Last updated:** 2026-07-13

End-to-end provisioning: create a Linode (or reuse an existing server), optionally create a Cloudflare DNS A record, SSH-install **Madmail**, **Bedrud**, or **Chatmail Relay**, and verify the app is running. Progress is tracked as a `deployment` background job with live log streaming.

Examples use documentation IPs (e.g. `203.0.113.0/24`) only — never paste real server credentials or production hostnames into this guide.

**Backend:** `src/deployment/`  
**Frontend:** `/deploy`, `/deploy/{madmail|bedrud|relay}`, `/deploy/jobs/{jobId}`, `/deploy/jobs/{jobId}/result`, `/deploy/services/{jobId}`

---

## Frontend routes

| Path | Page | Purpose |
|------|------|---------|
| `/deploy` | App picker | Choose Madmail, Bedrud, or Relay (225×180 cards) |
| `/deploy/madmail` | Deploy form | Single-page server + domain/TLS config |
| `/deploy/bedrud` | Deploy form | Same layout for Bedrud |
| `/deploy/relay` | Deploy form | Chatmail relay (cmdeploy on Debian 12) |
| `/deploy/services/` | Services list | Deployed services index |
| `/deploy/services/{jobId}` | Service detail | Madmail stats, relay registration |
| `/deploy/jobs/{jobId}` | **Progress** | Live logs, status polling, current step message |
| `/deploy/jobs/{jobId}/result` | **Result** | Summary after completion (server, URL, DNS) |

On **Deploy**, the form calls `POST /api/v1/deployments` and navigates to the progress page.

---

## SelfOS REST API

Base (with `make dev`): `http://127.0.0.1:8070/api/v1`

### Start deployment

```
POST /deployments
```

**Request body** (`StartDeploymentRequest`):

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `app` | string | yes | `madmail`, `bedrud`, or `relay` |
| `linode_account_id` | string | yes* | SelfOS `linode_accounts.id` |
| `region` | string | yes* | Linode region slug |
| `instance_type` | string | yes* | Linode plan id |
| `label` | string | yes* | Linode instance label |
| `image` | string | yes* | Linode image id (e.g. `linode/debian12`) |
| `root_pass` | string | yes | Min 8 chars; used for SSH during install |
| `authorized_ssh_key_ids` | number[] | no | Linode account SSH key ids |
| `tags` | string[] | no | Linode tags |
| `use_domain` | boolean | no | Default `false` |
| `domain_id` | string | if `use_domain` | SelfOS `domains.id` (Cloudflare-linked) |
| `dns_host` | string | no | DNS host label (`@`, `mail`, `meet`, …) |
| `app_domain` | string | if `use_domain` | FQDN served by the app |
| `acme_email` | string | yes | Let's Encrypt contact email |
| `lang` | string | no | Madmail only; default `en` |
| `existing_server_id` | string | no | Skip Linode create; deploy on existing server |

\*Not required when `existing_server_id` is set.

**Response:**

```json
{ "job_id": "uuid", "status": "pending" }
```

Creates a `background_jobs` row (`job_type = "deployment"`) and spawns `run_deployment_job` on a Tokio task.

### Poll deployment job (typed)

```
GET /deployment-jobs/{job_id}
```

Returns `404` if the id is missing or `job_type !== "deployment"`.

**Response:**

```json
{
  "id": "uuid",
  "status": "pending | running | completed | failed",
  "message": "current step text",
  "summary": {
    "app": "madmail",
    "server_id": "…",
    "server_label": "madmail",
    "ipv4": "203.0.113.10",
    "app_domain": "mail.example.com",
    "dns_record_created": true
  },
  "started_at": "…",
  "finished_at": "…"
}
```

`summary` is populated only on `completed`.

### Background jobs (generic)

Deployments share the background-jobs store with Linode sync, Cloudflare sync, introspect, etc.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/background-jobs?limit=50` | Recent jobs + `active_count` |
| GET | `/background-jobs/{job_id}` | Single job (any `job_type`) |
| GET | `/background-jobs/{job_id}/logs/download` | Gzip log archive (when finished) |

### Live job logs (WebSocket)

```
WS /ws/job-logs/{job_id}
```

Message types: `history`, `line`, `finished`, `error`. See `src/background_jobs/protocol.rs`.

---

## Frontend API calls (deploy form)

The deploy form loads wizard data before starting a job:

| Call | Purpose |
|------|---------|
| `GET /api/v1/linode-accounts` | Account picker |
| `GET /api/v1/cloudflare-accounts` | Bedrud domain filter |
| `GET /api/v1/linode-accounts/{id}/create/regions` | Region list |
| `GET /api/v1/linode-accounts/{id}/create/types?region=…` | Plans |
| `GET /api/v1/linode-accounts/{id}/create/images` | OS images |
| `GET /api/v1/linode-accounts/{id}/create/ssh-keys` | SSH keys |
| `GET /api/v1/cloudflare-dns/domains` | Managed domains (when domain enabled) |
| `POST /api/v1/deployments` | Start job |

Progress/result pages:

| Call | Purpose |
|------|---------|
| `GET /api/v1/background-jobs/{job_id}` | Status + summary |
| `WS /ws/job-logs/{job_id}` | Live logs (progress page) |

---

## External API calls (backend runner)

All outbound calls made during `run_deployment_job` (`src/deployment/runner.rs`).

### Linode API (`https://api.linode.com/v4`)

Auth: API token from `linode_accounts` (via `resolve_auth`).

| When | Method | Endpoint | Purpose |
|------|--------|----------|---------|
| New server | POST | `/linode/instances` | Create instance (`create_instance`) |
| New server | GET | `/profile/sshkeys` | Resolve authorized key fingerprints |
| Provision poll | GET | `/linode/instances/{id}` | Poll until booted + IPv4 (`sync_server_provision_status`) |

After create, the runner also writes/updates the SelfOS `servers` row (local SQLite only).

### Cloudflare API (`https://api.cloudflare.com/client/v4`)

Auth: API token or Global API Key from `cloudflare_accounts`.

| When | Method | Endpoint | Purpose |
|------|--------|----------|---------|
| `use_domain` | POST | `/zones/{zone_id}/dns_records` | Create A record → server IPv4 |

Also inserts a matching `dns_records` row in SQLite (`create_live_record_for_server`).

Duplicate-record errors are treated as success (record already exists).

### GitHub API (Bedrud only)

| When | Method | URL | Purpose |
|------|--------|-----|---------|
| Before install | GET | `https://api.github.com/repos/themadorg/bedrud/releases?per_page=30` | Find `bedrud_linux_{arch}.tar.xz` asset URL |

Implemented in `src/deployment/releases.rs`. Scans recent releases (not `/latest`) because server tarballs are not always on the latest tag.

### SSH on target server

Auth: root + `root_pass` from the deploy request.

| Step | Command | Timeout |
|------|---------|---------|
| SSH probe | `echo selfos-ssh-ready` | 30s (repeat up to 36×) |
| Arch detect (Bedrud) | `uname -m` | 30s |
| Install | Generated bash script (see below) | 900s |
| Verify Madmail | `systemctl is-active --quiet madmail` | 120s |
| Verify Bedrud (IP) | `systemctl is-active --quiet bedrud` | 120s |
| Verify Bedrud (domain) | `systemctl … bedrud && systemctl … livekit && curl -sfk https://{domain}/` | 120s |

Install scripts (`src/deployment/scripts.rs`) download binaries over HTTPS from the server:

| App | Download |
|-----|----------|
| Madmail | `https://github.com/themadorg/madmail/releases/latest/download/madmail-linux-{arch}` |
| Bedrud | Resolved GitHub release asset URL (see above) |

### Local DNS check

| When | Command | Purpose |
|------|---------|---------|
| `use_domain` | `dig +short A {app_domain}` | Wait until A record resolves to server IPv4 (up to 12 attempts) |

Runs on the SelfOS backend host (not over SSH).

---

## Deployment pipeline

```mermaid
sequenceDiagram
    participant UI as Admin UI
    participant API as SelfOS API
    participant DB as SQLite
    participant Linode as Linode API
    participant CF as Cloudflare API
    participant GH as GitHub API
    participant VM as New server

    UI->>API: POST /deployments
    API->>DB: INSERT background_jobs
    API-->>UI: job_id
    API->>Linode: POST /linode/instances
    Linode-->>API: instance id
    API->>DB: INSERT/UPDATE servers
    loop Provision poll
        API->>Linode: GET /linode/instances/{id}
    end
    opt use_domain
        API->>CF: POST /zones/{id}/dns_records
        API->>DB: INSERT dns_records
        API->>API: dig A app_domain
    end
    opt Bedrud
        API->>GH: GET releases
    end
    API->>VM: SSH install script
    VM->>GH: curl madmail/bedrud binary
    API->>VM: SSH verify systemctl/curl
    API->>DB: UPDATE job completed + summary_json
    UI->>API: GET /background-jobs/{id}
```

### Step messages (typical)

1. Creating Linode instance…
2. Waiting for Linode to boot… (n/80)
3. Creating DNS A record … (optional)
4. Waiting for DNS propagation… (optional)
5. Waiting for SSH… (n/36)
6. Installing application on server…
7. Verifying application is running…

---

## Database

Deployments do not have a dedicated table. State lives in **`background_jobs`** (migrations `013`, `014`).

### `background_jobs`

| Column | Type | Description |
|--------|------|-------------|
| `id` | TEXT PK | UUID |
| `job_type` | TEXT | `"deployment"` for deploy jobs |
| `status` | TEXT | `pending` \| `running` \| `completed` \| `failed` |
| `title` | TEXT | e.g. `Deploy madmail` |
| `message` | TEXT | Current step / final message |
| `payload_json` | TEXT | JSON snapshot of request metadata at start |
| `summary_json` | TEXT | JSON `DeploymentJobSummary` on success |
| `started_at` | TEXT | ISO datetime |
| `finished_at` | TEXT | Set on terminal status |
| `created_at` | TEXT | |
| `updated_at` | TEXT | |
| `log_temp_dir` | TEXT | Temp log dir while running |
| `log_archive_path` | TEXT | Optional filesystem archive |
| `log_archive_blob` | BLOB | Optional inline gzip archive |

**Indexes:** `status`, `created_at DESC`, `job_type`.

### `payload_json` (deployment)

Written at job creation:

```json
{
  "app": "madmail",
  "label": "madmail",
  "region": "eu-central",
  "instance_type": "g6-nanode-1",
  "use_domain": true,
  "app_domain": "mail.example.com",
  "linode_account_id": "…"
}
```

### `summary_json` (deployment, on success)

```json
{
  "app": "madmail",
  "server_id": "uuid",
  "server_label": "madmail",
  "ipv4": "203.0.113.10",
  "app_domain": "mail.example.com",
  "dns_record_created": true
}
```

### Related entity tables (side effects)

| Table | When |
|-------|------|
| `servers` | New Linode instance synced/created |
| `dns_records` | Cloudflare A record mirrored locally |

---

## Code map

| Area | Path |
|------|------|
| HTTP routes | `src/deployment/api.rs` |
| Job runner | `src/deployment/runner.rs` |
| Install scripts | `src/deployment/scripts.rs` |
| Bedrud release resolver | `src/deployment/releases.rs` |
| Bedrud admin (users, config, replace, update-release) | `src/deployment/bedrud_admin.rs` |
| Post-install verify | `src/deployment/verify.rs` |
| Job DTO mapping | `src/deployment/jobs.rs` |
| Background job store | `src/background_jobs/store.rs` |
| Linode create/poll | `src/linode_wizard/create.rs`, `provision_sync.rs` |
| Cloudflare DNS | `src/cloudflare_dns/service.rs` |
| Frontend form | `frontend/src/components/deployment-full-page.tsx` |
| Progress page | `frontend/src/components/deployment-progress-page.tsx` |
| Result page | `frontend/src/components/deployment-result-page.tsx` |
| Service detail (actions) | `frontend/src/components/deployment-service-detail-page.tsx` |
| API client | `frontend/src/lib/deployment-api.ts` |

### Bedrud service actions (`/deploy/services/{jobId}`)

| Action | API | Behavior |
|--------|-----|----------|
| **Update version** | `POST /deployment-jobs/{job_id}/bedrud/update-release` | Pick GitHub release tag → detect arch over SSH → download `bedrud_linux_{arch}.tar.xz` → install binary → restart `bedrud` |
| **Upload binary** | `POST /deployment-jobs/{job_id}/bedrud/replace-binary` | Multipart local binary or `.tar.xz` → SCP → same install/restart path |
| Users & admins | `…/bedrud/users`, `…/bedrud/promote` | List / promote via SSH CLI |
| Edit config | `…/bedrud/config/load`, `…/bedrud/config/save` | Edit `/etc/bedrud/config.yaml` and optional restart |

---

## Supported apps

| App | Install | TLS |
|-----|---------|-----|
| **madmail** | `madmail install --simple` | Domain or IP cert (`--auto-ip-cert`) |
| **bedrud** | `bedrud install --tls` | Domain or IP; enables LiveKit unit when domain |

---

## Testing

```bash
cargo test deployment
make dev   # start deploy from /deploy/madmail
```

Bedrud release resolver hits GitHub in `releases::tests::resolves_bedrud_linux_amd64_asset` (network).