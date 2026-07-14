import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { IconPlus } from '@tabler/icons-react'

import type { LinkedEntity } from '@/hooks/use-entity-detail'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { personName, PersonWatermark } from '@/lib/person-visual'
import { GrantServerAccessDialog } from '@/components/grant-server-access-dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { iconForSectionId } from '@/lib/section-icons'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type ServerAccessPeopleCardsProps = {
  items: LinkedEntity[]
  serverId: string
  serverLabel: string
  serverRecord?: Record<string, unknown>
  onCreated: () => void
}

function accessSubtitle(item: LinkedEntity): string | null {
  const link = item.linkRecord
  const parts: string[] = []

  const username = String(link?.username ?? '').trim()
  if (username) {
    parts.push(username)
  }

  const email = String(item.record.email ?? '').trim()
  if (email) {
    parts.push(email)
  }

  return parts.length > 0 ? parts.join(' · ') : null
}

function formatAccessMethod(method: string): string {
  return method.replace(/_/g, ' ')
}

export function ServerAccessPeopleCards({
  items,
  serverId,
  serverLabel,
  serverRecord,
  onCreated,
}: ServerAccessPeopleCardsProps) {
  const [grantOpen, setGrantOpen] = React.useState(false)
  const Icon = iconForSectionId('people')

  return (
    <>
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Icon className="size-4 shrink-0" stroke={1.75} />
          <h2 className="font-medium text-foreground">People access</h2>
          <span className="text-xs tabular-nums">{items.length}</span>
          <div className="ml-auto">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-6 shrink-0 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              onClick={() => setGrantOpen(true)}
              aria-label="Grant people access"
              title="Grant people access"
            >
              <IconPlus className="size-3.5" />
            </Button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
            No connections yet.
          </div>
        ) : (
          <div className="flex min-w-0 flex-wrap gap-4">
            {items.map((item) => {
              const name = personName(item.record)
              const subtitle = accessSubtitle(item)
              const accessMethod = item.badge?.trim()
              const cardKey = `${item.recordId}:${accessMethod ?? 'access'}:${String(item.linkRecord?.id ?? '')}`

              return (
                <Link
                  key={cardKey}
                  {...entityRecordRoute('people', item.recordId)}
                  style={{
                    width: CARD_WIDTH,
                    height: CARD_HEIGHT,
                    maxWidth: '100%',
                    flex: 'none',
                  }}
                  className={cn(
                    'group relative flex h-[180px] w-[225px] max-w-full flex-none flex-col justify-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 shadow-xs transition-all',
                    'hover:border-primary/30 hover:shadow-sm',
                    'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                  )}
                >
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
                  />
                  <PersonWatermark record={item.record} />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
                  />
                  <div className="relative z-10 space-y-1.5">
                    {accessMethod ? (
                      <Badge
                        variant="secondary"
                        className="max-w-full truncate text-[10px] capitalize"
                      >
                        {formatAccessMethod(accessMethod)}
                      </Badge>
                    ) : null}
                    <p className="line-clamp-2 text-base font-medium tracking-tight text-balance">
                      {name}
                    </p>
                    {subtitle ? (
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {subtitle}
                      </p>
                    ) : null}
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      <GrantServerAccessDialog
        open={grantOpen}
        onOpenChange={setGrantOpen}
        serverId={serverId}
        serverLabel={serverLabel}
        serverRecord={serverRecord}
        onGranted={onCreated}
      />
    </>
  )
}