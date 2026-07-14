/**
 * In-browser fake SelfOS API for demo mode (IndexedDB-backed).
 */

import { ApiError } from '@/lib/api-error'
import {
  deleteRecord,
  getRecord,
  listAllRecords,
  listSection,
  putRecord,
} from '@/demo/db'
import { newEntityId, nowIso } from '@/demo/ids'
import { buildDemoOpenApi } from '@/demo/openapi-fixture'
import { handleDemoCustomRoute } from '@/demo/custom-handlers'
import {
  ensureDemoSeeded,
  installDemoDevHelpers,
  resetDemoData,
} from '@/demo/seed'
import { findSectionByPath, sections } from '@/sections'

export type DemoRequest = {
  method: string
  path: string
  body?: unknown
  formData?: FormData
}

let ready: Promise<void> | null = null

async function ensureReady(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await ensureDemoSeeded()
      installDemoDevHelpers()
    })()
  }
  await ready
}

function parseUrl(path: string): { pathname: string; search: URLSearchParams } {
  // path may be absolute or relative
  try {
    if (path.startsWith('http')) {
      const u = new URL(path)
      return { pathname: u.pathname, search: u.searchParams }
    }
  } catch {
    // fall through
  }
  const q = path.indexOf('?')
  if (q >= 0) {
    return {
      pathname: path.slice(0, q),
      search: new URLSearchParams(path.slice(q + 1)),
    }
  }
  return { pathname: path, search: new URLSearchParams() }
}

function filterRows(
  rows: Record<string, unknown>[],
  search: URLSearchParams,
): Record<string, unknown>[] {
  if ([...search.keys()].length === 0) return rows
  return rows.filter((row) => {
    for (const [key, value] of search.entries()) {
      if (key === 'q' || key === 'limit' || key === 'offset') continue
      const cell = row[key]
      if (cell === null || cell === undefined) {
        if (value !== '' && value !== 'null') return false
        continue
      }
      if (String(cell) !== value) return false
    }
    return true
  })
}

function sectionIdFromApiPath(pathname: string): string | null {
  const match = pathname.match(/^\/api\/v1\/([^/]+)/)
  if (!match?.[1]) return null
  const slug = match[1]
  const section = findSectionByPath(`/api/v1/${slug}`)
  return section?.id ?? null
}

function notImplemented(path: string): never {
  throw new ApiError(
    501,
    `Not available in demo mode: ${path}. Use make dev for the full API.`,
  )
}

export async function demoHandleRequest(req: DemoRequest): Promise<unknown> {
  await ensureReady()

  const method = req.method.toUpperCase()
  const { pathname, search } = parseUrl(req.path)

  // ── Meta ──────────────────────────────────────────────────────────
  if (method === 'GET' && (pathname === '/health' || pathname === '/api/health')) {
    return { status: 'ok', demo: true, mode: 'indexeddb' }
  }

  if (method === 'GET' && pathname === '/api-docs/openapi.json') {
    return buildDemoOpenApi()
  }

  if (method === 'POST' && pathname === '/api/v1/demo/reset') {
    await resetDemoData()
    ready = null
    await ensureReady()
    return { ok: true, message: 'Demo data reset' }
  }

  // ── Search ────────────────────────────────────────────────────────
  if (method === 'GET' && pathname === '/api/v1/search') {
    const q = (search.get('q') ?? '').trim().toLowerCase()
    if (!q) return []
    const all = await listAllRecords()
    const hits: Record<string, unknown>[] = []
    for (const row of all) {
      const blob = JSON.stringify(row.data).toLowerCase()
      if (!blob.includes(q)) continue
      hits.push({
        section_id: row.sectionId,
        id: row.id,
        title:
          row.data.name ??
          row.data.full_name ??
          row.data.hostname ??
          row.data.title ??
          row.id,
        snippet: Object.entries(row.data)
          .filter(([k]) => !['id', 'created_at', 'updated_at', 'raw_json'].includes(k))
          .slice(0, 4)
          .map(([k, v]) => `${k}=${v}`)
          .join(' · '),
      })
      if (hits.length >= 40) break
    }
    return hits
  }

  // ── Me ────────────────────────────────────────────────────────────
  if (method === 'GET' && pathname === '/api/v1/me') {
    const people = await listSection('people')
    const me =
      people.find(
        (p) =>
          String(p.notes ?? '').includes('selfos:me') ||
          String(p.full_name ?? '').toLowerCase() === 'me',
      ) ?? people[0]
    if (!me) throw new ApiError(404, 'Me person not found in demo seed')
    return me
  }

  // ── Wallet sync no-op ─────────────────────────────────────────────
  if (method === 'POST' && /^\/api\/v1\/wallets\/[^/]+\/sync$/.test(pathname)) {
    return {
      ok: true,
      message: 'Demo mode: wallet sync is a no-op',
      imported: 0,
      updated: 0,
      skipped: 0,
    }
  }

  // ── Entity CRUD ───────────────────────────────────────────────────
  const entityMatch = pathname.match(/^\/api\/v1\/([^/]+)(?:\/([^/]+))?$/)
  if (entityMatch) {
    const sectionSlug = entityMatch[1]!
    const recordId = entityMatch[2]
    const section = findSectionByPath(`/api/v1/${sectionSlug}`)
    if (section) {
      const sectionId = section.id

      if (!recordId) {
        if (method === 'GET') {
          const rows = await listSection(sectionId)
          return filterRows(rows, search)
        }
        if (method === 'POST') {
          const body =
            req.body && typeof req.body === 'object'
              ? (req.body as Record<string, unknown>)
              : {}
          const id =
            typeof body.id === 'string' && body.id.trim()
              ? body.id.trim()
              : newEntityId(sectionId)
          const t = nowIso()
          const data: Record<string, unknown> = {
            ...body,
            id,
            created_at: body.created_at ?? t,
            updated_at: t,
          }
          // Defaults for common enums
          if (sectionId === 'payouts') {
            data.currency = data.currency ?? 'USD'
            data.frequency = data.frequency ?? 'monthly'
            data.status = data.status ?? 'active'
          }
          if (sectionId === 'subscriptions') {
            data.currency = data.currency ?? 'USD'
            data.billing_cycle = data.billing_cycle ?? 'monthly'
            data.status = data.status ?? 'active'
            data.auto_renew = data.auto_renew ?? true
          }
          await putRecord(sectionId, id, data)
          return data
        }
      } else {
        if (method === 'GET') {
          const row = await getRecord(sectionId, recordId)
          if (!row) throw new ApiError(404, `Not found: ${sectionId}/${recordId}`)
          return row
        }
        if (method === 'PUT' || method === 'PATCH') {
          const existing = await getRecord(sectionId, recordId)
          if (!existing) {
            throw new ApiError(404, `Not found: ${sectionId}/${recordId}`)
          }
          const body =
            req.body && typeof req.body === 'object'
              ? (req.body as Record<string, unknown>)
              : {}
          const data =
            method === 'PUT'
              ? {
                  ...body,
                  id: recordId,
                  created_at: existing.created_at,
                  updated_at: nowIso(),
                }
              : {
                  ...existing,
                  ...body,
                  id: recordId,
                  updated_at: nowIso(),
                }
          await putRecord(sectionId, recordId, data)
          return data
        }
        if (method === 'DELETE') {
          const ok = await deleteRecord(sectionId, recordId)
          if (!ok) throw new ApiError(404, `Not found: ${sectionId}/${recordId}`)
          return { deleted: true, id: recordId }
        }
      }
    }
  }

  // ── Custom non-CRUD APIs (managers, DNS, jobs, deploy, SSH) ───────
  const custom = await handleDemoCustomRoute(method, pathname, req.body)
  if (custom !== undefined) {
    return custom
  }

  // Provider wizards — demo stubs (no live Cloudflare/etc.)
  if (pathname.includes('/wizard/') || pathname.includes('-wizard-jobs/')) {
    return handleWizardDemo(method, pathname, req.body)
  }

  // Introspect / remaining deploy subpaths
  if (pathname.includes('/introspect')) {
    if (method === 'GET') {
      return {
        id: newEntityId('job'),
        status: 'completed',
        message: 'Demo introspect finished',
        started_at: nowIso(),
        finished_at: nowIso(),
      }
    }
    if (method === 'POST') {
      return { job_id: newEntityId('job'), status: 'completed' }
    }
    notImplemented(pathname)
  }

  // Account sync no-op
  if (
    method === 'POST' &&
    pathname.startsWith('/api/v1/') &&
    pathname.endsWith('/sync') &&
    pathname.includes('-accounts/')
  ) {
    return { job_id: newEntityId('job'), status: 'pending' }
  }

  if (pathname.startsWith('/api/v1/blobs')) {
    if (method === 'GET' && !pathname.includes('/download')) {
      return listSection('blobs')
    }
    notImplemented(pathname)
  }

  // Linode utilization must never soft-fail as [] (charts treat [] as truthy).
  if (
    method === 'GET' &&
    pathname.includes('/linode-manager/') &&
    pathname.includes('/instances/')
  ) {
    if (pathname.endsWith('/transfer')) {
      return {
        used_bytes: 12_000_000_000,
        quota_bytes: 1_000_000_000_000,
        used_gb: 12,
        quota_gb: 1000,
        used_percent: 1.2,
      }
    }
    if (pathname.endsWith('/stats')) {
      const now = Date.now()
      return {
        title: 'Demo stats',
        points: Array.from({ length: 24 }, (_, i) => ({
          timestamp: now - (23 - i) * 3600_000,
          cpu: 10,
          net_in: 1000,
          net_out: 800,
          disk_io: 20,
        })),
      }
    }
  }

  // Fallback: empty list for unknown GET collection-ish paths
  if (method === 'GET' && sectionIdFromApiPath(pathname) && !pathname.split('/').pop()?.includes('_')) {
    return []
  }

  // List all known sections for unknown GET /api/v1/*
  if (method === 'GET' && pathname.startsWith('/api/v1/')) {
    // Prefer empty array over hard error for dashboards that probe many endpoints
    const parts = pathname.replace(/\/$/, '').split('/')
    if (parts.length === 4) {
      return []
    }
  }

  throw new ApiError(
    404,
    `Demo fake backend: no handler for ${method} ${pathname}`,
  )
}

function handleWizardDemo(
  method: string,
  pathname: string,
  body: unknown,
): Record<string, unknown> | unknown[] {
  const bodyObj =
    body && typeof body === 'object'
      ? (body as Record<string, unknown>)
      : {}

  if (method === 'GET' && pathname.includes('-wizard-jobs/')) {
    const jobId = pathname.split('/').pop() ?? 'job_demo'
    return {
      id: jobId,
      status: 'completed',
      message: 'Demo import finished (IndexedDB)',
      summary: {
        cloudflare_account_id: 'cfa_demo',
        domains_created: 1,
        domains_updated: 0,
        domains_skipped: 0,
        dns_created: 1,
        dns_skipped: 0,
        zones_with_dns_errors: 0,
        invoices_created: 0,
      },
      started_at: nowIso(),
      finished_at: nowIso(),
    }
  }

  if (
    method === 'POST' &&
    (pathname.endsWith('/wizard/preview') ||
      pathname.endsWith('/wizard/preview-oauth'))
  ) {
    const accountName =
      typeof bodyObj.account_name === 'string' && bodyObj.account_name.trim()
        ? bodyObj.account_name.trim()
        : 'Demo Cloudflare'
    const previewId = newEntityId('cfp')
    return {
      preview_id: previewId,
      account_name: accountName,
      cloudflare_account_id: 'cf_demo_account',
      cloudflare_account_label: `${accountName} (demo)`,
      dns_auth_hint:
        'Demo mode: no live Cloudflare call — sample zones only.',
      registrar_auth_hint: null,
      zones: [
        {
          zone_id: 'zone_demo_1',
          name: 'selfos.demo',
          status: 'active',
          source: 'zone',
          dns_fetch_error: null,
          fetched_dns_count: 1,
          fetched_dns_records: [
            {
              cloudflare_record_id: 'dns_demo_1',
              record_type: 'A',
              host: '@',
              full_hostname: 'selfos.demo',
              value: '203.0.113.10',
              ttl: 300,
              priority: null,
              proxied: true,
            },
          ],
          domain_exists: true,
          existing_domain_id: null,
          will_create_domain: false,
          dns_to_create: [],
          dns_existing_count: 1,
          registrar_purchase_date: null,
          registrar_expiry_date: '2027-06-15',
          registrar_auto_renew: true,
        },
      ],
      summary: {
        zone_count: 1,
        registrar_domain_count: 0,
        registrar_only_count: 0,
        domains_to_create: 0,
        domains_existing: 1,
        dns_fetched: 1,
        dns_to_create: 0,
        dns_existing: 1,
        zones_with_dns_errors: 0,
        registrar_fetch_error: null,
      },
      message: 'Demo preview (no live provider API)',
    }
  }

  if (method === 'POST' && pathname.endsWith('/wizard/import')) {
    const previewId =
      typeof bodyObj.preview_id === 'string' ? bodyObj.preview_id : ''
    if (!previewId) {
      throw new ApiError(400, 'preview_id is required')
    }
    const jobId = newEntityId('job')
    // Fire-and-forget: create a cloudflare-accounts row for showcase
    if (pathname.includes('cloudflare-accounts')) {
      const id = newEntityId('cloudflare-accounts')
      const t = nowIso()
      void putRecord('cloudflare-accounts', id, {
        id,
        account_email: 'demo@selfos.demo',
        account_name: 'Demo Cloudflare',
        api_token: 'demo-token',
        is_active: true,
        notes: 'Imported via demo wizard',
        created_at: t,
        updated_at: t,
      })
    }
    return { job_id: jobId, status: 'pending' }
  }

  if (method === 'GET') {
    return []
  }

  throw new ApiError(
    501,
    `Demo: wizard path not stubbed: ${method} ${pathname}`,
  )
}

// Silence unused if tree-shaken oddly
void sections
