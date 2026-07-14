import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import {
  normalizeDateValue,
  parseDateKey,
} from '@/lib/finance-calendar'
import {
  isServerUnavailable,
  isServerProvisioning,
  normalizeServerStatus,
} from '@/lib/server-status'
import { sections } from '@/sections'

export type SectionCount = {
  id: string
  title: string
  group: string
  count: number
  error?: boolean
}

export type GroupCount = {
  group: string
  count: number
}

export type ServerStatusCounts = {
  active: number
  shutdown: number
  inactive: number
  provisioning: number
  deleted: number
  total: number
}

export type AttentionItem = {
  id: string
  type: 'server-down' | 'domain-expiring' | 'api-error'
  label: string
  detail?: string
  sectionId: string
  recordId?: string
  severity: 'warning' | 'error'
}

export type DashboardStats = {
  totalRecords: number
  sectionCounts: SectionCount[]
  groupCounts: GroupCount[]
  tagsCount: number
  apiOnline: boolean
  domainCount: number
  projectCount: number
  websiteCount: number
  providerAccountCount: number
  serverStatusCounts: ServerStatusCounts
  expiringDomainCount: number
  attentionItems: AttentionItem[]
  attentionCount: number
}

const PROVIDER_ACCOUNT_SECTIONS = [
  'cloudflare-accounts',
  'linode-accounts',
  'hetzner-accounts',
  'ovh-accounts',
  'arvan-accounts',
  'azure-accounts',
  'porkbun-accounts',
] as const

const EXPIRING_WITHIN_DAYS = 30

type ApiRecord = Record<string, unknown>

async function fetchCount(path: string): Promise<number> {
  const rows = await apiGet<unknown[]>(path)
  return Array.isArray(rows) ? rows.length : 0
}

function sectionCount(
  sectionCounts: SectionCount[],
  id: string,
): number {
  return sectionCounts.find((section) => section.id === id)?.count ?? 0
}

function daysUntil(dateKey: string): number | null {
  const target = parseDateKey(dateKey)
  if (!target) {
    return null
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  target.setHours(0, 0, 0, 0)

  return Math.round((target.getTime() - today.getTime()) / 86_400_000)
}

function isExpiringSoon(value: unknown, withinDays = EXPIRING_WITHIN_DAYS): boolean {
  const dateKey = normalizeDateValue(value)
  if (!dateKey) {
    return false
  }

  const days = daysUntil(dateKey)
  return days !== null && days >= 0 && days <= withinDays
}

function formatExpiryDetail(dateKey: string): string {
  const days = daysUntil(dateKey)
  if (days === null) {
    return 'Expires soon'
  }
  if (days === 0) {
    return 'Expires today'
  }
  if (days === 1) {
    return 'Expires tomorrow'
  }
  return `Expires in ${days} days`
}

function buildServerStatusCounts(servers: ApiRecord[]): ServerStatusCounts {
  const counts: ServerStatusCounts = {
    active: 0,
    shutdown: 0,
    inactive: 0,
    provisioning: 0,
    deleted: 0,
    total: servers.length,
  }

  for (const server of servers) {
    const status =
      typeof server.status === 'string' ? server.status : 'inactive'
    const normalized = normalizeServerStatus(status)

    if (normalized === 'active') {
      counts.active += 1
    } else if (normalized === 'shutdown') {
      counts.shutdown += 1
    } else if (normalized === 'inactive') {
      counts.inactive += 1
    } else if (normalized === 'provisioning' || isServerProvisioning(status)) {
      counts.provisioning += 1
    } else if (normalized === 'deleted') {
      counts.deleted += 1
    } else if (isServerUnavailable(status)) {
      counts.inactive += 1
    } else {
      counts.inactive += 1
    }
  }

  return counts
}

function buildAttentionItems(
  servers: ApiRecord[],
  domains: ApiRecord[],
  sectionCounts: SectionCount[],
): AttentionItem[] {
  const items: AttentionItem[] = []

  for (const server of servers) {
    const status =
      typeof server.status === 'string' ? server.status : 'inactive'
    if (!isServerUnavailable(status)) {
      continue
    }

    const recordId =
      typeof server.id === 'string'
        ? server.id
        : server.id !== undefined && server.id !== null
          ? String(server.id)
          : undefined
    if (!recordId) {
      continue
    }

    const name =
      (typeof server.name === 'string' && server.name.trim()) ||
      (typeof server.hostname === 'string' && server.hostname.trim()) ||
      'Server'

    items.push({
      id: `server-down-${recordId}`,
      type: 'server-down',
      label: name,
      detail:
        typeof server.hostname === 'string' && server.hostname.trim()
          ? server.hostname.trim()
          : undefined,
      sectionId: 'servers',
      recordId,
      severity: 'error',
    })
  }

  const expiringDomains = domains
    .map((domain) => {
      const dateKey = normalizeDateValue(domain.expiry_date)
      if (!dateKey || !isExpiringSoon(domain.expiry_date)) {
        return null
      }

      const recordId =
        typeof domain.id === 'string'
          ? domain.id
          : domain.id !== undefined && domain.id !== null
            ? String(domain.id)
            : undefined
      if (!recordId) {
        return null
      }

      const name =
        (typeof domain.name === 'string' && domain.name.trim()) || 'Domain'

      return {
        id: `domain-expiring-${recordId}`,
        type: 'domain-expiring' as const,
        label: name,
        detail: formatExpiryDetail(dateKey),
        sectionId: 'domains',
        recordId,
        severity: 'warning' as const,
        days: daysUntil(dateKey) ?? 999,
      }
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => a.days - b.days)
    .slice(0, 8)

  for (const domain of expiringDomains) {
    const { days: _days, ...item } = domain
    items.push(item)
  }

  for (const section of sectionCounts) {
    if (!section.error) {
      continue
    }

    items.push({
      id: `api-error-${section.id}`,
      type: 'api-error',
      label: section.title,
      detail: 'Failed to load section data',
      sectionId: section.id,
      severity: 'error',
    })
  }

  return items
}

export function useDashboardStats() {
  return useQuery({
    queryKey: ['dashboard-stats'],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<DashboardStats> => {
      let apiOnline = false
      try {
        await apiGet<{ status: string }>('/health')
        apiOnline = true
      } catch {
        apiOnline = false
      }

      const sectionResults = await Promise.all(
        sections.map(async (section) => {
          try {
            const count = await fetchCount(section.path)
            return {
              id: section.id,
              title: section.title,
              group: section.group,
              count,
            } satisfies SectionCount
          } catch {
            return {
              id: section.id,
              title: section.title,
              group: section.group,
              count: 0,
              error: true,
            } satisfies SectionCount
          }
        }),
      )

      let tagsCount = 0
      try {
        tagsCount = await fetchCount('/api/v1/tags')
      } catch {
        tagsCount = 0
      }

      let servers: ApiRecord[] = []
      try {
        servers = await apiGet<ApiRecord[]>('/api/v1/servers')
      } catch {
        servers = []
      }

      let domains: ApiRecord[] = []
      try {
        domains = await apiGet<ApiRecord[]>('/api/v1/domains')
      } catch {
        domains = []
      }

      const groupMap = new Map<string, number>()
      for (const section of sectionResults) {
        groupMap.set(
          section.group,
          (groupMap.get(section.group) ?? 0) + section.count,
        )
      }

      const groupCounts = [...groupMap.entries()].map(([group, count]) => ({
        group,
        count,
      }))

      const totalRecords = sectionResults.reduce(
        (sum, section) => sum + section.count,
        0,
      )

      const providerAccountCount = PROVIDER_ACCOUNT_SECTIONS.reduce(
        (sum, sectionId) => sum + sectionCount(sectionResults, sectionId),
        0,
      )

      const expiringDomainCount = domains.filter((domain) =>
        isExpiringSoon(domain.expiry_date),
      ).length

      const serverStatusCounts = buildServerStatusCounts(servers)
      const attentionItems = buildAttentionItems(
        servers,
        domains,
        sectionResults,
      )

      return {
        totalRecords,
        sectionCounts: sectionResults,
        groupCounts,
        tagsCount,
        apiOnline,
        domainCount: sectionCount(sectionResults, 'domains'),
        projectCount: sectionCount(sectionResults, 'projects'),
        websiteCount: sectionCount(sectionResults, 'websites'),
        providerAccountCount,
        serverStatusCounts,
        expiringDomainCount,
        attentionItems,
        attentionCount: attentionItems.length,
      }
    },
    refetchInterval: 60_000,
  })
}