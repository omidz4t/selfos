# SelfOS MCP Server

Model Context Protocol server exposing **all** SelfOS capabilities to agents (Claude, Cursor, Grok, …).

**Local machine only by default** — API URL must be loopback; HTTP MCP binds to `127.0.0.1`.

```
Agent  ──stdio or HTTP──▶  mcp/  ──HTTP──▶  selfos-backend 127.0.0.1:8070
```

## With `make dev` (recommended)

```bash
make deps
make dev
```

Starts:

| Service | Address |
|---------|---------|
| API | `http://127.0.0.1:8070` |
| Frontend | `http://localhost:8071` |
| **MCP HTTP** | `http://127.0.0.1:8072/mcp` |
| SSH test docker | `127.0.0.1:2222` |

Also writes client configs:

- `mcp/mcp.dev.json`
- `.cursor/mcp.json` (stdio spawn for Cursor)

```bash
make mcp            # print config + health probes
make mcp-http       # MCP HTTP alone
make dev-stop-all   # stops MCP :8072 too
```

## Requirements

- [Bun](https://bun.sh) ≥ 1.1
- Local SelfOS backend (`make dev` / `make run`)

## Install & run (manual)

```bash
cd mcp && bun install
# stdio (agent clients spawn this):
SELFOS_API_URL=http://127.0.0.1:8070 bun run start
# HTTP (same as make dev):
SELFOS_API_URL=http://127.0.0.1:8070 bun run start:http
```

### Environment

| Variable | Default | Meaning |
|----------|---------|---------|
| `SELFOS_API_URL` | `http://127.0.0.1:8070` | Backend URL (**loopback required**) |
| `BACKEND_PORT` | `8070` | Used when API URL unset |
| `MCP_PORT` | `8072` | Streamable HTTP port |
| `MCP_HOST` | `127.0.0.1` | HTTP bind (forced loopback when local-only) |
| `MCP_TRANSPORT` | `stdio` | `stdio` or `http` |
| `SELFOS_MCP_ALLOW_REMOTE` | `false` | Allow non-loopback API (off for make dev) |
| `SELFOS_MCP_ALLOW_WRITES` | `true` | create/update/sync |
| `SELFOS_MCP_ALLOW_DELETES` | `false` | delete tools + DELETE api_call |
| `SELFOS_MCP_ALLOW_DANGEROUS` | `false` | DB wipe/import, provider remote delete |

## Tool surface (~84 tools)

### Meta
| Tool | Purpose |
|------|---------|
| `health` | API + safety flags |
| `api_catalog` | All **130+** custom endpoints |
| `api_call` | **Escape hatch** — any method/path/body |

### Entity CRUD
`list_sections`, `search`, `list_records`, `get_record`, `create_record`, `update_record`, `delete_record`

### Finance
`sync_wallet`, `sync_person_wallets`, `sync_crypto_rates`, `wallet_summary`, `payout_summary`  
Entity CRUD includes **`payouts`** (people you pay: amount, frequency, payment_day, person/project).

### Me / keys
`me_get`, `me_sync_local_keys`, `me_generate_ssh_key`, `set_person_default_key`

### SSH
`list_ssh_sessions`, `get_ssh_session`, `create_ssh_session`, `rename_ssh_session`, `disconnect_ssh_session`  
`ssh_exec` — one-shot remote command (REST `/api/v1/ssh/exec`)  
`ssh_run` — create session + attach PTY WebSocket, collect output  
`ssh_session_io` — attach to existing session WS, send stdin, collect output  

### Job log streaming
`stream_job_logs` — WebSocket `/ws/job-logs/{id}` history + live lines until finished

### Servers
`server_introspect`, `get_introspect_job`, `server_probe_local_ssh`,  
`server_delete_dns_preview`, `server_delete_dns_records`,  
`server_delete_domain_preview`, `server_delete_domains`,  
`server_linode_action`, `server_hetzner_provision_sync`

### Jobs
`list_background_jobs`, `get_background_job`, `download_job_logs`

### Database
`database_info`, `database_export`, `database_import`, `database_wipe`

### Blobs
`blob_upload`, `blob_download`

### Deploy
`start_deployment`, `list_bedrud_releases`, `get_deployment_job`,  
`deployment_bedrud_list_users`, `deployment_bedrud_promote`,  
`deployment_bedrud_replace_binary`, `deployment_bedrud_config_load`,  
`deployment_bedrud_config_save`,  
`deployment_sync_madmail`, `deployment_sync_relay`, `deployment_set_relay`,  
`deployment_delete`, `deployment_shutdown`, `deployment_delete_dns_preview`

### Providers (all 7)
`provider_wizard_preview`, `provider_wizard_import`, `provider_sync`,  
`provider_wizard_job`, `provider_delete_preview`, `provider_delete`,  
`fetch_site_info`, `provider_create_options`, `provider_create_server`,  
`servers_wizard_preview`, `servers_wizard_import`,  
`linode_manager`, `arvan_manager`, `arvan_account_stats`,  
`hetzner_import_invoices`, `hetzner_sync_invoice_items`,  
`linode_sync_managed_keys`, `azure_oauth`, `porkbun_webhook`

### Live DNS (Cloudflare / Porkbun / Arvan)
`dns_list_domains`, `dns_list_records`, `dns_create_record`,  
`dns_update_record`, `dns_delete_record`

## Resources

| URI | Content |
|-----|---------|
| `selfos://sections` | Entity sections |
| `selfos://config` | API URL + flags |
| `selfos://api-catalog` | Full custom endpoint catalog |

## Client config

After `make dev` or `make mcp`, use the generated files:

- **Cursor:** `.cursor/mcp.json`
- **Generic:** `mcp/mcp.dev.json`

Or paste:

```json
{
  "mcpServers": {
    "selfos": {
      "command": "bun",
      "args": ["run", "/absolute/path/to/backend/mcp/src/index.ts"],
      "env": {
        "SELFOS_API_URL": "http://127.0.0.1:8070",
        "SELFOS_MCP_ALLOW_WRITES": "true",
        "SELFOS_MCP_ALLOW_DELETES": "false",
        "SELFOS_MCP_ALLOW_DANGEROUS": "false",
        "SELFOS_MCP_ALLOW_REMOTE": "false"
      }
    }
  }
}
```

HTTP clients can use `http://127.0.0.1:8072/mcp` while `make dev` is running.

```bash
make mcp-install
make mcp-test
make mcp-smoke
```

## Safety

- **No credentials in tool results.** Every JSON API response is deep-redacted before it leaves MCP: `api_key`, `api_token`, `api_secret`, `api_base_url`, `application_key`, `client_id` / `client_secret`, `consumer_key`, `private_key`, `password`, `key_value`, `totp_secret`, `refresh_token`, `raw_json`, and any field matching `*_token` / `*_secret` / `*_password` / `*_api_key` / etc.
- Nested objects and arrays are redacted recursively (list + get + wizard + `api_call` + managers).
- There is **no** opt-in to return secrets (including `raw_json`).
- Writes may still *send* credentials to the backend when creating/updating accounts; they are never returned.
- Database export dumps the full SQLite file (includes secrets) — requires `SELFOS_MCP_ALLOW_DANGEROUS=true` + `confirm: true`.
- Deletes / DB wipe require env flags + `confirm: true`.

## Layout

```
mcp/src/
  index.ts           # entry
  client.ts          # HTTP + multipart + binary
  catalog.ts         # 130+ custom endpoints
  tools.ts           # tool registration
  tools-helpers.ts
  sections.ts
  redact.ts
  config.ts
```
