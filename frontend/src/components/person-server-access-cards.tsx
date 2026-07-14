import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  IconCpu,
  IconMapPin,
  IconNetwork,
  IconPlus,
  IconServer,
} from '@tabler/icons-react'

import type { LinkedEntity } from '@/hooks/use-entity-detail'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { osBrandForName } from '@/lib/os-brand-icon'
import {
  isServerUnavailable,
  normalizeServerStatus,
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import { GrantPersonServerAccessDialog } from '@/components/grant-person-server-access-dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { iconForSectionId } from '@/lib/section-icons'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type PersonServerAccessCardsProps = {
  items: LinkedEntity[]
  personId: string
  personLabel: string
  onCreated: () => void
}

function formatAccessMethod(method: string): string {
  return method.replace(/_/g, ' ')
}

function serverLocation(record: Record<string, unknown>): string | null {
  const parts = [record.region, record.country_code]
    .filter((value) => value !== null && value !== undefined && value !== '')
    .map(String)
  return parts.length > 0 ? parts.join(' · ') : null
}

function serverSpecs(record: Record<string, unknown>): string | null {
  const parts: string[] = []
  if (record.cpu_cores) {
    parts.push(`${record.cpu_cores} vCPU`)
  }
  if (record.ram_gb) {
    parts.push(`${record.ram_gb} GB RAM`)
  }
  return parts.length > 0 ? parts.join(' · ') : null
}

function serverNetwork(record: Record<string, unknown>): string | null {
  const ipv4 =
    record.ipv4 !== null && record.ipv4 !== undefined && record.ipv4 !== ''
      ? String(record.ipv4)
      : null
  const hostname =
    record.hostname !== null &&
    record.hostname !== undefined &&
    record.hostname !== ''
      ? String(record.hostname)
      : null
  return ipv4 ?? hostname
}

function accessSubtitle(item: LinkedEntity): string | null {
  const link = item.linkRecord
  const username = String(link?.username ?? '').trim()
  return username || null
}

export function PersonServerAccessCards({
  items,
  personId,
  personLabel,
  onCreated,
}: PersonServerAccessCardsProps) {
  const [grantOpen, setGrantOpen] = React.useState(false)
  const Icon = iconForSectionId('servers')

  return (
    <>
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Icon className="size-4 shrink-0" stroke={1.75} />
          <h2 className="font-medium text-foreground">Servers</h2>
          <span className="text-xs tabular-nums">{items.length}</span>
          <div className="ml-auto">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-6 shrink-0 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              onClick={() => setGrantOpen(true)}
              aria-label="Grant server access"
              title="Grant server access"
            >
              <IconPlus className="size-3.5" />
            </Button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
            No server access yet.
          </div>
        ) : (
          <div className="flex min-w-0 flex-wrap gap-4">
            {items.map((item) => {
              const status = normalizeServerStatus(
                String(item.record.status || 'inactive'),
              )
              const location = serverLocation(item.record)
              const specs = serverSpecs(item.record)
              const network = serverNetwork(item.record)
              const osLabel = [item.record.os_name, item.record.os_version]
                .filter(
                  (value) =>
                    value !== null && value !== undefined && value !== '',
                )
                .map(String)
                .join(' ')
              const osBrand = osLabel ? osBrandForName(osLabel) : null
              const WatermarkIcon = osBrand?.icon ?? IconServer
              const accessMethod = item.badge?.trim()
              const subtitle = accessSubtitle(item)
              const cardKey = `${item.recordId}:${accessMethod ?? 'access'}:${String(item.linkRecord?.id ?? '')}`

              return (
                <Link
                  key={cardKey}
                  {...entityRecordRoute('servers', item.recordId)}
                  style={{
                    width: CARD_WIDTH,
                    height: CARD_HEIGHT,
                    maxWidth: '100%',
                    flex: 'none',
                  }}
                  className={cn(
                    'group relative flex h-[180px] w-[225px] max-w-full flex-none flex-col overflow-hidden rounded-2xl border bg-card px-4 py-3.5 shadow-xs transition-all',
                    'hover:border-primary/30 hover:shadow-sm',
                    'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                    isServerUnavailable(status) && 'border-destructive/30',
                  )}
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
                        {String(item.record.name ?? item.record.hostname ?? 'Server')}
                      </span>
                      <Badge
                        variant={serverStatusVariant(status)}
                        className="h-5 shrink-0 px-1.5 text-[10px]"
                      >
                        {serverStatusLabel(status)}
                      </Badge>
                    </div>

                    {accessMethod ? (
                      <Badge
                        variant="secondary"
                        className="mt-1 max-w-full truncate text-[10px] capitalize"
                      >
                        {formatAccessMethod(accessMethod)}
                      </Badge>
                    ) : null}

                    {subtitle ? (
                      <p className="mt-1 truncate text-[11px] text-muted-foreground">
                        {subtitle}
                      </p>
                    ) : null}

                    <div className="mt-auto space-y-1 pt-2">
                      {location ? (
                        <div className="flex h-3.5 items-center gap-1.5 text-[11px] text-muted-foreground">
                          <IconMapPin className="size-3 shrink-0 opacity-70" stroke={1.75} />
                          <span className="truncate">{location}</span>
                        </div>
                      ) : null}
                      {specs ? (
                        <div className="flex h-3.5 items-center gap-1.5 text-[11px] text-muted-foreground">
                          <IconCpu className="size-3 shrink-0 opacity-70" stroke={1.75} />
                          <span className="truncate">{specs}</span>
                        </div>
                      ) : null}
                      {network ? (
                        <div className="flex h-3.5 items-center gap-1.5 text-[11px] text-muted-foreground">
                          <IconNetwork className="size-3 shrink-0 opacity-70" stroke={1.75} />
                          <span className="truncate font-mono">{network}</span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      <GrantPersonServerAccessDialog
        open={grantOpen}
        onOpenChange={setGrantOpen}
        personId={personId}
        personLabel={personLabel}
        onGranted={onCreated}
      />
    </>
  )
}