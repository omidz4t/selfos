import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  IconCalendarTime,
  IconGlobe,
  IconKey,
  IconNotes,
  IconServer,
  IconUser,
} from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import { recordTitle } from '@/form-builder/values'
import type { Section } from '@/sections'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { useOvhAccountSync } from '@/hooks/use-ovh-account-sync'
import { apiGet } from '@/lib/api'
import { entityIdFrom, isEntityId } from '@/lib/entity-id'
import { OvhBrandIcon, ovhBrandColor } from '@/lib/ovh-brand'
import { brandForProviderSection } from '@/lib/provider-section-brand'
import { OvhAccountDeleteDialog } from '@/components/ovh-account-delete-dialog'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import {
  formatOvhKeyExpiryLabel,
  ovhKeyExpiryStatus,
} from '@/lib/ovh-key-expiry'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type OvhAccountSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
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

function AccountEmail({ email }: { email: string }) {
  const at = email.indexOf('@')

  if (at <= 0 || at === email.length - 1) {
    return (
      <p
        className="line-clamp-2 break-all text-sm leading-tight font-medium tracking-tight"
        title={email}
      >
        {email}
      </p>
    )
  }

  const local = email.slice(0, at)
  const domain = email.slice(at + 1)

  return (
    <div className="h-9 overflow-hidden" title={email}>
      <p className="truncate text-sm leading-tight font-medium tracking-tight">
        {local}
      </p>
      <p className="truncate text-xs leading-tight text-muted-foreground">
        @{domain}
      </p>
    </div>
  )
}

const ovhBrand = brandForProviderSection('ovh-accounts')

export function OvhAccountSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: OvhAccountSectionCardsProps) {
  const { openRecord } = useEntityRecordPopup()
  const { sync, syncingAccountId } = useOvhAccountSync()
  const [deleteTarget, setDeleteTarget] = React.useState<{
    id: string
    label: string
  } | null>(null)
  const { data: servers = [] } = useQuery({
    queryKey: ['section-list', 'servers'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/servers'),
    staleTime: 30_000,
  })

  const serverCountByAccount = React.useMemo(() => {
    const counts = new Map<string, number>()
    for (const server of servers) {
      const accountId = entityIdFrom(server.ovh_account_id)
      if (!accountId) {
        continue
      }
      counts.set(accountId, (counts.get(accountId) ?? 0) + 1)
    }
    return counts
  }, [servers])

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No OVH accounts yet. Use Add or the import wizard to connect one.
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
        const endpoint = String(row.endpoint ?? '').trim()
        const serverCount = validRecordId
          ? (serverCountByAccount.get(validRecordId) ?? 0)
          : 0
        const notes = String(row.notes ?? '').trim()
        const hasCredentials =
          String(row.application_key ?? '').trim() !== '' &&
          String(row.application_secret ?? '').trim() !== '' &&
          String(row.consumer_key ?? '').trim() !== ''
        const keyExpiry = String(row.consumer_key_expires_at ?? '').trim()
        const keyExpiryStatus = ovhKeyExpiryStatus(keyExpiry || null)
        const keyExpiryLabel = keyExpiry
          ? formatOvhKeyExpiryLabel(keyExpiry)
          : 'No expiry set'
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
              ovhBrand?.hoverBorderClass,
              'hover:shadow-sm',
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
          >
            <div
              aria-hidden
              className={cn(
                'pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors',
                ovhBrand?.hoverGradientClass,
              )}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -right-4 -bottom-4 opacity-[0.14] transition-opacity group-hover:opacity-[0.22]"
            >
              <OvhBrandIcon className="size-40" />
            </div>
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-card via-card/95 to-transparent"
            />

            <div className="relative z-10 flex h-full w-full flex-col">
              <div className="flex h-6 shrink-0 items-center justify-between gap-2">
                <div
                  className="inline-flex min-w-0 items-center gap-1.5 rounded-full border px-2 py-0.5"
                  style={{
                    borderColor: `${ovhBrandColor}40`,
                    backgroundColor: `${ovhBrandColor}18`,
                    color: ovhBrandColor,
                  }}
                >
                  <OvhBrandIcon size="sm" />
                  <span className="truncate text-[10px] font-medium">OVH</span>
                </div>
                <Badge
                  variant={isActive ? 'default' : 'secondary'}
                  className="h-5 shrink-0 px-1.5 text-[10px]"
                  style={
                    isActive
                      ? { backgroundColor: `${ovhBrandColor}e6` }
                      : undefined
                  }
                >
                  {isActive ? 'Active' : 'Inactive'}
                </Badge>
              </div>

              <div className="mt-2 h-9 shrink-0">
                <AccountEmail email={title} />
              </div>

              <div className="mt-auto space-y-1 pt-2">
                <DetailRow icon={IconServer}>
                  {serverCount === 0
                    ? 'No servers linked'
                    : `${serverCount} server${serverCount === 1 ? '' : 's'}`}
                </DetailRow>
                <DetailRow icon={IconUser}>
                  {accountName || '—'}
                </DetailRow>
                <DetailRow icon={IconGlobe}>
                  {endpoint || '—'}
                </DetailRow>
                <DetailRow icon={IconKey}>
                  {hasCredentials ? 'API keys' : '—'}
                </DetailRow>
                <DetailRow icon={IconCalendarTime}>
                  <span
                    className={cn(
                      keyExpiryStatus === 'expired' && 'text-destructive',
                      keyExpiryStatus === 'soon' && 'text-amber-600 dark:text-amber-400',
                    )}
                  >
                    {keyExpiryStatus === 'expired'
                      ? `Key expired ${keyExpiryLabel}`
                      : keyExpiryStatus === 'soon'
                        ? `Key expires ${keyExpiryLabel}`
                        : keyExpiry
                          ? `Key expires ${keyExpiryLabel}`
                          : 'Key expiry unknown'}
                  </span>
                </DetailRow>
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
                : 'Sync from OVH'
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
    <OvhAccountDeleteDialog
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