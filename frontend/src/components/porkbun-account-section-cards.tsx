import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  IconCoin,
  IconGlobe,
  IconKey,
  IconNotes,
  IconPig,
  IconShieldLock,
} from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import { recordTitle } from '@/form-builder/values'
import type { Section } from '@/sections'
import { usePorkbunAccountSync } from '@/hooks/use-porkbun-account-sync'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { apiGet } from '@/lib/api'
import { entityIdFrom, isEntityId } from '@/lib/entity-id'
import { porkbunAccountBalance } from '@/lib/porkbun-account-balance'
import { PorkbunBrandIcon } from '@/lib/porkbun-brand'
import { PorkbunAccountDeleteDialog } from '@/components/porkbun-account-delete-dialog'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type PorkbunAccountSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}

function authMethodLabel(row: Record<string, unknown>): string | null {
  const hasKey =
    row.api_key !== null &&
    row.api_key !== undefined &&
    String(row.api_key).trim() !== ''
  const hasSecret =
    row.secret_api_key !== null &&
    row.secret_api_key !== undefined &&
    String(row.secret_api_key).trim() !== ''

  if (hasKey && hasSecret) {
    return 'API key + secret'
  }
  if (hasKey) {
    return 'API key only'
  }
  if (hasSecret) {
    return 'Secret key only'
  }
  return null
}

function DetailRow({
  icon: Icon,
  children,
}: {
  icon: typeof IconGlobe
  children: React.ReactNode
}) {
  return (
    <div className="flex h-3.5 min-h-3.5 items-center gap-1.5 text-[11px] leading-none text-muted-foreground">
      <Icon className="size-3 shrink-0 opacity-70" stroke={1.75} />
      <span className="min-w-0 truncate">{children}</span>
    </div>
  )
}

function AccountTitle({ title }: { title: string }) {
  const at = title.indexOf('@')

  if (at <= 0 || at === title.length - 1) {
    return (
      <p
        className="line-clamp-2 break-all text-sm leading-tight font-medium tracking-tight"
        title={title}
      >
        {title}
      </p>
    )
  }

  const local = title.slice(0, at)
  const domain = title.slice(at + 1)

  return (
    <div className="h-9 overflow-hidden" title={title}>
      <p className="truncate text-sm leading-tight font-medium tracking-tight">
        {local}
      </p>
      <p className="truncate text-xs leading-tight text-muted-foreground">
        @{domain}
      </p>
    </div>
  )
}

export function PorkbunAccountSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: PorkbunAccountSectionCardsProps) {
  const { openRecord } = useEntityRecordPopup()
  const { sync, syncingAccountId } = usePorkbunAccountSync()
  const [deleteTarget, setDeleteTarget] = React.useState<{
    id: string
    label: string
  } | null>(null)
  const { data: domains = [] } = useQuery({
    queryKey: ['section-list', 'domains'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/domains'),
    staleTime: 30_000,
  })

  const domainCountByAccount = React.useMemo(() => {
    const counts = new Map<string, number>()
    for (const domain of domains) {
      const accountId = entityIdFrom(domain.porkbun_account_id)
      if (!accountId) {
        continue
      }
      counts.set(accountId, (counts.get(accountId) ?? 0) + 1)
    }
    return counts
  }, [domains])

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No Porkbun accounts yet. Use Add or the import wizard to connect one.
      </div>
    )
  }

  return (
    <>
      <div className="flex min-w-0 flex-wrap gap-4">
        {rows.map((row, index) => {
          const title = recordTitle(row)
          const validRecordId = entityIdFrom(row.id)
          const isActive = Boolean(row.is_active)
          const accountName = String(row.account_name ?? '').trim()
          const domainCount = validRecordId
            ? (domainCountByAccount.get(validRecordId) ?? 0)
            : 0
          const authMethod = authMethodLabel(row)
          const balance = porkbunAccountBalance(row)
          const notes = String(row.notes ?? '').trim()
          const canOpenPopup = Boolean(validRecordId && isEntityId(validRecordId))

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
                'hover:border-[#E91E8C]/35 hover:shadow-sm',
                'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                !isActive && 'border-border/80 opacity-90',
              )}
              onClick={(event) => {
                if (event.altKey && canOpenPopup && validRecordId) {
                  event.preventDefault()
                  event.stopPropagation()
                  openRecord(section.id, validRecordId)
                  return
                }
                onViewRecord?.(row)
              }}
              onKeyDown={(event) => {
                if (
                  event.altKey &&
                  event.key === 'Enter' &&
                  canOpenPopup &&
                  validRecordId
                ) {
                  event.preventDefault()
                  event.stopPropagation()
                  openRecord(section.id, validRecordId)
                }
              }}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-[#E91E8C]/[0.06]"
              />
              <IconPig
                aria-hidden
                className="pointer-events-none absolute -right-4 -bottom-4 size-40 text-[#E91E8C]/[0.14] transition-opacity group-hover:text-[#E91E8C]/[0.22]"
                stroke={1}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-card via-card/95 to-transparent"
              />

              <div className="relative z-10 flex h-full w-full flex-col">
                <div className="flex h-6 shrink-0 items-center justify-between gap-2">
                  <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-[#E91E8C]/25 bg-[#E91E8C]/10 px-2 py-0.5">
                    <PorkbunBrandIcon size="sm" />
                    <span className="truncate text-[10px] font-medium text-[#E91E8C]">
                      Porkbun
                    </span>
                  </div>
                  <Badge
                    variant={isActive ? 'default' : 'secondary'}
                    className={cn(
                      'h-5 shrink-0 px-1.5 text-[10px]',
                      isActive && 'bg-[#E91E8C]/90 hover:bg-[#E91E8C]/90',
                    )}
                  >
                    {isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <div className="mt-2 h-9 shrink-0">
                  <AccountTitle title={title} />
                </div>

                <div className="mt-auto space-y-1 pt-2">
                  <DetailRow icon={IconGlobe}>
                    {domainCount === 0
                      ? 'No domains linked'
                      : `${domainCount} domain${domainCount === 1 ? '' : 's'}`}
                  </DetailRow>
                  <DetailRow icon={IconShieldLock}>
                    {accountName ? (
                      <span className="truncate">{accountName}</span>
                    ) : (
                      '—'
                    )}
                  </DetailRow>
                  <DetailRow icon={IconCoin}>
                    {balance.display ??
                      (balance.isSynced ? '$0.00' : 'Balance not synced')}
                  </DetailRow>
                  <DetailRow icon={IconKey}>{authMethod ?? '—'}</DetailRow>
                  <DetailRow icon={IconNotes}>{notes || '—'}</DetailRow>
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
              onSync={
                validRecordId
                  ? () => {
                      if (syncingAccountId === validRecordId) {
                        return
                      }
                      sync(validRecordId)
                    }
                  : undefined
              }
              syncLabel={
                validRecordId && syncingAccountId === validRecordId
                  ? 'Syncing…'
                  : 'Sync from Porkbun'
              }
              onDelete={
                validRecordId
                  ? () =>
                      setDeleteTarget({
                        id: validRecordId,
                        label: title,
                      })
                  : undefined
              }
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
      <PorkbunAccountDeleteDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
          }
        }}
        accountId={deleteTarget?.id ?? null}
        accountLabel={deleteTarget?.label ?? ''}
      />
    </>
  )
}