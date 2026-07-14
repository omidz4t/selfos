import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  IconBuildingStore,
  IconCloud,
  IconGlobe,
} from '@tabler/icons-react'

import {
  CloudflareBrandIcon,
  isCloudflareDnsProvider,
} from '@/lib/cloudflare-brand'

import { formatCellValue } from '@/form-builder/values'
import type { TagAssignment } from '@/form-builder/tags'
import type { DomainGroupBy } from '@/hooks/use-domain-group-by'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { entityIdFrom, isEntityId } from '@/lib/entity-id'
import { apiGet } from '@/lib/api'
import { buildDomainGroups } from '@/lib/domain-grouping'
import type { Section } from '@/sections'
import { RecordContextMenu } from '@/components/record-context-menu'
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card'
import { cn } from '@/lib/utils'

type DomainSectionViewProps = {
  domains: Record<string, unknown>[]
  section: Section
  groupBy: DomainGroupBy
  search: string
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}

function domainName(domain: Record<string, unknown>): string {
  const name = String(domain.name ?? '').trim()
  return name || 'Untitled domain'
}

function domainMetaLine(domain: Record<string, unknown>): {
  isActive: boolean
  isSuspended: boolean
  text: string
  showCloudflareIcon: boolean
} {
  const status = String(domain.status ?? '').trim()
  const statusLower = status.toLowerCase()
  const expiry = String(domain.expiry_date ?? '').trim()
  const provider = String(domain.dns_provider ?? '').trim()
  const isActive = statusLower === 'active'
  const isSuspended = statusLower === 'suspended'
  const showCloudflareIcon = isCloudflareDnsProvider(provider)

  const parts: string[] = []
  if (status && !isActive && !isSuspended) {
    parts.push(status)
  }
  if (expiry) {
    parts.push(`expires ${expiry}`)
  }

  let text = parts.join(' · ')
  if (!text && provider && !showCloudflareIcon) {
    text = provider
  }
  if (!text && !isActive && !isSuspended && !showCloudflareIcon) {
    text = '—'
  }

  return { isActive, isSuspended, text, showCloudflareIcon }
}

function daysUntilExpiry(expiryDate: string): number | null {
  const parsed = new Date(expiryDate)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const expiry = new Date(parsed)
  expiry.setHours(0, 0, 0, 0)

  return Math.round((expiry.getTime() - today.getTime()) / 86_400_000)
}

function formatDaysToExpiry(expiryDate: string): string | null {
  const days = daysUntilExpiry(expiryDate)
  if (days === null) {
    return null
  }
  if (days > 0) {
    return `${days} day${days === 1 ? '' : 's'} left`
  }
  if (days === 0) {
    return 'Expires today'
  }

  const ago = Math.abs(days)
  return `Expired ${ago} day${ago === 1 ? '' : 's'} ago`
}

function DomainHoverPopover({ domain }: { domain: Record<string, unknown> }) {
  const meta = domainMetaLine(domain)
  const status = String(domain.status ?? '').trim()
  const expiry = String(domain.expiry_date ?? '').trim()
  const registrar = String(domain.registrar ?? '').trim()
  const zoneId = String(domain.cloudflare_zone_id ?? '').trim()
  const provider = String(domain.dns_provider ?? '').trim()
  const daysToExpiry = expiry ? formatDaysToExpiry(expiry) : null

  return (
    <div className="space-y-2.5">
      <p className="text-sm font-semibold leading-tight">{domainName(domain)}</p>
      <div className="space-y-1.5 text-xs text-muted-foreground">
        {status ? (
          <div className="flex items-center gap-2">
            {meta.isActive ? (
              <span className="size-2 shrink-0 rounded-[2px] bg-emerald-500" />
            ) : null}
            {meta.isSuspended ? (
              <span className="size-2 shrink-0 rounded-[2px] bg-black" />
            ) : null}
            <span className="font-medium capitalize text-foreground">{status}</span>
          </div>
        ) : null}
        {meta.showCloudflareIcon || provider ? (
          <div className="flex items-center gap-2">
            <span className="w-14 shrink-0">DNS</span>
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              {meta.showCloudflareIcon ? <CloudflareBrandIcon size="md" /> : null}
              {!meta.showCloudflareIcon && provider ? provider : null}
            </span>
          </div>
        ) : null}
        {expiry ? (
          <div className="flex gap-2">
            <span className="w-14 shrink-0">Expires</span>
            <div className="min-w-0">
              <div className="font-medium text-foreground">
                {formatCellValue('expiry_date', expiry)}
              </div>
              {daysToExpiry ? (
                <div className="text-[11px] text-muted-foreground">{daysToExpiry}</div>
              ) : null}
            </div>
          </div>
        ) : null}
        {registrar ? (
          <div className="flex gap-2">
            <span className="w-14 shrink-0">Registrar</span>
            <span className="font-medium text-foreground">{registrar}</span>
          </div>
        ) : null}
        {zoneId ? (
          <div className="flex gap-2">
            <span className="w-14 shrink-0">Zone</span>
            <span className="truncate font-mono text-[10px] font-medium text-foreground">
              {zoneId}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function DomainMinimalCard({
  domain,
  section,
  assignments,
  assignmentsLoading,
  onViewRecord,
}: {
  domain: Record<string, unknown>
  section: Section
  assignments?: TagAssignment[]
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}) {
  const { openRecord } = useEntityRecordPopup()
  const name = domainName(domain)
  const meta = domainMetaLine(domain)
  const interactive = Boolean(onViewRecord)
  const recordId =
    typeof domain.id === 'string' ? domain.id : String(domain.id ?? '')
  const canOpenPopup = isEntityId(recordId)

  const card = (
    <HoverCard openDelay={200} closeDelay={80}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex w-full items-start gap-2.5 rounded-lg border border-border/60 bg-card px-3 py-2.5 text-left transition-colors',
            interactive && 'hover:border-primary/35 hover:bg-muted/40',
            interactive &&
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
          )}
          onClick={(event) => {
            if (event.altKey && canOpenPopup) {
              event.preventDefault()
              event.stopPropagation()
              openRecord(section.id, recordId)
              return
            }
            onViewRecord?.(domain)
          }}
          onKeyDown={(event) => {
            if (event.altKey && event.key === 'Enter' && canOpenPopup) {
              event.preventDefault()
              event.stopPropagation()
              openRecord(section.id, recordId)
            }
          }}
        >
          <IconGlobe
            className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
            stroke={1.75}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium leading-5">{name}</p>
            <div className="mt-1 flex h-4 items-center gap-1.5 leading-4">
              {meta.isActive ? (
                <span
                  className="size-2 shrink-0 rounded-[2px] bg-emerald-500"
                  aria-hidden
                />
              ) : null}
              {meta.isSuspended ? (
                <span
                  className="size-2 shrink-0 rounded-[2px] bg-black"
                  aria-hidden
                />
              ) : null}
              {meta.showCloudflareIcon ? <CloudflareBrandIcon /> : null}
              {meta.text ? (
                <span className="truncate text-xs text-muted-foreground">
                  {meta.text}
                </span>
              ) : meta.isActive || meta.isSuspended || meta.showCloudflareIcon ? (
                <span className="text-xs text-muted-foreground">&nbsp;</span>
              ) : null}
            </div>
          </div>
        </button>
      </HoverCardTrigger>
      <HoverCardContent side="top" align="start" className="w-64">
        <DomainHoverPopover domain={domain} />
      </HoverCardContent>
    </HoverCard>
  )

  return (
    <RecordContextMenu
      section={section}
      record={domain}
      onView={onViewRecord ? () => onViewRecord(domain) : undefined}
      assignments={assignments}
      assignmentsLoading={assignmentsLoading}
    >
      {card}
    </RecordContextMenu>
  )
}

export function DomainSectionView({
  domains,
  section,
  groupBy,
  search,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: DomainSectionViewProps) {
  const { data: websites = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/websites'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/websites'),
    staleTime: 30_000,
  })

  const { data: providerAccounts = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/provider-accounts'],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>('/api/v1/provider-accounts'),
    staleTime: 30_000,
  })

  const { data: providers = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/providers'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/providers'),
    staleTime: 30_000,
  })

  const lookups = React.useMemo(
    () => ({
      websiteById: new Map(
        websites.flatMap((row) => {
          const id = entityIdFrom(row.id)
          return id ? [[id, row] as const] : []
        }),
      ),
      providerAccountById: new Map(
        providerAccounts.flatMap((row) => {
          const id = entityIdFrom(row.id)
          return id ? [[id, row] as const] : []
        }),
      ),
      providerById: new Map(
        providers.flatMap((row) => {
          const id = entityIdFrom(row.id)
          return id ? [[id, row] as const] : []
        }),
      ),
    }),
    [providerAccounts, providers, websites],
  )

  const groups = React.useMemo(
    () => buildDomainGroups(domains, groupBy, search, lookups),
    [domains, groupBy, lookups, search],
  )

  if (groups.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        {search.trim()
          ? 'No domains match your search.'
          : 'No domains yet. Add one to get started.'}
      </div>
    )
  }

  const showGroupHeaders = groupBy !== 'domain'
  const DefaultGroupIcon =
    groupBy === 'dns-manager' ? IconCloud : IconBuildingStore

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.key} className="space-y-2">
          {showGroupHeaders ? (
            <div className="flex items-center gap-2 px-0.5 text-sm text-muted-foreground">
              {isCloudflareDnsProvider(group.label) ? (
                <>
                  <CloudflareBrandIcon size="md" />
                  <h3 className="font-medium text-foreground">Cloudflare</h3>
                </>
              ) : (
                <>
                  <DefaultGroupIcon
                    className="size-3.5 shrink-0"
                    stroke={1.75}
                  />
                  <h3 className="font-medium text-foreground">{group.label}</h3>
                </>
              )}
              <span className="text-xs tabular-nums">{group.items.length}</span>
            </div>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {group.items.map((domain, index) => {
              const recordId =
                typeof domain.id === 'string'
                  ? domain.id
                  : String(domain.id ?? '')
              const validRecordId = isEntityId(recordId) ? recordId : null

              return (
                <DomainMinimalCard
                  key={String(domain.id ?? index)}
                  domain={domain}
                  section={section}
                  assignments={
                    validRecordId
                      ? (assignmentMap?.get(validRecordId) ?? [])
                      : undefined
                  }
                  assignmentsLoading={assignmentsLoading}
                  onViewRecord={onViewRecord}
                />
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}