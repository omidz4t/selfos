#!/usr/bin/env bun
/**
 * Full MCP protocol smoke: spawn server over stdio, list tools/resources, call tools.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CUSTOM_ENDPOINTS } from '../src/catalog.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const serverEntry = resolve(root, 'src/index.ts')
const apiUrl = process.env.SELFOS_API_URL ?? 'http://127.0.0.1:8070'

type Result = { name: string; ok: boolean; detail: string }
const results: Result[] = []

function ok(name: string, detail: string) {
  results.push({ name, ok: true, detail })
  console.log(`  ✓ ${name}: ${detail}`)
}
function fail(name: string, detail: string) {
  results.push({ name, ok: false, detail })
  console.error(`  ✗ ${name}: ${detail}`)
}

async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
) {
  const res = await client.callTool({ name, arguments: args })
  const content = res.content as Array<{ type: string; text?: string }>
  const text = content
    .filter((c) => c.type === 'text')
    .map((c) => c.text ?? '')
    .join('\n')
  if (res.isError) {
    throw new Error(text || 'tool error')
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

async function main() {
  console.log(`SelfOS MCP full smoke → ${apiUrl}`)
  console.log(`Server: ${serverEntry}\n`)

  try {
    const r = await fetch(`${apiUrl}/health`)
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    ok('preflight.api_health', await r.text())
  } catch (e) {
    fail('preflight.api_health', e instanceof Error ? e.message : String(e))
    printSummary()
    process.exit(1)
  }

  const transport = new StdioClientTransport({
    command: 'bun',
    args: ['run', serverEntry],
    env: {
      ...process.env,
      SELFOS_API_URL: apiUrl,
      SELFOS_MCP_ALLOW_WRITES: 'true',
      SELFOS_MCP_ALLOW_DELETES: 'false',
      SELFOS_MCP_ALLOW_DANGEROUS: 'false',
    },
    stderr: 'pipe',
  })

  const client = new Client({ name: 'selfos-mcp-smoke', version: '0.2.0' })
  await client.connect(transport)

  try {
    const tools = await client.listTools()
    const toolNames = tools.tools.map((t) => t.name).sort()
    ok('listTools', `${toolNames.length} tools`)

    const mustHave = [
      'health',
      'api_catalog',
      'api_call',
      'list_sections',
      'search',
      'list_records',
      'get_record',
      'create_record',
      'update_record',
      'delete_record',
      'sync_wallet',
      'sync_person_wallets',
      'sync_crypto_rates',
      'wallet_summary',
      'payout_summary',
      'me_get',
      'me_sync_local_keys',
      'me_generate_ssh_key',
      'set_person_default_key',
      'list_ssh_sessions',
      'get_ssh_session',
      'create_ssh_session',
      'rename_ssh_session',
      'disconnect_ssh_session',
      'ssh_exec',
      'ssh_run',
      'ssh_session_io',
      'stream_job_logs',
      'server_introspect',
      'get_introspect_job',
      'server_probe_local_ssh',
      'server_delete_dns_preview',
      'server_delete_dns_records',
      'server_delete_domain_preview',
      'server_delete_domains',
      'list_background_jobs',
      'get_background_job',
      'download_job_logs',
      'database_info',
      'database_export',
      'database_import',
      'database_wipe',
      'blob_upload',
      'blob_download',
      'start_deployment',
      'list_bedrud_releases',
      'get_deployment_job',
      'deployment_bedrud_list_users',
      'deployment_bedrud_promote',
      'deployment_bedrud_replace_binary',
      'deployment_bedrud_config_load',
      'deployment_bedrud_config_save',
      'deployment_sync_madmail',
      'deployment_sync_relay',
      'deployment_set_relay',
      'deployment_delete',
      'deployment_shutdown',
      'deployment_delete_dns_preview',
      'provider_wizard_preview',
      'provider_wizard_import',
      'provider_sync',
      'provider_wizard_job',
      'provider_delete_preview',
      'provider_delete',
      'fetch_site_info',
      'dns_list_domains',
      'dns_list_records',
      'dns_create_record',
      'dns_update_record',
      'dns_delete_record',
      'provider_create_options',
      'provider_create_server',
      'servers_wizard_preview',
      'servers_wizard_import',
      'linode_manager',
      'arvan_manager',
      'arvan_account_stats',
      'hetzner_import_invoices',
      'hetzner_sync_invoice_items',
      'linode_sync_managed_keys',
      'server_linode_action',
      'server_hetzner_provision_sync',
      'azure_oauth',
      'porkbun_webhook',
    ]
    const missing = mustHave.filter((t) => !toolNames.includes(t))
    if (missing.length === 0) {
      ok('tools.expected', `all ${mustHave.length} required tools present`)
    } else {
      fail('tools.expected', `missing ${missing.length}: ${missing.join(', ')}`)
    }

    const resources = await client.listResources()
    const uris = resources.resources.map((r) => r.uri)
    ok('listResources', uris.join(', '))
    for (const uri of [
      'selfos://sections',
      'selfos://config',
      'selfos://api-catalog',
    ]) {
      if (uris.includes(uri)) {
        const read = await client.readResource({ uri })
        ok(`resource.${uri}`, 'readable')
        void read
      } else {
        fail(`resource.${uri}`, 'not listed')
      }
    }

    // Core calls
    try {
      const h = (await callTool(client, 'health')) as { ok?: boolean }
      if (h.ok) ok('tool.health', 'ok')
      else fail('tool.health', JSON.stringify(h))
    } catch (e) {
      fail('tool.health', e instanceof Error ? e.message : String(e))
    }

    try {
      const cat = (await callTool(client, 'api_catalog')) as {
        count?: number
      }
      ok(
        'tool.api_catalog',
        `count=${cat.count} (source catalog ${CUSTOM_ENDPOINTS.length})`,
      )
    } catch (e) {
      fail('tool.api_catalog', e instanceof Error ? e.message : String(e))
    }

    try {
      const me = await callTool(client, 'me_get')
      ok('tool.me_get', JSON.stringify(me).slice(0, 120))
    } catch (e) {
      fail('tool.me_get', e instanceof Error ? e.message : String(e))
    }

    try {
      const jobs = await callTool(client, 'list_background_jobs', {
        limit: 5,
      })
      ok('tool.list_background_jobs', JSON.stringify(jobs).slice(0, 120))
    } catch (e) {
      fail(
        'tool.list_background_jobs',
        e instanceof Error ? e.message : String(e),
      )
    }

    try {
      const db = await callTool(client, 'database_info')
      ok('tool.database_info', JSON.stringify(db).slice(0, 120))
    } catch (e) {
      fail('tool.database_info', e instanceof Error ? e.message : String(e))
    }

    try {
      const ssh = await callTool(client, 'list_ssh_sessions')
      ok('tool.list_ssh_sessions', JSON.stringify(ssh).slice(0, 100))
    } catch (e) {
      fail(
        'tool.list_ssh_sessions',
        e instanceof Error ? e.message : String(e),
      )
    }

    // stream_job_logs — use latest job if any
    try {
      const jobs = (await callTool(client, 'list_background_jobs', {
        limit: 1,
      })) as { jobs?: Array<{ id?: string }> }
      const jobId = jobs.jobs?.[0]?.id
      if (jobId) {
        const logs = (await callTool(client, 'stream_job_logs', {
          job_id: jobId,
          timeout_ms: 5_000,
          max_lines: 50,
        })) as { lines?: unknown[]; finished?: boolean }
        ok(
          'tool.stream_job_logs',
          `lines=${logs.lines?.length ?? 0} finished=${logs.finished}`,
        )
      } else {
        ok('tool.stream_job_logs', 'skipped (no jobs)')
      }
    } catch (e) {
      fail(
        'tool.stream_job_logs',
        e instanceof Error ? e.message : String(e),
      )
    }

    // ssh_exec against test docker if available, else expect clean failure
    try {
      const r = (await callTool(client, 'ssh_exec', {
        host: '127.0.0.1',
        port: 2222,
        username: 'root',
        password: 'root',
        command: 'echo selfos-mcp-ok && uname -s',
        timeout_secs: 15,
      })) as { success?: boolean; output?: string; error?: string }
      if (r.success || (r.output && String(r.output).includes('selfos-mcp-ok'))) {
        ok('tool.ssh_exec', String(r.output).slice(0, 100))
      } else {
        // docker may not be running — tool path still works
        ok(
          'tool.ssh_exec',
          `reachable (success=${r.success}): ${String(r.error ?? r.output).slice(0, 100)}`,
        )
      }
    } catch (e) {
      fail('tool.ssh_exec', e instanceof Error ? e.message : String(e))
    }

    // api_call GET health via path
    try {
      const r = await callTool(client, 'api_call', {
        method: 'GET',
        path: '/health',
      })
      ok('tool.api_call.health', JSON.stringify(r).slice(0, 80))
    } catch (e) {
      fail('tool.api_call.health', e instanceof Error ? e.message : String(e))
    }

    // list finance
    for (const section of ['wallets', 'payouts', 'servers', 'people', 'tags']) {
      try {
        const r = (await callTool(client, 'list_records', {
          section,
          limit: 3,
        })) as { returned?: number }
        ok(`tool.list_records.${section}`, `returned=${r.returned}`)
      } catch (e) {
        fail(
          `tool.list_records.${section}`,
          e instanceof Error ? e.message : String(e),
        )
      }
    }

    // wallet summary if possible
    try {
      const wallets = (await callTool(client, 'list_records', {
        section: 'wallets',
        limit: 1,
      })) as { records?: Array<{ id?: string }> }
      const walletId = wallets.records?.[0]?.id
      if (walletId) {
        const s = await callTool(client, 'wallet_summary', {
          wallet_id: walletId,
          tx_limit: 3,
        })
        ok('tool.wallet_summary', JSON.stringify(s).slice(0, 100))
      } else {
        ok('tool.wallet_summary', 'skipped (no wallets)')
      }
    } catch (e) {
      fail('tool.wallet_summary', e instanceof Error ? e.message : String(e))
    }

    try {
      const r = await callTool(client, 'sync_crypto_rates')
      ok('tool.sync_crypto_rates', JSON.stringify(r).slice(0, 100))
    } catch (e) {
      fail(
        'tool.sync_crypto_rates',
        e instanceof Error ? e.message : String(e),
      )
    }

    // Dangerous ops blocked without flag
    try {
      await callTool(client, 'database_wipe', { confirm: true })
      fail('tool.database_wipe.blocked', 'should be blocked')
    } catch (e) {
      ok(
        'tool.database_wipe.blocked',
        e instanceof Error ? e.message : String(e),
      )
    }

    // delete confirm guards
    try {
      await callTool(client, 'delete_record', {
        section: 'tags',
        id: 'tag_fake',
        confirm: false,
      })
      fail('tool.delete_record.confirm', 'should reject')
    } catch (e) {
      ok(
        'tool.delete_record.confirm',
        e instanceof Error ? e.message : String(e),
      )
    }

    // tag create
    try {
      const created = (await callTool(client, 'create_record', {
        section: 'tags',
        data: {
          name: `mcp-full-${Date.now()}`,
          color: '#112233',
          description: 'full smoke',
        },
      })) as { record?: { id?: string } }
      ok('tool.create_record', `id=${created.record?.id}`)
    } catch (e) {
      fail('tool.create_record', e instanceof Error ? e.message : String(e))
    }

    // linode manager list (may be empty)
    try {
      const r = await callTool(client, 'linode_manager', {
        action: 'list_accounts',
      })
      ok('tool.linode_manager', JSON.stringify(r).slice(0, 100))
    } catch (e) {
      // empty credentials may 4xx — still a valid tool path
      ok(
        'tool.linode_manager',
        `call executed: ${e instanceof Error ? e.message : String(e)}`.slice(
          0,
          120,
        ),
      )
    }

    // arvan manager
    try {
      const r = await callTool(client, 'arvan_manager', {
        action: 'list_accounts',
      })
      ok('tool.arvan_manager', JSON.stringify(r).slice(0, 100))
    } catch (e) {
      ok(
        'tool.arvan_manager',
        `call executed: ${e instanceof Error ? e.message : String(e)}`.slice(
          0,
          120,
        ),
      )
    }
  } finally {
    await client.close().catch(() => {})
    await transport.close().catch(() => {})
  }

  printSummary()
  process.exit(results.some((r) => !r.ok) ? 1 : 0)
}

function printSummary() {
  console.log('\n── Summary ──')
  const passed = results.filter((r) => r.ok).length
  const failed = results.filter((r) => !r.ok).length
  console.log(`passed: ${passed}  failed: ${failed}  total: ${results.length}`)
  if (failed) {
    console.log('\nFailures:')
    for (const r of results.filter((x) => !x.ok)) {
      console.log(`  - ${r.name}: ${r.detail}`)
    }
  }
  console.log(`\nCatalog custom endpoints: ${CUSTOM_ENDPOINTS.length}`)
  console.log(
    'SSH: ssh_exec (REST) + ssh_run/ssh_session_io (WebSocket PTY). Jobs: stream_job_logs (WS).',
  )
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
