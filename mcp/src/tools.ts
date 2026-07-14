import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { SelfosClient } from './client.ts'
import { CUSTOM_ENDPOINTS, catalogByGroup, fillPath } from './catalog.ts'
import { SECTIONS, sectionIds } from './sections.ts'
import {
  PROVIDERS,
  buildUsdPriceMap,
  dnsProviderPrefix,
  errorResult,
  matchFilter,
  monthlyPayoutUsd,
  parseAmount,
  parseOptionalNumber,
  providerAccountPath,
  summarizeRecord,
  text,
} from './tools-helpers.ts'
import { sshRunViaSession, sshSessionIo, streamJobLogs } from './ws.ts'

export function registerTools(server: McpServer, client: SelfosClient) {
  // ─── Meta / escape hatch ───────────────────────────────────────────
  server.registerTool(
    'health',
    {
      description: 'Check SelfOS API health and MCP safety flags.',
      inputSchema: {},
    },
    async () => {
      try {
        const result = await client.health()
        return text({
          ok: true,
          api_url: client.apiUrl,
          allow_writes: client.allowWrites,
          allow_deletes: client.allowDeletes,
          allow_dangerous: client.allowDangerous,
          health: result,
        })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'api_catalog',
    {
      description:
        'List all SelfOS custom API endpoints (non-CRUD). Use with api_call. Filter by group.',
      inputSchema: {
        group: z
          .string()
          .optional()
          .describe(
            'Optional group: Core, Finance, SSH, Servers, Jobs, Database, Blobs, Deploy, Cloudflare, …',
          ),
      },
    },
    async ({ group }) => {
      const byGroup = catalogByGroup()
      if (group) {
        const key = Object.keys(byGroup).find(
          (g) => g.toLowerCase() === group.trim().toLowerCase(),
        )
        return text({
          group: key ?? group,
          endpoints: key ? byGroup[key] : [],
          groups: Object.keys(byGroup),
        })
      }
      return text({
        count: CUSTOM_ENDPOINTS.length,
        groups: Object.keys(byGroup),
        endpoints: CUSTOM_ENDPOINTS,
      })
    },
  )

  server.registerTool(
    'api_call',
    {
      description: `Call any SelfOS HTTP API path. Prefer named tools when available. Path may be absolute (/api/v1/...) or relative (servers/x/introspect). Methods: GET/POST/PUT/PATCH/DELETE. Writes require SELFOS_MCP_ALLOW_WRITES; deletes require ALLOW_DELETES; DB wipe/import require ALLOW_DANGEROUS. For binary downloads set binary=true and optionally save_to. Catalog has ${CUSTOM_ENDPOINTS.length} custom endpoints plus entity CRUD under /api/v1/{section}.`,
      inputSchema: {
        method: z
          .enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
          .describe('HTTP method'),
        path: z
          .string()
          .describe(
            'API path, e.g. /api/v1/servers/srv_x/introspect or background-jobs',
          ),
        query: z
          .record(z.union([z.string(), z.number(), z.boolean()]))
          .optional()
          .describe('Query string params'),
        body: z
          .record(z.unknown())
          .optional()
          .describe('JSON body for POST/PUT/PATCH'),
        path_params: z
          .record(z.union([z.string(), z.number()]))
          .optional()
          .describe(
            'Replace {id} placeholders in path, e.g. path=/api/v1/wallets/{id}/sync',
          ),
        binary: z
          .boolean()
          .optional()
          .describe('Treat response as binary (download)'),
        save_to: z
          .string()
          .optional()
          .describe('Filesystem path to write binary response'),
        confirm: z
          .boolean()
          .optional()
          .describe('Required true for DELETE or destructive paths'),
      },
    },
    async ({
      method,
      path,
      query,
      body,
      path_params,
      binary,
      save_to,
      confirm,
    }) => {
      try {
        let resolved = path.startsWith('/')
          ? path
          : path.startsWith('api/')
            ? `/${path}`
            : `/api/v1/${path.replace(/^\/+/, '')}`
        if (path_params) {
          resolved = fillPath(resolved, path_params)
        }
        const isDelete =
          method === 'DELETE' ||
          /\/delete|wipe|shutdown|delete-with-options/i.test(resolved)
        if (isDelete && confirm !== true) {
          throw new Error(
            'Destructive api_call requires confirm=true (and appropriate env flags).',
          )
        }
        const result = await client.call(method, resolved, {
          query,
          body,
          binary: binary === true || Boolean(save_to),
          saveTo: save_to,
        })
        // client.call already deep-redacts credentials on all JSON responses
        return text(result)
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Entity CRUD ───────────────────────────────────────────────────
  server.registerTool(
    'list_sections',
    {
      description: 'List entity sections (id, title, path, group).',
      inputSchema: {
        group: z.string().optional(),
      },
    },
    async ({ group }) => {
      const items = group
        ? SECTIONS.filter(
            (s) => s.group.toLowerCase() === group.trim().toLowerCase(),
          )
        : SECTIONS
      return text({
        count: items.length,
        sections: items,
        groups: [...new Set(SECTIONS.map((s) => s.group))],
      })
    },
  )

  server.registerTool(
    'search',
    {
      description:
        'Global search: servers, domains, websites, projects, people.',
      inputSchema: {
        query: z.string().min(1),
      },
    },
    async ({ query }) => {
      try {
        return text(await client.search(query))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'list_records',
    {
      description: `List entity records. Sections: ${sectionIds().join(', ')}.`,
      inputSchema: {
        section: z.string(),
        filter: z.string().optional(),
        limit: z.number().int().positive().optional(),
        query: z
          .record(z.union([z.string(), z.number(), z.boolean()]))
          .optional(),
        summary: z.boolean().optional(),
      },
    },
    async ({ section, filter, limit, query, summary }) => {
      try {
        const rows = await client.list(section, query)
        const filtered = rows.filter((row) => matchFilter(row, filter))
        const max = client.clampLimit(limit)
        const sliced = filtered.slice(0, max)
        const redacted = client.redact(sliced) as Record<string, unknown>[]
        return text({
          section,
          total_matched: filtered.length,
          returned: redacted.length,
          truncated: filtered.length > redacted.length,
          records:
            summary !== false ? redacted.map(summarizeRecord) : redacted,
        })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'get_record',
    {
      description:
        'Get one entity record. For join tables use id as "left/right". Credentials (API keys, tokens, secrets, private keys, api_base_url, etc.) are always redacted.',
      inputSchema: {
        section: z.string(),
        id: z.string(),
      },
    },
    async ({ section, id }) => {
      try {
        const record = await client.get(section, id)
        // client.get → call() already redacts; double-redact is safe
        return text(client.redact(record))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'create_record',
    {
      description: 'Create entity record (OpenAPI create schema).',
      inputSchema: {
        section: z.string(),
        data: z.record(z.unknown()),
      },
    },
    async ({ section, data }) => {
      try {
        const created = await client.create(section, data)
        return text({ created: true, record: client.redact(created) })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'update_record',
    {
      description: 'Update entity record (PUT).',
      inputSchema: {
        section: z.string(),
        id: z.string(),
        data: z.record(z.unknown()),
      },
    },
    async ({ section, id, data }) => {
      try {
        const updated = await client.update(section, id, data)
        return text({ updated: true, record: client.redact(updated) })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'delete_record',
    {
      description:
        'Delete entity. Needs SELFOS_MCP_ALLOW_DELETES=true and confirm=true.',
      inputSchema: {
        section: z.string(),
        id: z.string(),
        confirm: z.boolean(),
      },
    },
    async ({ section, id, confirm }) => {
      try {
        if (confirm !== true) {
          throw new Error('Deletion aborted: pass confirm=true.')
        }
        await client.delete(section, id)
        return text({ deleted: true, section, id })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Finance ───────────────────────────────────────────────────────
  server.registerTool(
    'sync_wallet',
    {
      description: 'Sync wallet on-chain history + historical USD.',
      inputSchema: { wallet_id: z.string() },
    },
    async ({ wallet_id }) => {
      try {
        return text(await client.syncWallet(wallet_id))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'sync_person_wallets',
    {
      description: 'Ensure + sync all wallets for a person.',
      inputSchema: { person_id: z.string() },
    },
    async ({ person_id }) => {
      try {
        const ensure = await client.ensurePersonWallet(person_id)
        const wallets = await client.list('wallets', { person_id })
        let imported = 0
        let updated = 0
        let skipped = 0
        let walletsSynced = 0
        const errors: string[] = []
        const results: Record<string, unknown>[] = []
        for (const wallet of wallets) {
          const id = typeof wallet.id === 'string' ? wallet.id : ''
          if (!id) continue
          try {
            const result = await client.syncWallet(id)
            walletsSynced += 1
            imported += Number(result.imported ?? 0)
            updated += Number(result.updated ?? 0)
            skipped += Number(result.skipped ?? 0)
            results.push(result)
          } catch (error) {
            errors.push(
              error instanceof Error ? error.message : `Failed ${id}`,
            )
          }
        }
        return text({
          ensure,
          wallets_found: wallets.length,
          wallets_synced: walletsSynced,
          imported,
          updated,
          skipped,
          errors,
          results,
        })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'sync_crypto_rates',
    {
      description: 'Update crypto→USD exchange rates (CoinGecko).',
      inputSchema: {},
    },
    async () => {
      try {
        return text(await client.syncCryptoRates())
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'wallet_summary',
    {
      description: 'Wallet balances + recent txs (at-tx USD vs now).',
      inputSchema: {
        wallet_id: z.string(),
        tx_limit: z.number().int().positive().optional(),
      },
    },
    async ({ wallet_id, tx_limit }) => {
      try {
        const wallet = await client.get('wallets', wallet_id)
        const txs = await client.list('wallet-transactions', { wallet_id })
        const rates = await client.list('exchange-rates')
        const priceMap = buildUsdPriceMap(rates)
        const max = client.clampLimit(tx_limit ?? 20)
        const sorted = [...txs].sort((a, b) =>
          String(b.tx_timestamp ?? '').localeCompare(
            String(a.tx_timestamp ?? ''),
          ),
        )
        let received = 0
        let sent = 0
        let receivedUsd = 0
        let sentUsd = 0
        for (const tx of txs) {
          const amount = parseAmount(tx.amount)
          const direction = String(tx.direction ?? '').toLowerCase()
          const usd = parseOptionalNumber(tx.amount_usd)
          if (direction === 'in') {
            received += amount
            if (usd !== null) receivedUsd += usd
          } else if (direction === 'out') {
            sent += amount
            if (usd !== null) sentUsd += usd
          }
        }
        const symbol =
          (typeof wallet.native_symbol === 'string' && wallet.native_symbol) ||
          (sorted.find((t) => typeof t.asset_symbol === 'string')
            ?.asset_symbol as string | undefined) ||
          ''
        const currentBalance =
          parseOptionalNumber(wallet.native_balance) ?? received - sent
        const nowRate = symbol ? priceMap.get(symbol.toUpperCase()) : undefined
        return text({
          wallet: client.redact(wallet),
          summary: {
            symbol,
            current_balance: currentBalance,
            current_usd_now:
              nowRate !== undefined ? currentBalance * nowRate : null,
            all_time_received: received,
            all_time_sent: sent,
            all_time_received_usd_at_tx: receivedUsd || null,
            all_time_sent_usd_at_tx: sentUsd || null,
            tx_count: txs.length,
            now_rate_usd: nowRate ?? null,
          },
          recent_transactions: sorted.slice(0, max).map((tx) => {
            const amount = parseAmount(tx.amount)
            const asset = String(tx.asset_symbol ?? symbol).toUpperCase()
            const rateNow = priceMap.get(asset)
            return {
              id: tx.id,
              direction: tx.direction,
              amount: tx.amount,
              asset_symbol: tx.asset_symbol,
              amount_usd_at_tx: tx.amount_usd ?? null,
              exchange_rate_usd_at_tx: tx.exchange_rate_usd ?? null,
              amount_usd_now:
                rateNow !== undefined ? amount * rateNow : null,
              tx_timestamp: tx.tx_timestamp,
              tx_hash: tx.tx_hash,
              status: tx.status,
              notes: tx.notes ?? null,
            }
          }),
        })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'payout_summary',
    {
      description:
        'People payouts rollup (active monthly USD + optional person/project filter). ' +
        'Also lists linked wallet transactions when payout_id is set.',
      inputSchema: {
        payout_id: z.string().optional(),
        person_id: z.string().optional(),
        project_id: z.string().optional(),
        status: z.string().optional(),
        tx_limit: z.number().int().positive().optional(),
      },
    },
    async ({ payout_id, person_id, project_id, status, tx_limit }) => {
      try {
        if (payout_id) {
          const payout = await client.get('payouts', payout_id)
          const txs = await client.list('wallet-transactions', { payout_id })
          const person =
            typeof payout.person_id === 'string' && payout.person_id
              ? await client.get('people', payout.person_id).catch(() => null)
              : null
          const max = client.clampLimit(tx_limit ?? 20)
          const sorted = [...txs].sort((a, b) =>
            String(b.tx_timestamp ?? '').localeCompare(
              String(a.tx_timestamp ?? ''),
            ),
          )
          let linkedUsd = 0
          for (const tx of txs) {
            const usd = parseOptionalNumber(tx.amount_usd)
            if (usd !== null) linkedUsd += usd
          }
          return text({
            payout: client.redact(payout),
            person: person ? client.redact(person) : null,
            summary: {
              amount: parseOptionalNumber(payout.amount),
              currency: payout.currency ?? 'USD',
              frequency: payout.frequency ?? null,
              payment_day: payout.payment_day ?? null,
              next_payment_date: payout.next_payment_date ?? null,
              monthly_usd: monthlyPayoutUsd(payout),
              linked_tx_count: txs.length,
              linked_tx_amount_usd: linkedUsd || null,
            },
            recent_transactions: sorted
              .slice(0, max)
              .map((tx) => summarizeRecord(client.redact(tx))),
          })
        }

        const query: Record<string, string> = {}
        if (person_id) query.person_id = person_id
        if (project_id) query.project_id = project_id
        if (status) query.status = status
        const payouts = await client.list(
          'payouts',
          Object.keys(query).length ? query : undefined,
        )
        let activeCount = 0
        let monthlyUsd = 0
        const byStatus: Record<string, number> = {}
        const items = []
        for (const payout of payouts) {
          const st = String(payout.status ?? 'active').toLowerCase() || 'active'
          byStatus[st] = (byStatus[st] ?? 0) + 1
          const monthly = monthlyPayoutUsd(payout)
          if (st === 'active' || st === 'trial') {
            activeCount += 1
            monthlyUsd += monthly
          }
          items.push({
            ...summarizeRecord(client.redact(payout)),
            monthly_usd: monthly,
          })
        }
        return text({
          filter: { person_id, project_id, status },
          summary: {
            total: payouts.length,
            active: activeCount,
            monthly_usd_active: monthlyUsd,
            by_status: byStatus,
          },
          payouts: items,
        })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Me / keys ─────────────────────────────────────────────────────
  server.registerTool(
    'me_get',
    {
      description: 'Get or ensure the Me person record.',
      inputSchema: {},
    },
    async () => {
      try {
        return text(await client.call('GET', '/api/v1/me'))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'me_sync_local_keys',
    {
      description: 'Import local SSH public keys from ~/.ssh for Me.',
      inputSchema: {},
    },
    async () => {
      try {
        return text(
          await client.call('POST', '/api/v1/me/sync-local-keys', {
            body: {},
          }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'me_generate_ssh_key',
    {
      description: 'Generate a new SSH keypair for Me.',
      inputSchema: {
        key_name: z.string().optional(),
      },
    },
    async ({ key_name }) => {
      try {
        return text(
          await client.call('POST', '/api/v1/me/generate-ssh-key', {
            body: key_name ? { key_name } : {},
          }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'set_person_default_key',
    {
      description: 'Set a person\'s default SSH key.',
      inputSchema: {
        person_id: z.string(),
        person_key_id: z.string(),
      },
    },
    async ({ person_id, person_key_id }) => {
      try {
        return text(
          await client.call(
            'PUT',
            `/api/v1/people/${encodeURIComponent(person_id)}/default-key`,
            { body: { person_key_id } },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── SSH sessions (REST; PTY is WebSocket-only) ─────────────────────
  server.registerTool(
    'list_ssh_sessions',
    {
      description:
        'List SSH terminal sessions. Interactive PTY is WebSocket /ws/ssh only — not MCP.',
      inputSchema: {},
    },
    async () => {
      try {
        return text(await client.call('GET', '/api/v1/ssh-sessions'))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'get_ssh_session',
    {
      description: 'Get one SSH session by id.',
      inputSchema: { session_id: z.string() },
    },
    async ({ session_id }) => {
      try {
        return text(
          await client.call(
            'GET',
            `/api/v1/ssh-sessions/${encodeURIComponent(session_id)}`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'create_ssh_session',
    {
      description:
        'Create SSH session metadata (connect via UI WebSocket). Body: label, host, username, port?, password?, private_key?.',
      inputSchema: {
        label: z.string(),
        host: z.string(),
        username: z.string(),
        port: z.number().int().optional(),
        password: z.string().optional(),
        private_key: z.string().optional(),
      },
    },
    async (args) => {
      try {
        return text(
          await client.call('POST', '/api/v1/ssh-sessions', { body: args }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'rename_ssh_session',
    {
      description: 'Rename an SSH session tab label.',
      inputSchema: {
        session_id: z.string(),
        label: z.string(),
      },
    },
    async ({ session_id, label }) => {
      try {
        return text(
          await client.call(
            'PUT',
            `/api/v1/ssh-sessions/${encodeURIComponent(session_id)}`,
            { body: { label } },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'disconnect_ssh_session',
    {
      description: 'Disconnect/delete SSH session. Requires deletes + confirm.',
      inputSchema: {
        session_id: z.string(),
        confirm: z.boolean(),
      },
    },
    async ({ session_id, confirm }) => {
      try {
        if (confirm !== true) {
          throw new Error('Pass confirm=true to disconnect.')
        }
        return text(
          await client.call(
            'DELETE',
            `/api/v1/ssh-sessions/${encodeURIComponent(session_id)}`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'ssh_exec',
    {
      description:
        'Run a one-shot remote SSH command (non-interactive exec). Preferred for agents. Requires password or private_key. Backend POST /api/v1/ssh/exec.',
      inputSchema: {
        host: z.string(),
        port: z.number().int().optional(),
        username: z.string(),
        password: z.string().optional(),
        private_key: z.string().optional(),
        command: z.string().describe('Remote command, e.g. uname -a'),
        timeout_secs: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('Default 60, max 600'),
      },
    },
    async (args) => {
      try {
        client.assertWrites()
        return text(
          await client.call('POST', '/api/v1/ssh/exec', {
            body: args,
            skipGuards: true,
          }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'ssh_run',
    {
      description:
        'Create an SSH session (optional remote command/shell via PTY path), attach WebSocket, collect stdout/stderr until exit/idle/timeout, then disconnect. Use for interactive-style PTY sessions from agents.',
      inputSchema: {
        host: z.string(),
        port: z.number().int().optional(),
        username: z.string(),
        password: z.string().optional(),
        private_key: z.string().optional(),
        command: z
          .string()
          .optional()
          .describe(
            'If set, runs as remote exec in PTY session; otherwise opens a shell (output may be empty without stdin)',
          ),
        label: z.string().optional(),
        timeout_ms: z.number().int().positive().optional(),
        idle_ms: z.number().int().positive().optional(),
      },
    },
    async ({
      host,
      port,
      username,
      password,
      private_key,
      command,
      label,
      timeout_ms,
      idle_ms,
    }) => {
      try {
        client.assertWrites()
        const result = await sshRunViaSession(
          client.apiUrl,
          {
            label: label ?? `${username}@${host}`,
            host,
            port: port ?? 22,
            username,
            password,
            private_key,
            command,
          },
          { timeout_ms, idle_ms },
        )
        return text(result)
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'ssh_session_io',
    {
      description:
        'Attach to an existing SSH session over WebSocket (/ws/ssh/{id}), send optional stdin, collect PTY output until idle/exit/timeout.',
      inputSchema: {
        session_id: z.string(),
        stdin: z
          .string()
          .optional()
          .describe('Text to send as stdin (raw bytes over WS)'),
        close_after: z
          .boolean()
          .optional()
          .describe('Send close after stdin'),
        timeout_ms: z.number().int().positive().optional(),
        idle_ms: z.number().int().positive().optional(),
      },
    },
    async ({ session_id, stdin, close_after, timeout_ms, idle_ms }) => {
      try {
        const result = await sshSessionIo(client.apiUrl, session_id, {
          stdin,
          close_after,
          timeout_ms,
          idle_ms,
        })
        return text(result)
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'stream_job_logs',
    {
      description:
        'Stream background job logs over WebSocket (/ws/job-logs/{job_id}). Returns history + live lines until job finished or timeout.',
      inputSchema: {
        job_id: z.string(),
        timeout_ms: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('Default 120000'),
        max_lines: z.number().int().positive().optional(),
      },
    },
    async ({ job_id, timeout_ms, max_lines }) => {
      try {
        const result = await streamJobLogs(client.apiUrl, job_id, {
          timeout_ms,
          max_lines,
        })
        return text(result)
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Server ops ────────────────────────────────────────────────────
  server.registerTool(
    'server_introspect',
    {
      description:
        'Start server discovery over SSH (specs, units, ports). Needs password or private_key.',
      inputSchema: {
        server_id: z.string(),
        password: z.string().optional(),
        private_key: z.string().optional(),
      },
    },
    async ({ server_id, password, private_key }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/servers/${encodeURIComponent(server_id)}/introspect`,
            { body: { password, private_key } },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'get_introspect_job',
    {
      description: 'Poll server introspect job status.',
      inputSchema: { job_id: z.string() },
    },
    async ({ job_id }) => {
      try {
        return text(
          await client.call(
            'GET',
            `/api/v1/introspect-jobs/${encodeURIComponent(job_id)}`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'server_probe_local_ssh',
    {
      description: 'Probe whether a local SSH key works for a server.',
      inputSchema: {
        server_id: z.string(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ server_id, body }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/servers/${encodeURIComponent(server_id)}/probe-local-ssh-key`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'server_delete_dns_preview',
    {
      description: 'Preview DNS records linked to a server before delete.',
      inputSchema: { server_id: z.string() },
    },
    async ({ server_id }) => {
      try {
        return text(
          await client.call(
            'GET',
            `/api/v1/servers/${encodeURIComponent(server_id)}/delete-dns-preview`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'server_delete_dns_records',
    {
      description: 'Delete DNS records for a server. Needs deletes + confirm.',
      inputSchema: {
        server_id: z.string(),
        confirm: z.boolean(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ server_id, confirm, body }) => {
      try {
        if (confirm !== true) throw new Error('Pass confirm=true.')
        return text(
          await client.call(
            'POST',
            `/api/v1/servers/${encodeURIComponent(server_id)}/delete-dns-records`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'server_delete_domain_preview',
    {
      description: 'Preview domains linked to a server.',
      inputSchema: { server_id: z.string() },
    },
    async ({ server_id }) => {
      try {
        return text(
          await client.call(
            'GET',
            `/api/v1/servers/${encodeURIComponent(server_id)}/delete-domain-preview`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'server_delete_domains',
    {
      description: 'Delete domains for a server. Needs deletes + confirm.',
      inputSchema: {
        server_id: z.string(),
        confirm: z.boolean(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ server_id, confirm, body }) => {
      try {
        if (confirm !== true) throw new Error('Pass confirm=true.')
        return text(
          await client.call(
            'POST',
            `/api/v1/servers/${encodeURIComponent(server_id)}/delete-domains`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Background jobs ───────────────────────────────────────────────
  server.registerTool(
    'list_background_jobs',
    {
      description: 'List background jobs and active count.',
      inputSchema: {
        limit: z.number().int().positive().optional(),
      },
    },
    async ({ limit }) => {
      try {
        return text(
          await client.call('GET', '/api/v1/background-jobs', {
            query: limit ? { limit } : undefined,
          }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'get_background_job',
    {
      description: 'Get one background job by id.',
      inputSchema: { job_id: z.string() },
    },
    async ({ job_id }) => {
      try {
        return text(
          await client.call(
            'GET',
            `/api/v1/background-jobs/${encodeURIComponent(job_id)}`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'download_job_logs',
    {
      description: 'Download background job log archive (gzip) to a file.',
      inputSchema: {
        job_id: z.string(),
        save_to: z.string().describe('Local path, e.g. /tmp/job.log.gz'),
      },
    },
    async ({ job_id, save_to }) => {
      try {
        return text(
          await client.call(
            'GET',
            `/api/v1/background-jobs/${encodeURIComponent(job_id)}/logs/download`,
            { binary: true, saveTo: save_to },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Database admin ────────────────────────────────────────────────
  server.registerTool(
    'database_info',
    {
      description: 'Local SQLite database file info.',
      inputSchema: {},
    },
    async () => {
      try {
        return text(await client.call('GET', '/api/v1/database/info'))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'database_export',
    {
      description:
        'Export database file to disk. Contains stored credentials — requires SELFOS_MCP_ALLOW_DANGEROUS=true and confirm=true.',
      inputSchema: {
        save_to: z.string().describe('Path to write .db export'),
        confirm: z.boolean(),
      },
    },
    async ({ save_to, confirm }) => {
      try {
        if (confirm !== true) {
          throw new Error(
            'Database export dumps stored credentials. Pass confirm=true and set SELFOS_MCP_ALLOW_DANGEROUS=true.',
          )
        }
        client.assertDangerous()
        return text(
          await client.call('GET', '/api/v1/database/export', {
            binary: true,
            saveTo: save_to,
            skipGuards: true,
          }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'database_import',
    {
      description:
        'Import database from a local file. Needs ALLOW_DANGEROUS + confirm. Backend restart required after.',
      inputSchema: {
        file_path: z.string(),
        confirm: z.boolean(),
      },
    },
    async ({ file_path, confirm }) => {
      try {
        if (confirm !== true) {
          throw new Error('Pass confirm=true for database import.')
        }
        client.assertDangerous()
        return text(
          await client.uploadFile('/api/v1/database/import', file_path, 'file'),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'database_wipe',
    {
      description:
        'Wipe local SelfOS DB data only (not cloud). Needs ALLOW_DANGEROUS + confirm.',
      inputSchema: { confirm: z.boolean() },
    },
    async ({ confirm }) => {
      try {
        if (confirm !== true) {
          throw new Error('Pass confirm=true for database wipe.')
        }
        client.assertDangerous()
        return text(
          await client.call('POST', '/api/v1/database/wipe', {
            body: {},
            skipGuards: true,
          }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Blobs ─────────────────────────────────────────────────────────
  server.registerTool(
    'blob_upload',
    {
      description: 'Upload a local file as a blob.',
      inputSchema: {
        file_path: z.string(),
      },
    },
    async ({ file_path }) => {
      try {
        return text(
          await client.uploadFile('/api/v1/blobs/upload', file_path, 'file'),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'blob_download',
    {
      description: 'Download a blob to a local path.',
      inputSchema: {
        blob_id: z.string(),
        save_to: z.string(),
      },
    },
    async ({ blob_id, save_to }) => {
      try {
        return text(
          await client.call(
            'GET',
            `/api/v1/blobs/${encodeURIComponent(blob_id)}/download`,
            { binary: true, saveTo: save_to },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Deployments ───────────────────────────────────────────────────
  server.registerTool(
    'start_deployment',
    {
      description:
        'Start Madmail/Bedrud/Relay deployment. Body matches StartDeploymentRequest (app, linode_account_id, region, instance_type, label, image, root_pass, acme_email, optional bedrud_version GitHub tag, dns_host empty/@ for apex, …).',
      inputSchema: {
        data: z.record(z.unknown()),
      },
    },
    async ({ data }) => {
      try {
        return text(
          await client.call('POST', '/api/v1/deployments', { body: data }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'list_bedrud_releases',
    {
      description:
        'List themadorg/bedrud GitHub releases that ship server tarballs (tag, name, prerelease, published_at, download_count, arch flags).',
      inputSchema: {},
    },
    async () => {
      try {
        return text(
          await client.call('GET', '/api/v1/deployments/bedrud-releases'),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'get_deployment_job',
    {
      description: 'Get deployment job status.',
      inputSchema: { job_id: z.string() },
    },
    async ({ job_id }) => {
      try {
        return text(
          await client.call(
            'GET',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_bedrud_list_users',
    {
      description:
        'List Bedrud users on a completed deployment via SSH (bedrud user list --json). Requires password or private_key.',
      inputSchema: {
        job_id: z.string(),
        username: z.string().optional(),
        password: z.string().optional(),
        private_key: z.string().optional(),
      },
    },
    async ({ job_id, username, password, private_key }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/bedrud/users`,
            {
              body: {
                username,
                password,
                private_key,
              },
            },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_bedrud_promote',
    {
      description:
        'Promote a Bedrud user to admin via SSH (bedrud user promote --email). Requires password or private_key.',
      inputSchema: {
        job_id: z.string(),
        email: z.string(),
        username: z.string().optional(),
        password: z.string().optional(),
        private_key: z.string().optional(),
      },
    },
    async ({ job_id, email, username, password, private_key }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/bedrud/promote`,
            {
              body: {
                email,
                username,
                password,
                private_key,
              },
            },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_bedrud_replace_binary',
    {
      description:
        'Upload a local bedrud binary or .tar.xz and replace /usr/local/bin/bedrud on the deployment server via SSH, then restart. Requires password or private_key.',
      inputSchema: {
        job_id: z.string(),
        file_path: z.string(),
        username: z.string().optional(),
        password: z.string().optional(),
        private_key: z.string().optional(),
      },
    },
    async ({ job_id, file_path, username, password, private_key }) => {
      try {
        return text(
          await client.uploadFile(
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/bedrud/replace-binary`,
            file_path,
            'file',
            { username, password, private_key },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_bedrud_config_load',
    {
      description:
        'Load Bedrud /etc/bedrud/config.yaml (or resolved path) from a completed deployment via SSH. Requires password or private_key.',
      inputSchema: {
        job_id: z.string(),
        username: z.string().optional(),
        password: z.string().optional(),
        private_key: z.string().optional(),
      },
    },
    async ({ job_id, username, password, private_key }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/bedrud/config/load`,
            {
              body: {
                username,
                password,
                private_key,
              },
            },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_bedrud_config_save',
    {
      description:
        'Save Bedrud config YAML on a completed deployment via SSH and optionally restart bedrud (default restart=true). Requires password or private_key.',
      inputSchema: {
        job_id: z.string(),
        content: z.string(),
        restart: z.boolean().optional(),
        username: z.string().optional(),
        password: z.string().optional(),
        private_key: z.string().optional(),
      },
    },
    async ({ job_id, content, restart, username, password, private_key }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/bedrud/config/save`,
            {
              body: {
                content,
                restart: restart ?? true,
                username,
                password,
                private_key,
              },
            },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_sync_madmail',
    {
      description: 'Sync Madmail stats for a deployment job.',
      inputSchema: {
        job_id: z.string(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ job_id, body }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/madmail/sync`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_sync_relay',
    {
      description: 'Sync relay registration for a deployment job.',
      inputSchema: {
        job_id: z.string(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ job_id, body }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/relay/registration/sync`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_set_relay',
    {
      description: 'Set relay registration data for a deployment job.',
      inputSchema: {
        job_id: z.string(),
        data: z.record(z.unknown()),
      },
    },
    async ({ job_id, data }) => {
      try {
        return text(
          await client.call(
            'PUT',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/relay/registration`,
            { body: data },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_delete',
    {
      description: 'Delete deployment resources. Needs deletes + confirm.',
      inputSchema: {
        job_id: z.string(),
        confirm: z.boolean(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ job_id, confirm, body }) => {
      try {
        if (confirm !== true) throw new Error('Pass confirm=true.')
        return text(
          await client.call(
            'POST',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/delete`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_shutdown',
    {
      description: 'Shutdown deployment server. Needs deletes + confirm.',
      inputSchema: {
        job_id: z.string(),
        confirm: z.boolean(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ job_id, confirm, body }) => {
      try {
        if (confirm !== true) throw new Error('Pass confirm=true.')
        return text(
          await client.call(
            'POST',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/shutdown`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'deployment_delete_dns_preview',
    {
      description: 'Preview DNS deletions for a deployment job.',
      inputSchema: { job_id: z.string() },
    },
    async ({ job_id }) => {
      try {
        return text(
          await client.call(
            'GET',
            `/api/v1/deployment-jobs/${encodeURIComponent(job_id)}/delete-dns-preview`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Providers (generic across CF/Porkbun/Linode/Hetzner/OVH/Azure/Arvan) ─
  server.registerTool(
    'provider_wizard_preview',
    {
      description: `Preview provider account import. provider: ${PROVIDERS.join(', ')}. data = API credentials payload for that provider (sent to backend only; never returned in tool results).`,
      inputSchema: {
        provider: z.enum(PROVIDERS),
        data: z.record(z.unknown()),
      },
    },
    async ({ provider, data }) => {
      try {
        const slug = providerAccountPath(provider)
        return text(
          await client.call('POST', `/api/v1/${slug}/wizard/preview`, {
            body: data,
          }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'provider_wizard_import',
    {
      description: `Import provider account after preview. provider: ${PROVIDERS.join(', ')}.`,
      inputSchema: {
        provider: z.enum(PROVIDERS),
        data: z.record(z.unknown()),
      },
    },
    async ({ provider, data }) => {
      try {
        const slug = providerAccountPath(provider)
        return text(
          await client.call('POST', `/api/v1/${slug}/wizard/import`, {
            body: data,
          }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'provider_sync',
    {
      description: `Sync an existing provider account. provider: ${PROVIDERS.join(', ')}.`,
      inputSchema: {
        provider: z.enum(PROVIDERS),
        account_id: z.string(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ provider, account_id, body }) => {
      try {
        const slug = providerAccountPath(provider)
        return text(
          await client.call(
            'POST',
            `/api/v1/${slug}/${encodeURIComponent(account_id)}/sync`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'provider_wizard_job',
    {
      description: 'Get provider wizard job status.',
      inputSchema: {
        provider: z.enum(PROVIDERS),
        job_id: z.string(),
      },
    },
    async ({ provider, job_id }) => {
      try {
        const p = provider.toLowerCase()
        return text(
          await client.call(
            'GET',
            `/api/v1/${p}-wizard-jobs/${encodeURIComponent(job_id)}`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'provider_delete_preview',
    {
      description: 'Preview deleting a provider account (local + remote options).',
      inputSchema: {
        provider: z.enum(PROVIDERS),
        account_id: z.string(),
      },
    },
    async ({ provider, account_id }) => {
      try {
        const slug = providerAccountPath(provider)
        return text(
          await client.call(
            'GET',
            `/api/v1/${slug}/${encodeURIComponent(account_id)}/delete-preview`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'provider_delete',
    {
      description:
        'Delete provider account with options. Needs ALLOW_DANGEROUS + confirm (remote resources).',
      inputSchema: {
        provider: z.enum(PROVIDERS),
        account_id: z.string(),
        confirm: z.boolean(),
        options: z.record(z.unknown()).optional(),
      },
    },
    async ({ provider, account_id, confirm, options }) => {
      try {
        if (confirm !== true) throw new Error('Pass confirm=true.')
        client.assertDangerous()
        const slug = providerAccountPath(provider)
        return text(
          await client.call(
            'POST',
            `/api/v1/${slug}/${encodeURIComponent(account_id)}/delete-with-options`,
            { body: options ?? {}, skipGuards: true },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'fetch_site_info',
    {
      description: 'Fetch favicon/site info for a provider or website record.',
      inputSchema: {
        kind: z.enum(['provider', 'website']),
        id: z.string(),
      },
    },
    async ({ kind, id }) => {
      try {
        const path =
          kind === 'provider'
            ? `/api/v1/providers/${encodeURIComponent(id)}/fetch-info`
            : `/api/v1/websites/${encodeURIComponent(id)}/fetch-info`
        return text(await client.call('POST', path, { body: {} }))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Live DNS ──────────────────────────────────────────────────────
  server.registerTool(
    'dns_list_domains',
    {
      description: 'List live DNS domains from cloudflare, porkbun, or arvan.',
      inputSchema: {
        provider: z.enum(['cloudflare', 'porkbun', 'arvan']),
        query: z
          .record(z.union([z.string(), z.number(), z.boolean()]))
          .optional()
          .describe('e.g. account_id'),
      },
    },
    async ({ provider, query }) => {
      try {
        const prefix = dnsProviderPrefix(provider)
        return text(
          await client.call('GET', `/api/v1/${prefix}/domains`, { query }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'dns_list_records',
    {
      description: 'List live DNS records for a domain.',
      inputSchema: {
        provider: z.enum(['cloudflare', 'porkbun', 'arvan']),
        domain_id: z.string(),
        query: z
          .record(z.union([z.string(), z.number(), z.boolean()]))
          .optional(),
      },
    },
    async ({ provider, domain_id, query }) => {
      try {
        const prefix = dnsProviderPrefix(provider)
        return text(
          await client.call(
            'GET',
            `/api/v1/${prefix}/domains/${encodeURIComponent(domain_id)}/records`,
            { query },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'dns_create_record',
    {
      description: 'Create a live DNS record.',
      inputSchema: {
        provider: z.enum(['cloudflare', 'porkbun', 'arvan']),
        domain_id: z.string(),
        data: z.record(z.unknown()),
      },
    },
    async ({ provider, domain_id, data }) => {
      try {
        const prefix = dnsProviderPrefix(provider)
        return text(
          await client.call(
            'POST',
            `/api/v1/${prefix}/domains/${encodeURIComponent(domain_id)}/records`,
            { body: data },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'dns_update_record',
    {
      description: 'Update a live DNS record.',
      inputSchema: {
        provider: z.enum(['cloudflare', 'porkbun', 'arvan']),
        domain_id: z.string(),
        record_id: z.string(),
        data: z.record(z.unknown()),
      },
    },
    async ({ provider, domain_id, record_id, data }) => {
      try {
        const prefix = dnsProviderPrefix(provider)
        return text(
          await client.call(
            'PUT',
            `/api/v1/${prefix}/domains/${encodeURIComponent(domain_id)}/records/${encodeURIComponent(record_id)}`,
            { body: data },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'dns_delete_record',
    {
      description: 'Delete a live DNS record. Needs deletes + confirm.',
      inputSchema: {
        provider: z.enum(['cloudflare', 'porkbun', 'arvan']),
        domain_id: z.string(),
        record_id: z.string(),
        confirm: z.boolean(),
      },
    },
    async ({ provider, domain_id, record_id, confirm }) => {
      try {
        if (confirm !== true) throw new Error('Pass confirm=true.')
        const prefix = dnsProviderPrefix(provider)
        return text(
          await client.call(
            'DELETE',
            `/api/v1/${prefix}/domains/${encodeURIComponent(domain_id)}/records/${encodeURIComponent(record_id)}`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ─── Linode / Hetzner create catalogs & managers ───────────────────
  server.registerTool(
    'provider_create_options',
    {
      description:
        'Fetch create options (regions/types/images/ssh-keys/tags/labels) for linode or hetzner.',
      inputSchema: {
        provider: z.enum(['linode', 'hetzner']),
        account_id: z.string(),
        option: z.enum([
          'regions',
          'types',
          'type-catalog',
          'images',
          'ssh-keys',
          'tags',
          'labels',
        ]),
      },
    },
    async ({ provider, account_id, option }) => {
      try {
        if (provider === 'linode' && option === 'type-catalog') {
          throw new Error('type-catalog is Hetzner-only; use types for Linode')
        }
        if (provider === 'hetzner' && option === 'tags') {
          throw new Error('tags is Linode-only; use labels for Hetzner')
        }
        const slug = providerAccountPath(provider)
        return text(
          await client.call(
            'GET',
            `/api/v1/${slug}/${encodeURIComponent(account_id)}/create/${option}`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'provider_create_server',
    {
      description:
        'Provision a server: linode → create/instance, hetzner → create/server. Body is provider-specific.',
      inputSchema: {
        provider: z.enum(['linode', 'hetzner']),
        account_id: z.string(),
        data: z.record(z.unknown()),
      },
    },
    async ({ provider, account_id, data }) => {
      try {
        const slug = providerAccountPath(provider)
        const action = provider === 'linode' ? 'instance' : 'server'
        return text(
          await client.call(
            'POST',
            `/api/v1/${slug}/${encodeURIComponent(account_id)}/create/${action}`,
            { body: data },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'servers_wizard_preview',
    {
      description:
        'Preview bulk server import from provider (linode/hetzner/ovh/azure/arvan).',
      inputSchema: {
        provider: z.enum(['linode', 'hetzner', 'ovh', 'azure', 'arvan']),
        data: z.record(z.unknown()),
      },
    },
    async ({ provider, data }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/servers/wizard/${provider}/preview`,
            { body: data },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'servers_wizard_import',
    {
      description: 'Import servers from provider wizard selection.',
      inputSchema: {
        provider: z.enum(['linode', 'hetzner', 'ovh', 'azure', 'arvan']),
        data: z.record(z.unknown()),
      },
    },
    async ({ provider, data }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/servers/wizard/${provider}/import`,
            { body: data },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'linode_manager',
    {
      description:
        'Linode manager ops: list accounts/instances, stats, transfer, boot, delete (+ DNS previews).',
      inputSchema: {
        action: z.enum([
          'list_accounts',
          'list_instances',
          'stats',
          'transfer',
          'boot',
          'delete',
          'delete_dns_preview',
          'delete_dns_records',
          'delete_domain_preview',
          'delete_domains',
        ]),
        account_id: z.string().optional(),
        instance_id: z.string().optional(),
        confirm: z.boolean().optional(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ action, account_id, instance_id, confirm, body }) => {
      try {
        if (action === 'list_accounts') {
          return text(await client.call('GET', '/api/v1/linode-manager/accounts'))
        }
        if (!account_id) throw new Error('account_id required')
        const base = `/api/v1/linode-manager/accounts/${encodeURIComponent(account_id)}/instances`
        if (action === 'list_instances') {
          return text(await client.call('GET', base))
        }
        if (!instance_id) throw new Error('instance_id required')
        const inst = `${base}/${encodeURIComponent(instance_id)}`
        const map: Record<string, { method: 'GET' | 'POST'; path: string; del?: boolean }> = {
          stats: { method: 'GET', path: `${inst}/stats` },
          transfer: { method: 'GET', path: `${inst}/transfer` },
          boot: { method: 'POST', path: `${inst}/boot` },
          delete: { method: 'POST', path: `${inst}/delete`, del: true },
          delete_dns_preview: {
            method: 'GET',
            path: `${inst}/delete-dns-preview`,
          },
          delete_dns_records: {
            method: 'POST',
            path: `${inst}/delete-dns-records`,
            del: true,
          },
          delete_domain_preview: {
            method: 'GET',
            path: `${inst}/delete-domain-preview`,
          },
          delete_domains: {
            method: 'POST',
            path: `${inst}/delete-domains`,
            del: true,
          },
        }
        const spec = map[action]
        if (!spec) throw new Error(`Unknown action ${action}`)
        if (spec.del && confirm !== true) {
          throw new Error('Pass confirm=true for delete actions.')
        }
        return text(
          await client.call(spec.method, spec.path, {
            body: spec.method === 'POST' ? (body ?? {}) : undefined,
          }),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'arvan_manager',
    {
      description: 'Arvan manager: list accounts or servers for an account.',
      inputSchema: {
        action: z.enum(['list_accounts', 'list_servers']),
        account_id: z.string().optional(),
      },
    },
    async ({ action, account_id }) => {
      try {
        if (action === 'list_accounts') {
          return text(await client.call('GET', '/api/v1/arvan-manager/accounts'))
        }
        if (!account_id) throw new Error('account_id required')
        return text(
          await client.call(
            'GET',
            `/api/v1/arvan-manager/accounts/${encodeURIComponent(account_id)}/servers`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'arvan_account_stats',
    {
      description: 'Get Arvan account stats (CDN/billing).',
      inputSchema: { account_id: z.string() },
    },
    async ({ account_id }) => {
      try {
        return text(
          await client.call(
            'GET',
            `/api/v1/arvan-accounts/${encodeURIComponent(account_id)}/stats`,
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'hetzner_import_invoices',
    {
      description: 'Import invoices for a Hetzner account.',
      inputSchema: {
        account_id: z.string(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ account_id, body }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/hetzner-accounts/${encodeURIComponent(account_id)}/invoices/import`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'hetzner_sync_invoice_items',
    {
      description: 'Sync line items for a Hetzner invoice.',
      inputSchema: {
        invoice_id: z.string(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ invoice_id, body }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/hetzner-invoices/${encodeURIComponent(invoice_id)}/sync-items`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'linode_sync_managed_keys',
    {
      description: 'Sync managed person keys to a Linode account.',
      inputSchema: {
        account_id: z.string(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ account_id, body }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/linode-accounts/${encodeURIComponent(account_id)}/create/sync-managed-keys`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'server_linode_action',
    {
      description:
        'Linode actions on a SelfOS server: provision-sync, delete, delete-sync, shutdown.',
      inputSchema: {
        server_id: z.string(),
        action: z.enum([
          'provision-sync',
          'delete',
          'delete-sync',
          'shutdown',
        ]),
        confirm: z.boolean().optional(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ server_id, action, confirm, body }) => {
      try {
        if (action !== 'provision-sync' && confirm !== true) {
          throw new Error('Pass confirm=true for delete/shutdown actions.')
        }
        return text(
          await client.call(
            'POST',
            `/api/v1/servers/${encodeURIComponent(server_id)}/linode-${action}`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'server_hetzner_provision_sync',
    {
      description: 'Sync Hetzner provision state for a server.',
      inputSchema: {
        server_id: z.string(),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ server_id, body }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/servers/${encodeURIComponent(server_id)}/hetzner-provision-sync`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'azure_oauth',
    {
      description: 'Azure OAuth helpers: status, authorize, exchange, preview-oauth.',
      inputSchema: {
        action: z.enum(['status', 'authorize', 'exchange', 'preview-oauth']),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ action, body }) => {
      try {
        if (action === 'status') {
          return text(
            await client.call('GET', '/api/v1/azure-accounts/oauth/status'),
          )
        }
        if (action === 'preview-oauth') {
          return text(
            await client.call(
              'POST',
              '/api/v1/azure-accounts/wizard/preview-oauth',
              { body: body ?? {} },
            ),
          )
        }
        return text(
          await client.call(
            'POST',
            `/api/v1/azure-accounts/oauth/${action}`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.registerTool(
    'porkbun_webhook',
    {
      description: 'Register or test Porkbun webhooks for an account.',
      inputSchema: {
        account_id: z.string(),
        action: z.enum(['register', 'test']),
        body: z.record(z.unknown()).optional(),
      },
    },
    async ({ account_id, action, body }) => {
      try {
        return text(
          await client.call(
            'POST',
            `/api/v1/porkbun-accounts/${encodeURIComponent(account_id)}/webhook/${action}`,
            { body: body ?? {} },
          ),
        )
      } catch (error) {
        return errorResult(error)
      }
    },
  )
}
