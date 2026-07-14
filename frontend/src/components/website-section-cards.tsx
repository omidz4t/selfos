import * as React from 'react'
import {
  IconCopy,
  IconEye,
  IconWorld,
} from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import { recordTitle } from '@/form-builder/values'
import type { Section } from '@/sections'
import { useWebsiteFetchInfo } from '@/hooks/use-website-fetch-info'
import { entityIdFrom } from '@/lib/entity-id'
import { websiteFetchInfoId } from '@/lib/website-fetch-info-api'
import { websiteFaviconFromRecord } from '@/lib/provider-favicon'
import { RecordTagsMenu } from '@/components/record-tags-menu'
import { copyText } from '@/lib/clipboard'
import { redactSensitiveRecord } from '@/lib/sensitive-fields'
import { cn } from '@/lib/utils'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type WebsiteSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}

function siteTypeLabel(row: Record<string, unknown>): string | null {
  const value = String(row.site_type ?? '').trim()
  return value || null
}

export function WebsiteSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: WebsiteSectionCardsProps) {
  const fetchInfo = useWebsiteFetchInfo()
  const [pendingId, setPendingId] = React.useState<string | null>(null)

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No websites yet.
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-4">
      {rows.map((row, index) => {
        const title = recordTitle(row)
        const favicon = websiteFaviconFromRecord(row)
        const siteType = siteTypeLabel(row)
        const validRecordId = entityIdFrom(row.id)
        const fetchableId = websiteFetchInfoId(row)
        const fetching = pendingId === fetchableId && fetchInfo.isPending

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
              'group relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 text-left shadow-xs transition-all',
              'hover:border-primary/30 hover:shadow-sm',
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
            )}
            onClick={() => onViewRecord?.(row)}
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
            />
            {favicon ? (
              <img
                src={favicon}
                alt=""
                aria-hidden
                className="pointer-events-none absolute -right-4 -bottom-4 size-40 object-contain opacity-[0.14] transition-opacity group-hover:opacity-[0.2]"
              />
            ) : (
              <IconWorld
                aria-hidden
                className="pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]"
                stroke={1}
              />
            )}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
            />
            <div className="relative z-10 min-w-0 space-y-1">
              <span className="line-clamp-2 text-base font-medium tracking-tight">
                {title}
              </span>
              {siteType ? (
                <span className="line-clamp-1 text-xs capitalize text-muted-foreground">
                  {siteType.replace(/_/g, ' ')}
                </span>
              ) : null}
            </div>
          </button>
        )

        return (
          <ContextMenu key={String(row.id ?? index)}>
            <ContextMenuTrigger asChild>{card}</ContextMenuTrigger>
            <ContextMenuContent className="w-56">
              <ContextMenuLabel className="max-w-48 truncate">
                {title}
              </ContextMenuLabel>
              <ContextMenuSeparator />
              {onViewRecord ? (
                <ContextMenuItem onSelect={() => onViewRecord(row)}>
                  <IconEye className="size-4" />
                  Open page
                </ContextMenuItem>
              ) : null}
              {fetchableId ? (
                <ContextMenuItem
                  disabled={fetching}
                  onSelect={() => {
                    setPendingId(fetchableId)
                    fetchInfo.mutate(fetchableId, {
                      onSettled: () => setPendingId(null),
                    })
                  }}
                >
                  <IconWorld className="size-4" />
                  {fetching ? 'Fetching favicon…' : 'Fetch favicon'}
                </ContextMenuItem>
              ) : null}
              {validRecordId ? (
                <ContextMenuItem
                  onSelect={() => copyText('Record ID', validRecordId)}
                >
                  <IconCopy className="size-4" />
                  Copy ID
                </ContextMenuItem>
              ) : null}
              <ContextMenuItem
                onSelect={() =>
                  copyText(
                    'Record JSON',
                    JSON.stringify(redactSensitiveRecord(row), null, 2),
                  )
                }
              >
                <IconCopy className="size-4" />
                Copy JSON
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem
                onSelect={() =>
                  copyText(
                    'Record path',
                    validRecordId
                      ? `/${section.id}/${validRecordId}`
                      : `/${section.id}`,
                  )
                }
              >
                <IconCopy className="size-4" />
                Copy record path
              </ContextMenuItem>
              <RecordTagsMenu
                taggableType={section.taggableType}
                taggableId={validRecordId ?? undefined}
                assignments={
                  validRecordId
                    ? (assignmentMap?.get(validRecordId) ?? [])
                    : undefined
                }
                assignmentsLoading={assignmentsLoading}
              />
            </ContextMenuContent>
          </ContextMenu>
        )
      })}
    </div>
  )
}