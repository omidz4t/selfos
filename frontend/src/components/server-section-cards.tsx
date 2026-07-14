import * as React from 'react'
import type { ReactNode } from 'react'
import {
  IconCpu,
  IconCurrencyDollar,
  IconMapPin,
  IconNetwork,
  IconServer,
} from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import { recordTitle } from '@/form-builder/values'
import type { Section } from '@/sections'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { entityIdFrom } from '@/lib/entity-id'
import { osBrandForName } from '@/lib/os-brand-icon'
import {
  isServerUnavailable,
  normalizeServerStatus,
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type ServerSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (
    row: Record<string, unknown>,
    event?: React.MouseEvent | React.KeyboardEvent,
  ) => void
}

function serverLocation(row: Record<string, unknown>): string | null {
  const parts = [row.region, row.country_code]
    .filter((value) => value !== null && value !== undefined && value !== '')
    .map(String)
  return parts.length > 0 ? parts.join(' · ') : null
}

function serverSpecs(row: Record<string, unknown>): string | null {
  const parts: string[] = []
  if (row.cpu_cores) {
    parts.push(`${row.cpu_cores} vCPU`)
  }
  if (row.ram_gb) {
    parts.push(`${row.ram_gb} GB RAM`)
  }
  if (row.storage_gb) {
    parts.push(`${row.storage_gb} GB`)
  }
  return parts.length > 0 ? parts.join(' · ') : null
}

function serverNetwork(row: Record<string, unknown>): string | null {
  const ipv4 =
    row.ipv4 !== null && row.ipv4 !== undefined && row.ipv4 !== ''
      ? String(row.ipv4)
      : null
  const hostname =
    row.hostname !== null &&
    row.hostname !== undefined &&
    row.hostname !== ''
      ? String(row.hostname)
      : null
  return ipv4 ?? hostname
}

function serverCost(row: Record<string, unknown>): string | null {
  const cost = row.monthly_cost
  if (cost === null || cost === undefined || cost === '') {
    return null
  }

  const currency = String(row.currency || 'USD')
  const period = String(row.billing_period || 'monthly')
  const amount =
    typeof cost === 'number'
      ? cost.toLocaleString(undefined, {
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        })
      : String(cost)
  const suffix =
    period === 'monthly' ? '/mo' : period === 'yearly' ? '/yr' : ''

  return `${currency} ${amount}${suffix}`
}

function serverOsLabel(row: Record<string, unknown>): string | null {
  const parts = [row.os_name, row.os_version]
    .filter((value) => value !== null && value !== undefined && value !== '')
    .map(String)
  return parts.length > 0 ? parts.join(' ') : null
}

type DetailRowProps = {
  icon: typeof IconMapPin
  children: ReactNode
}

function DetailRow({ icon: Icon, children }: DetailRowProps) {
  return (
    <div className="flex h-3.5 min-h-3.5 items-center gap-1.5 text-[11px] leading-none text-muted-foreground">
      <Icon className="size-3 shrink-0 opacity-70" stroke={1.75} />
      <span className="min-w-0 truncate">{children}</span>
    </div>
  )
}

export function ServerSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: ServerSectionCardsProps) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No records found.
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-4">
      {rows.map((row, index) => {
        const title = recordTitle(row)
        const status = normalizeServerStatus(String(row.status || 'inactive'))
        const location = serverLocation(row)
        const specs = serverSpecs(row)
        const network = serverNetwork(row)
        const cost = serverCost(row)
        const osLabel = serverOsLabel(row)
        const osBrand = osLabel ? osBrandForName(osLabel) : null
        const validRecordId = entityIdFrom(row.id)
        const WatermarkIcon = osBrand?.icon ?? IconServer

        const card = (
          <button
            type="button"
            style={{
              width: CARD_WIDTH,
              height: CARD_HEIGHT,
              maxWidth: '100%',
              flex: 'none',
            }}
            className={cn(
              'group relative flex h-[180px] w-[225px] max-w-full flex-none flex-col overflow-hidden rounded-2xl border bg-card px-4 py-3.5 text-left shadow-xs transition-all',
              'hover:border-primary/30 hover:shadow-sm',
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
              isServerUnavailable(status) && 'border-destructive/30',
            )}
            onClick={(event) => onViewRecord?.(row, event)}
            onKeyDown={(event) => {
              if (event.altKey && event.key === 'Enter') {
                event.preventDefault()
                event.stopPropagation()
                onViewRecord?.(row, event)
              }
            }}
            title="Click to open · Alt+click to preview"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
            />
            <WatermarkIcon
              aria-hidden
              className="pointer-events-none absolute -right-4 -bottom-4 size-40 transition-opacity"
              style={
                osBrand?.color
                  ? { color: `${osBrand.color}22` }
                  : { color: 'var(--foreground)', opacity: 0.08 }
              }
              stroke={1}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-card via-card/95 to-transparent"
            />
            <div className="relative z-10 flex h-full w-full flex-col">
              <div className="flex shrink-0 items-start justify-between gap-2">
                <span className="line-clamp-2 text-sm font-medium leading-tight tracking-tight">
                  {title}
                </span>
                <Badge
                  variant={serverStatusVariant(status)}
                  className="h-5 shrink-0 px-1.5 text-[10px]"
                >
                  {serverStatusLabel(status)}
                </Badge>
              </div>

              {osLabel ? (
                <p className="mt-1 shrink-0 truncate text-[11px] font-medium text-foreground/80">
                  {osLabel}
                </p>
              ) : null}

              <div className="mt-auto space-y-1 pt-2">
                {location ? (
                  <DetailRow icon={IconMapPin}>{location}</DetailRow>
                ) : null}
                {specs ? <DetailRow icon={IconCpu}>{specs}</DetailRow> : null}
                {network ? (
                  <DetailRow icon={IconNetwork}>
                    <span className="font-mono">{network}</span>
                  </DetailRow>
                ) : null}
                {cost ? (
                  <DetailRow icon={IconCurrencyDollar}>{cost}</DetailRow>
                ) : null}
              </div>
            </div>
          </button>
        )

        return (
          <RecordContextMenu
            key={String(row.id ?? index)}
            section={section}
            record={row}
            onView={onViewRecord ? () => onViewRecord(row) : undefined}
            assignments={
              validRecordId
                ? (assignmentMap?.get(validRecordId) ?? [])
                : undefined
            }
            assignmentsLoading={assignmentsLoading}
          >
            {card}
          </RecordContextMenu>
        )
      })}
    </div>
  )
}