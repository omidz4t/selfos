import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  IconKey,
  IconMail,
  IconNotes,
  IconShieldLock,
} from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import { recordTitle } from '@/form-builder/values'
import type { Section } from '@/sections'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { apiGet } from '@/lib/api'
import { entityIdFrom, isEntityId } from '@/lib/entity-id'
import { providerFaviconFromRecord } from '@/lib/provider-favicon'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 225
const CARD_HEIGHT = 180

type ProviderAccountSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}

function hasSecret(value: unknown): boolean {
  return (
    value !== null &&
    value !== undefined &&
    String(value).trim() !== ''
  )
}

function credentialsLabel(row: Record<string, unknown>): string | null {
  const parts: string[] = []
  if (hasSecret(row.api_key)) {
    parts.push('API key')
  }
  if (hasSecret(row.api_secret)) {
    parts.push('Secret')
  }
  if (Boolean(row.totp_enabled)) {
    parts.push('TOTP')
  }
  if (parts.length === 0) {
    return null
  }
  return parts.join(' · ')
}

function DetailRow({
  icon: Icon,
  children,
}: {
  icon: typeof IconMail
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

export function ProviderAccountSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: ProviderAccountSectionCardsProps) {
  const { openRecord } = useEntityRecordPopup()
  const { data: providers = [] } = useQuery({
    queryKey: ['section-list', 'providers'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/providers'),
    staleTime: 30_000,
  })

  const providerById = React.useMemo(() => {
    const map = new Map<string, Record<string, unknown>>()
    for (const provider of providers) {
      const id = entityIdFrom(provider.id)
      if (id) {
        map.set(id, provider)
      }
    }
    return map
  }, [providers])

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No provider accounts found.
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-4">
      {rows.map((row, index) => {
        const title = recordTitle(row)
        const validRecordId = entityIdFrom(row.id)
        const isActive = Boolean(row.is_active)
        const providerId = entityIdFrom(row.provider_id)
        const provider = providerId ? providerById.get(providerId) : undefined
        const providerName = provider ? String(provider.name ?? 'Provider') : null
        const favicon = providerFaviconFromRecord(provider)
        const accountEmail = String(row.account_email ?? '').trim()
        const accountName = String(row.account_name ?? '').trim()
        const credentials = credentialsLabel(row)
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
              'hover:border-primary/30 hover:shadow-sm',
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
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
            />
            {favicon ? (
              <img
                src={favicon}
                alt=""
                aria-hidden
                className="pointer-events-none absolute -right-4 -bottom-4 size-40 object-contain opacity-[0.14] transition-opacity group-hover:opacity-[0.2]"
              />
            ) : null}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-card via-card/95 to-transparent"
            />

            <div className="relative z-10 flex h-full w-full flex-col">
              <div className="flex h-6 shrink-0 items-center justify-between gap-2">
                {providerName ? (
                  <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-2 py-0.5">
                    {favicon ? (
                      <img
                        src={favicon}
                        alt=""
                        aria-hidden
                        className="size-3 shrink-0 rounded-sm object-contain"
                      />
                    ) : null}
                    <span className="truncate text-[10px] font-medium text-foreground/80">
                      {providerName}
                    </span>
                  </div>
                ) : (
                  <span className="text-[10px] text-muted-foreground">
                    No provider
                  </span>
                )}
                <Badge
                  variant={isActive ? 'default' : 'secondary'}
                  className="h-5 shrink-0 px-1.5 text-[10px]"
                >
                  {isActive ? 'Active' : 'Inactive'}
                </Badge>
              </div>

              <div className="mt-2 h-9 shrink-0">
                {accountName ? (
                  <p
                    className="line-clamp-2 text-sm leading-tight font-medium tracking-tight"
                    title={accountName}
                  >
                    {accountName}
                  </p>
                ) : (
                  <AccountEmail email={accountEmail || title} />
                )}
              </div>

              <div className="mt-auto space-y-1 pt-2">
                {accountName && accountEmail ? (
                  <DetailRow icon={IconMail}>{accountEmail}</DetailRow>
                ) : null}
                <DetailRow icon={IconKey}>
                  {credentials ?? 'No credentials'}
                </DetailRow>
                <DetailRow icon={IconShieldLock}>
                  {Boolean(row.totp_enabled) ? '2FA enabled' : '2FA off'}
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