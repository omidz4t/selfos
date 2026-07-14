/**
 * Demo handlers for non-CRUD API surfaces (managers, DNS, jobs, deploy, SSH).
 * Built from IndexedDB seed rows so UI areas are populated without a live backend.
 */

import { ApiError } from '@/lib/api-error'
import {
  deleteRecord,
  getRecord,
  listSection,
  putRecord,
} from '@/demo/db'
import { DEMO_IDS } from '@/demo/seed'
import { newEntityId, nowIso } from '@/demo/ids'

function isActiveJobStatus(status: unknown): boolean {
  return status === 'pending' || status === 'running'
}

async function listJobs(): Promise<Record<string, unknown>[]> {
  const jobs = await listSection('background-jobs')
  return jobs.sort((a, b) =>
    String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')),
  )
}

/** Handle custom demo routes. Returns `undefined` if not matched. */
export async function handleDemoCustomRoute(
  method: string,
  pathname: string,
  body: unknown,
): Promise<unknown | undefined> {
  // ── Background jobs ───────────────────────────────────────────────
  if (pathname.startsWith('/api/v1/background-jobs')) {
    const jobMatch = pathname.match(/^\/api\/v1\/background-jobs\/([^/]+)(?:\/(.*))?$/)
    if (!jobMatch) {
      if (method === 'GET') {
        const jobs = await listJobs()
        return {
          jobs,
          active_count: jobs.filter((j) => isActiveJobStatus(j.status)).length,
        }
      }
      return undefined
    }
    const jobId = jobMatch[1]!
    const rest = jobMatch[2]
    if (rest === 'logs/download') {
      throw new ApiError(501, 'Demo mode: job log download is not available')
    }
    if (method === 'GET') {
      const job = await getRecord('background-jobs', jobId)
      if (!job) throw new ApiError(404, `Job not found: ${jobId}`)
      return job
    }
    return undefined
  }

  // ── Deployment ────────────────────────────────────────────────────
  if (pathname === '/api/v1/deployments/bedrud-releases' && method === 'GET') {
    return {
      releases: [
        {
          tag: 'nightly-20260711',
          name: 'Nightly 2026-07-11',
          prerelease: true,
          published_at: '2026-07-11T06:00:00Z',
          has_amd64: true,
          has_arm64: true,
          download_count: 42,
        },
        {
          tag: 'v1.2.0',
          name: 'v1.2.0',
          prerelease: false,
          published_at: '2026-06-01T12:00:00Z',
          has_amd64: true,
          has_arm64: true,
          download_count: 1280,
        },
      ],
    }
  }

  if (pathname === '/api/v1/deployments' && method === 'POST') {
    const bodyObj =
      body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
    const jobId = newEntityId('job')
    const t = nowIso()
    const app = String(bodyObj.app ?? 'madmail')
    const label = String(bodyObj.label ?? 'demo-deploy')
    const appDomain =
      typeof bodyObj.app_domain === 'string' && bodyObj.app_domain.trim()
        ? bodyObj.app_domain.trim()
        : `${label}.selfos.demo`
    const serverId =
      app === 'bedrud'
        ? DEMO_IDS.server8
        : app === 'relay'
          ? DEMO_IDS.server5
          : DEMO_IDS.server3
    const ipv4 =
      app === 'bedrud'
        ? '203.0.113.50'
        : app === 'relay'
          ? '185.143.233.20'
          : '203.0.113.30'
    const summary: Record<string, unknown> = {
      app,
      server_id: serverId,
      server_label: label,
      ipv4,
      app_domain: appDomain,
      dns_record_created: true,
    }
    if (app === 'madmail') {
      summary.madmail_stats = {
        version: '1.4.2-demo',
        registered_users: 0,
        imap_connections: 0,
        sent_messages: 0,
        received_messages: 0,
        uptime: '0m',
        disk_percent_used: 12,
      }
      summary.madmail_admin = {
        admin_web_enabled: 'enabled',
        admin_web_path: '/admin',
        admin_api_url: `https://${appDomain}/admin/api`,
        admin_token: 'demo-madmail-admin-token',
      }
      summary.madmail_stats_synced_at = t
    }
    if (app === 'relay') {
      summary.relay_registration_open = true
      summary.relay_registered_accounts = 0
      summary.relay_registration_synced_at = t
    }
    await putRecord('background-jobs', jobId, {
      id: jobId,
      job_type: 'deployment',
      status: 'completed',
      title: `Deploy ${app} (${label})`,
      message: 'Demo deployment finished (no live provider API)',
      payload: { ...bodyObj, app, app_domain: appDomain, label },
      summary,
      started_at: t,
      finished_at: t,
      created_at: t,
      updated_at: t,
      has_log_archive: false,
    })
    return { job_id: jobId, status: 'completed' }
  }

  const deployJobMatch = pathname.match(
    /^\/api\/v1\/deployment-jobs\/([^/]+)(?:\/(.*))?$/,
  )
  if (deployJobMatch) {
    const jobId = deployJobMatch[1]!
    const rest = deployJobMatch[2] ?? ''
    const job = await getRecord('background-jobs', jobId)

    if (method === 'GET' && !rest) {
      if (!job) throw new ApiError(404, `Deployment job not found: ${jobId}`)
      return {
        id: job.id,
        status: job.status,
        message: job.message,
        summary: job.summary,
        started_at: job.started_at,
        finished_at: job.finished_at,
      }
    }

    if (method === 'GET' && rest === 'delete-dns-preview') {
      return []
    }

    // Madmail stats sync — update job summary and return demo metrics
    if (method === 'POST' && rest === 'madmail/sync') {
      if (!job) throw new ApiError(404, `Deployment job not found: ${jobId}`)
      const t = nowIso()
      const prevSummary =
        job.summary && typeof job.summary === 'object'
          ? (job.summary as Record<string, unknown>)
          : {}
      const stats = {
        version: '1.4.2-demo',
        registered_users: 132,
        imap_connections: 16,
        imap_unique_ips: 11,
        turn_relays: 2,
        shadowsocks_connections: 4,
        shadowsocks_unique_ips: 3,
        sent_messages: 4600,
        received_messages: 5200,
        outbound_messages: 910,
        uptime: '12d 5h',
        disk_percent_used: 39.1,
        disk_used_bytes: 32_800_000_000,
        disk_total_bytes: 83_886_080_000,
        disk_available_bytes: 51_000_000_000,
        registration_tokens: 4,
        push_mode: 'fcm',
        push_enabled: true,
      }
      const admin = {
        admin_web_enabled: 'enabled',
        admin_web_path: '/admin',
        admin_api_url:
          typeof prevSummary.app_domain === 'string'
            ? `https://${prevSummary.app_domain}/admin/api`
            : 'https://madmail.demo/admin/api',
        admin_token: 'demo-madmail-admin-token',
      }
      const summary = {
        ...prevSummary,
        madmail_stats: stats,
        madmail_admin: admin,
        madmail_stats_synced_at: t,
        madmail_stats_sync_error: null,
      }
      await putRecord('background-jobs', jobId, {
        ...job,
        summary,
        updated_at: t,
      })
      return { stats, admin, synced_at: t }
    }

    // Relay registration sync / set
    if (
      method === 'POST' &&
      (rest === 'relay/registration/sync' || rest === 'relay/registration')
    ) {
      if (!job) throw new ApiError(404, `Deployment job not found: ${jobId}`)
      const t = nowIso()
      const bodyObj =
        body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
      const prevSummary =
        job.summary && typeof job.summary === 'object'
          ? (job.summary as Record<string, unknown>)
          : {}
      const open =
        rest === 'relay/registration' && typeof bodyObj.enabled === 'boolean'
          ? bodyObj.enabled
          : (prevSummary.relay_registration_open as boolean | undefined) ?? true
      const accounts =
        typeof prevSummary.relay_registered_accounts === 'number'
          ? prevSummary.relay_registered_accounts
          : 42
      const summary = {
        ...prevSummary,
        relay_registration_open: open,
        relay_registered_accounts: accounts,
        relay_registration_synced_at: t,
        relay_registration_sync_error: null,
      }
      await putRecord('background-jobs', jobId, {
        ...job,
        summary,
        updated_at: t,
      })
      return {
        registration_open: open,
        registered_accounts: accounts,
        nocreate_file: '/etc/chatmail/nocreate',
        synced_at: t,
      }
    }

    // Bedrud stubs
    if (method === 'GET' && rest === 'bedrud/users') {
      return {
        users: [
          { id: 'u1', email: 'admin@meet.selfos.demo', role: 'admin' },
          { id: 'u2', email: 'demo@meet.selfos.demo', role: 'member' },
        ],
      }
    }
    if (
      method === 'POST' &&
      (rest === 'bedrud/promote' ||
        rest === 'bedrud/replace-binary' ||
        rest === 'bedrud/update-release' ||
        rest === 'bedrud/config/save')
    ) {
      return { ok: true, message: 'Demo mode: Bedrud action is a no-op' }
    }
    if (method === 'GET' && rest === 'bedrud/config/load') {
      return {
        config: {
          server_name: 'meet.selfos.demo',
          max_participants: 50,
          demo: true,
        },
      }
    }

    if (method === 'POST' && (rest === 'shutdown' || rest === 'delete')) {
      const serverId =
        job?.summary &&
        typeof job.summary === 'object' &&
        typeof (job.summary as Record<string, unknown>).server_id === 'string'
          ? String((job.summary as Record<string, unknown>).server_id)
          : DEMO_IDS.server3
      if (rest === 'shutdown') {
        return {
          job_id: jobId,
          server: {
            server_id: serverId,
            status: 'offline',
            linode_instance_id: '51234002',
          },
        }
      }
      return {
        job_id: jobId,
        server_id: serverId,
        dns: { deleted_count: 1, cloudflare_deleted_count: 1, failures: [] },
        server: {
          server_id: serverId,
          action: 'marked_deleted',
          status: 'deleted',
          still_deleting: false,
        },
      }
    }

    if (method === 'POST') {
      return {
        ok: true,
        message: `Demo mode: ${rest || 'deployment action'} is a no-op`,
        job_id: jobId,
      }
    }
  }

  // ── Linode manager ────────────────────────────────────────────────
  if (pathname === '/api/v1/linode-manager/accounts' && method === 'GET') {
    const accounts = await listSection('linode-accounts')
    const servers = await listSection('servers')
    return accounts.map((a) => ({
      id: a.id,
      account_email: a.account_email,
      account_username: a.account_username ?? null,
      is_active: a.is_active !== false,
      linked_server_count: servers.filter((s) => s.linode_account_id === a.id)
        .length,
    }))
  }

  const linodeInstances = pathname.match(
    /^\/api\/v1\/linode-manager\/accounts\/([^/]+)\/instances$/,
  )
  if (linodeInstances && method === 'GET') {
    const accountId = linodeInstances[1]!
    const servers = await listSection('servers')
    return servers
      .filter((s) => s.linode_account_id === accountId)
      .map((s) => ({
        id: String(s.linode_instance_id ?? s.id),
        label: String(s.name ?? s.hostname ?? s.id),
        status: String(s.status ?? 'running'),
        region: String(s.region ?? 'us-east'),
        instance_type: String(s.server_type ?? 'g6-nanode-1'),
        ipv4: s.ipv4 ?? null,
        ipv6: s.ipv6 ?? null,
        os_name: s.os_name ?? null,
        os_version: s.os_version ?? null,
        cpu_cores: s.cpu_cores ?? null,
        ram_gb: s.ram_gb ?? null,
        storage_gb: s.storage_gb ?? null,
        bandwidth_gb: 1000,
        created: s.created_at ?? nowIso(),
        tags: ['demo'],
        server_id: s.id,
        server_name: s.name ?? null,
      }))
  }

  const linodeStats = pathname.match(
    /^\/api\/v1\/linode-manager\/accounts\/([^/]+)\/instances\/([^/]+)\/(stats|transfer)$/,
  )
  if (linodeStats && method === 'GET') {
    const kind = linodeStats[3]
    if (kind === 'transfer') {
      return {
        used_bytes: 12_000_000_000,
        quota_bytes: 1000_000_000_000,
        used_gb: 12,
        quota_gb: 1000,
        used_percent: 1.2,
      }
    }
    const now = Date.now()
    const points = Array.from({ length: 24 }, (_, i) => ({
      timestamp: now - (23 - i) * 3600_000,
      cpu: 8 + (i % 5) * 3,
      net_in: 1000 + i * 50,
      net_out: 800 + i * 40,
      disk_io: 20 + (i % 3),
    }))
    return { title: 'Demo stats', points }
  }

  // ── Arvan manager ─────────────────────────────────────────────────
  if (pathname === '/api/v1/arvan-manager/accounts' && method === 'GET') {
    const accounts = await listSection('arvan-accounts')
    const servers = await listSection('servers')
    return accounts.map((a) => ({
      id: a.id,
      account_email: a.account_email,
      account_name: a.account_name ?? null,
      is_active: a.is_active !== false,
      linked_server_count: servers.filter((s) => s.arvan_account_id === a.id)
        .length,
    }))
  }

  const arvanServers = pathname.match(
    /^\/api\/v1\/arvan-manager\/accounts\/([^/]+)\/servers$/,
  )
  if (arvanServers && method === 'GET') {
    const accountId = arvanServers[1]!
    const servers = await listSection('servers')
    return servers
      .filter((s) => s.arvan_account_id === accountId)
      .map((s) => ({
        id: String(s.arvan_server_id ?? s.id),
        label: String(s.name ?? s.hostname ?? s.id),
        status: String(s.status ?? 'power_on'),
        region: String(s.region ?? 'ir-thr-ba1'),
        server_type: s.server_type ?? null,
        ipv4: s.ipv4 ?? null,
        ipv6: s.ipv6 ?? null,
        os_name: s.os_name ?? null,
        os_version: s.os_version ?? null,
        cpu_cores: s.cpu_cores ?? null,
        ram_gb: s.ram_gb ?? null,
        server_id: s.id,
        server_name: s.name ?? null,
      }))
  }

  // ── DNS managers (Cloudflare / Porkbun / Arvan) ───────────────────
  const dnsList = pathname.match(
    /^\/api\/v1\/(cloudflare|porkbun|arvan)-dns\/domains$/,
  )
  if (dnsList && method === 'GET') {
    const provider = dnsList[1]!
    const domains = await listSection('domains')
    const accounts =
      provider === 'cloudflare'
        ? await listSection('cloudflare-accounts')
        : provider === 'porkbun'
          ? await listSection('porkbun-accounts')
          : await listSection('arvan-accounts')
    const emailById = new Map(
      accounts.map((a) => [String(a.id), String(a.account_email ?? '')]),
    )

    return domains
      .filter((d) => {
        if (provider === 'cloudflare') return Boolean(d.cloudflare_account_id)
        if (provider === 'porkbun') return Boolean(d.porkbun_account_id)
        return Boolean(d.arvan_account_id)
      })
      .map((d) => {
        if (provider === 'cloudflare') {
          const accountId = String(d.cloudflare_account_id)
          return {
            id: d.id,
            name: d.name,
            status: d.status ?? 'active',
            cloudflare_zone_id: d.cloudflare_zone_id ?? `zone_${d.id}`,
            cloudflare_account_id: accountId,
            account_email: emailById.get(accountId) ?? null,
          }
        }
        if (provider === 'porkbun') {
          const accountId = String(d.porkbun_account_id)
          return {
            id: d.id,
            name: d.name,
            status: d.status ?? 'active',
            porkbun_account_id: accountId,
            account_email: emailById.get(accountId) ?? null,
          }
        }
        const accountId = String(d.arvan_account_id)
        return {
          id: d.id,
          name: d.name,
          status: d.status ?? 'active',
          arvan_account_id: accountId,
          account_email: emailById.get(accountId) ?? null,
        }
      })
  }

  const dnsRecords = pathname.match(
    /^\/api\/v1\/(cloudflare|porkbun|arvan)-dns\/domains\/([^/]+)\/records(?:\/([^/]+))?$/,
  )
  if (dnsRecords) {
    const domainId = dnsRecords[2]!
    const recordId = dnsRecords[3]
    const domain = await getRecord('domains', domainId)
    const servers = await listSection('servers')
    const serverName = (sid: unknown) => {
      if (!sid) return null
      const s = servers.find((x) => x.id === sid)
      return s ? String(s.name ?? s.hostname ?? s.id) : null
    }

    if (method === 'GET' && !recordId) {
      const rows = await listSection('dns-records')
      return rows
        .filter((r) => r.domain_id === domainId)
        .map((r) => ({
          id: r.id,
          record_type: r.record_type,
          name: r.full_hostname ?? r.host ?? '@',
          host: r.host ?? '@',
          content: r.value ?? '',
          ttl: Number(r.ttl ?? 300),
          proxied: Boolean(r.proxied),
          priority: r.priority ?? null,
          server_id: r.server_id ?? null,
          server_name: serverName(r.server_id),
        }))
    }

    if (method === 'POST' && !recordId) {
      const bodyObj =
        body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
      const id = newEntityId('dns-records')
      const t = nowIso()
      const host = String(bodyObj.host ?? '@')
      const data = {
        id,
        domain_id: domainId,
        record_type: bodyObj.record_type ?? 'A',
        host,
        full_hostname:
          host === '@'
            ? String(domain?.name ?? 'demo.local')
            : `${host}.${String(domain?.name ?? 'demo.local')}`,
        value: bodyObj.content ?? bodyObj.value ?? '203.0.113.1',
        ttl: bodyObj.ttl ?? 300,
        proxied: bodyObj.proxied ?? false,
        priority: bodyObj.priority ?? null,
        server_id: bodyObj.server_id ?? null,
        created_at: t,
        updated_at: t,
      }
      await putRecord('dns-records', id, data)
      return {
        id,
        record_type: data.record_type,
        name: data.full_hostname,
        host: data.host,
        content: data.value,
        ttl: data.ttl,
        proxied: data.proxied,
        priority: data.priority,
        server_id: data.server_id,
        server_name: serverName(data.server_id),
        selfos_record_id: id,
      }
    }

    if (recordId && (method === 'PATCH' || method === 'PUT')) {
      const existing = await getRecord('dns-records', recordId)
      if (!existing) throw new ApiError(404, 'DNS record not found')
      const bodyObj =
        body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
      const next = {
        ...existing,
        ...bodyObj,
        value: bodyObj.content ?? bodyObj.value ?? existing.value,
        updated_at: nowIso(),
      }
      await putRecord('dns-records', recordId, next)
      return {
        id: recordId,
        record_type: next.record_type,
        name: next.full_hostname ?? next.host,
        host: next.host,
        content: next.value,
        ttl: next.ttl,
        proxied: Boolean(next.proxied),
        priority: next.priority ?? null,
        server_id: next.server_id ?? null,
        server_name: serverName(next.server_id),
      }
    }

    if (recordId && method === 'DELETE') {
      await deleteRecord('dns-records', recordId)
      return { deleted: true, id: recordId }
    }
  }

  // ── SSH sessions (list/create/rename/delete; no live PTY) ─────────
  if (pathname === '/api/v1/ssh-sessions' || pathname.startsWith('/api/v1/ssh-sessions/')) {
    const idMatch = pathname.match(/^\/api\/v1\/ssh-sessions\/([^/]+)$/)
    if (!idMatch && method === 'GET') {
      return listSection('ssh-sessions')
    }
    if (!idMatch && method === 'POST') {
      const bodyObj =
        body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
      // Use 3-letter prefix so entity-id validation / links stay consistent.
      const id = newEntityId('servers').replace(/^srv_/, 'ssh_')
      const t = nowIso()
      const host = String(bodyObj.host ?? '203.0.113.10')
      const username = String(bodyObj.username ?? 'root')
      const row = {
        id,
        label: bodyObj.label ?? `${username}@${host}`,
        host,
        port: Number(bodyObj.port ?? 22),
        username,
        // Connected → client opens demo PTY (see SshConnection demo mode).
        status: 'connected',
        error_message: null,
        cols: 120,
        rows: 40,
        created_at: t,
        updated_at: t,
      }
      await putRecord('ssh-sessions', id, row)
      return row
    }
    if (idMatch) {
      const id = idMatch[1]!
      if (method === 'GET') {
        const row = await getRecord('ssh-sessions', id)
        if (!row) throw new ApiError(404, 'SSH session not found')
        return row
      }
      if (method === 'PUT' || method === 'PATCH') {
        const existing = await getRecord('ssh-sessions', id)
        if (!existing) throw new ApiError(404, 'SSH session not found')
        const bodyObj =
          body && typeof body === 'object'
            ? (body as Record<string, unknown>)
            : {}
        const next = { ...existing, ...bodyObj, updated_at: nowIso() }
        await putRecord('ssh-sessions', id, next)
        return next
      }
      if (method === 'DELETE') {
        await deleteRecord('ssh-sessions', id)
        return { deleted: true, id }
      }
    }
  }

  // ── Misc stubs ────────────────────────────────────────────────────
  if (method === 'POST' && pathname === '/api/v1/me/sync-local-keys') {
    return {
      ok: true,
      message: 'Demo mode: local key sync is a no-op',
      created: 0,
      updated: 0,
      skipped: 0,
    }
  }

  if (method === 'POST' && pathname === '/api/v1/exchange-rates/sync-crypto') {
    return {
      ok: true,
      message: 'Demo mode: rates left as seeded values',
      updated: 0,
    }
  }

  if (
    method === 'POST' &&
    pathname.startsWith('/api/v1/providers/') &&
    pathname.endsWith('/fetch-info')
  ) {
    return {
      ok: true,
      message: 'Demo mode: provider fetch-info is a no-op',
      name: 'Demo Provider',
      website: null,
    }
  }

  if (method === 'GET' && pathname.includes('/delete-preview')) {
    return {
      account_id: pathname.split('/')[4] ?? '',
      servers: [],
      domains: [],
      dns_records: [],
      can_delete: true,
      blockers: [],
    }
  }

  if (
    method === 'GET' &&
    (pathname.endsWith('/delete-dns-preview') ||
      pathname.endsWith('/delete-domain-preview'))
  ) {
    return []
  }

  return undefined
}
