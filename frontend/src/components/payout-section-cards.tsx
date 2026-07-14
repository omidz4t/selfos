import * as React from 'react'
import {
  IconCalendarDue,
  IconCashBanknote,
  IconFolder,
  IconRepeat,
} from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { TagAssignment } from '@/form-builder/tags'

import type { Section } from '@/sections'
import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import { formatAmount } from '@/lib/finance-calendar'
import { dayOfMonthOrdinal } from '@/lib/payment-day'
import { PersonAvatar, personName } from '@/lib/person-visual'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 260
const CARD_HEIGHT = 210

type PayoutSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  assignmentMap?: Map<string, TagAssignment[]>
  assignmentsLoading?: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}

function str(row: Record<string, unknown>, key: string): string {
  const value = row[key]
  return typeof value === 'string' ? value.trim() : ''
}

function frequencyLabel(frequency: string): string {
  switch (frequency.toLowerCase()) {
    case 'weekly':
      return 'Weekly'
    case 'biweekly':
    case 'bi-weekly':
      return 'Biweekly'
    case 'monthly':
      return 'Monthly'
    case 'quarterly':
      return 'Quarterly'
    case 'yearly':
    case 'annual':
    case 'annually':
      return 'Yearly'
    case 'one_time':
    case 'onetime':
    case 'one-time':
    case 'once':
      return 'One-time'
    default:
      return frequency ? frequency.replace(/_/g, ' ') : 'Monthly'
  }
}

function statusLabel(status: string): string {
  if (!status) return 'Active'
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase()
}

function statusStyles(status: string): {
  badge: string
  accent: string
  ring: string
} {
  switch (status.toLowerCase()) {
    case 'active':
      return {
        badge:
          'border-teal-500/30 bg-teal-500/10 text-teal-900 dark:text-teal-200',
        accent: 'from-teal-500/16 via-teal-500/6 to-transparent',
        ring: 'hover:border-teal-500/40',
      }
    case 'paused':
      return {
        badge:
          'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200',
        accent: 'from-amber-500/15 via-amber-500/5 to-transparent',
        ring: 'hover:border-amber-500/35',
      }
    case 'ended':
    case 'cancelled':
    case 'canceled':
      return {
        badge:
          'border-muted-foreground/25 bg-muted/50 text-muted-foreground',
        accent: 'from-muted/40 via-muted/20 to-transparent',
        ring: 'hover:border-border',
      }
    default:
      return {
        badge: 'border-border/60 bg-muted/40 text-muted-foreground',
        accent: 'from-teal-500/10 via-teal-500/5 to-transparent',
        ring: 'hover:border-teal-500/30',
      }
  }
}

function monthlyEquivalent(amount: number, frequency: string): number {
  switch (frequency.toLowerCase()) {
    case 'weekly':
      return (amount * 52) / 12
    case 'biweekly':
    case 'bi-weekly':
    case 'fortnightly':
      return (amount * 26) / 12
    case 'quarterly':
      return amount / 3
    case 'yearly':
    case 'annual':
    case 'annually':
      return amount / 12
    case 'one_time':
    case 'onetime':
    case 'one-time':
    case 'once':
      return 0
    case 'monthly':
    default:
      return amount
  }
}

function formatDateLabel(value: string): string | null {
  if (!value) return null
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return value
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  )
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function isPastDate(value: string): boolean {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return false
  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  return match[0] < todayKey
}

function paymentDayFromRow(row: Record<string, unknown>): number | null {
  const raw = row.payment_day
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= 31) {
    return raw
  }
  if (typeof raw === 'string' && raw.trim()) {
    const n = Number(raw.trim())
    if (Number.isInteger(n) && n >= 1 && n <= 31) return n
  }
  return null
}

function SummaryChip({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="min-w-0 w-full rounded-xl border border-border/60 bg-card px-4 py-3 shadow-xs sm:w-[200px] sm:flex-none sm:max-w-[200px]">
      <div className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </div>
      <div className="mt-1 truncate text-xl font-semibold tabular-nums tracking-tight">
        {value}
      </div>
      {hint ? (
        <div className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</div>
      ) : null}
    </div>
  )
}

export function PayoutSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: PayoutSectionCardsProps) {
  const { data: people = [] } = useQuery({
    queryKey: ['section-list', 'people'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/people'),
    staleTime: 60_000,
  })
  const { data: projects = [] } = useQuery({
    queryKey: ['section-list', 'projects'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/projects'),
    staleTime: 60_000,
  })

  const peopleById = React.useMemo(() => {
    const map = new Map<string, Record<string, unknown>>()
    for (const person of people) {
      const id = entityIdFrom(person.id)
      if (id) map.set(id, person)
    }
    return map
  }, [people])

  const projectsById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const project of projects) {
      const id = entityIdFrom(project.id)
      const name = str(project, 'name')
      if (id && name) map.set(id, name)
    }
    return map
  }, [projects])

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No payouts yet. Track money you send to people for project work.
      </div>
    )
  }

  const activeRows = rows.filter((row) => {
    const status = str(row, 'status').toLowerCase() || 'active'
    return status === 'active'
  })

  const monthlyTotal = activeRows.reduce((sum, row) => {
    const amount = Number(row.amount)
    if (!Number.isFinite(amount)) return sum
    return (
      sum + monthlyEquivalent(amount, str(row, 'frequency') || 'monthly')
    )
  }, 0)

  const primaryCurrency =
    activeRows.map((row) => str(row, 'currency') || 'USD').find(Boolean) ??
    'USD'

  const monthlyLabel =
    formatAmount(monthlyTotal, primaryCurrency) ??
    `$${monthlyTotal.toFixed(2)}`

  const dueSoon = activeRows.filter((row) => {
    const next = str(row, 'next_payment_date')
    if (!next) return false
    const match = next.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!match) return false
    const today = new Date()
    const inTwoWeeks = new Date(today)
    inTwoWeeks.setDate(today.getDate() + 14)
    const endKey = `${inTwoWeeks.getFullYear()}-${String(inTwoWeeks.getMonth() + 1).padStart(2, '0')}-${String(inTwoWeeks.getDate()).padStart(2, '0')}`
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    return match[0] >= todayKey && match[0] <= endKey
  }).length

  return (
    <div className="space-y-4">
      <div className="flex max-w-3xl flex-col gap-3 sm:flex-row sm:flex-wrap">
        <SummaryChip
          label="Payouts"
          value={String(rows.length)}
          hint={`${activeRows.length} active`}
        />
        <SummaryChip
          label="Est. monthly"
          value={monthlyLabel}
          hint="Normalized from active schedules"
        />
        <SummaryChip
          label="Due soon"
          value={String(dueSoon)}
          hint="Next payment in 14 days"
        />
      </div>

      <div className="flex min-w-0 flex-wrap gap-4">
        {rows.map((row, index) => {
          const name = str(row, 'name') || 'Untitled payout'
          const status = str(row, 'status') || 'active'
          const frequency = str(row, 'frequency') || 'monthly'
          const amountLabel =
            formatAmount(row.amount, str(row, 'currency') || 'USD') ?? '—'
          const personId = entityIdFrom(row.person_id)
          const person = personId ? peopleById.get(personId) : undefined
          const personLabel = person ? personName(person) : null
          const projectId = entityIdFrom(row.project_id)
          const projectLabel = projectId
            ? (projectsById.get(projectId) ?? null)
            : null
          const paymentDay = paymentDayFromRow(row)
          const nextPayment = str(row, 'next_payment_date')
          const nextLabel = formatDateLabel(nextPayment)
          const pastDue = nextPayment ? isPastDate(nextPayment) : false
          const description = str(row, 'description')
          const styles = statusStyles(status)
          const validRecordId = entityIdFrom(row.id)
          const dimmed =
            status.toLowerCase() === 'ended' ||
            status.toLowerCase() === 'cancelled' ||
            status.toLowerCase() === 'canceled'

          const scheduleHint = paymentDay
            ? `${dayOfMonthOrdinal(paymentDay)} · ${frequencyLabel(frequency)}`
            : frequencyLabel(frequency)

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
                'group relative flex h-[210px] w-[260px] max-w-full flex-none flex-col overflow-hidden rounded-2xl border border-border/70 bg-card px-4 py-3.5 text-left shadow-xs transition-all',
                styles.ring,
                'hover:shadow-sm',
                'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                dimmed && 'opacity-80',
              )}
              onClick={() => onViewRecord?.(row)}
              title="Click to open · Alt+click to preview"
            >
              <div
                aria-hidden
                className={cn(
                  'pointer-events-none absolute inset-0 bg-gradient-to-br',
                  styles.accent,
                )}
              />
              <IconCashBanknote
                aria-hidden
                className="pointer-events-none absolute -right-5 -bottom-5 size-36 text-teal-600/[0.07] transition-opacity group-hover:text-teal-600/[0.12] dark:text-teal-400/[0.10] dark:group-hover:text-teal-400/[0.16]"
                stroke={1}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-card via-card/90 to-transparent"
              />

              <div className="relative z-10 flex h-full w-full flex-col">
                <div className="flex shrink-0 items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    {person ? (
                      <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-teal-500/20 bg-teal-500/10 ring-1 ring-teal-500/10">
                        <PersonAvatar record={person} size="md" />
                      </span>
                    ) : (
                      <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/50">
                        <IconCashBanknote
                          className="size-5 text-muted-foreground"
                          stroke={1.5}
                        />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="line-clamp-1 text-sm font-semibold leading-snug tracking-tight">
                        {name}
                      </div>
                      {personLabel ? (
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                          {personLabel}
                        </p>
                      ) : description ? (
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                          {description}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      'shrink-0 border text-[10px] font-medium capitalize',
                      styles.badge,
                    )}
                  >
                    {statusLabel(status)}
                  </Badge>
                </div>

                <div className="mt-3 flex min-h-0 flex-1 flex-col justify-center">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-semibold tabular-nums tracking-tight">
                      {amountLabel}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <IconRepeat
                      className="size-3.5 shrink-0 opacity-70"
                      stroke={1.75}
                    />
                    <span className="truncate">{scheduleHint}</span>
                  </div>
                </div>

                <div className="mt-auto space-y-1.5 border-t border-border/50 pt-2.5">
                  {nextLabel ? (
                    <div
                      className={cn(
                        'flex items-center gap-1.5 text-[11px]',
                        pastDue
                          ? 'text-rose-600 dark:text-rose-300'
                          : 'text-muted-foreground',
                      )}
                    >
                      <IconCalendarDue
                        className="size-3.5 shrink-0 opacity-70"
                        stroke={1.75}
                      />
                      <span className="min-w-0 truncate">
                        {pastDue ? 'Due ' : 'Next '}
                        {nextLabel}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/80">
                      <IconCalendarDue
                        className="size-3.5 shrink-0 opacity-70"
                        stroke={1.75}
                      />
                      <span>No next payment date</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {projectLabel ? (
                      <>
                        <IconFolder
                          className="size-3.5 shrink-0 opacity-70"
                          stroke={1.75}
                        />
                        <span className="min-w-0 truncate">{projectLabel}</span>
                      </>
                    ) : (
                      <>
                        <IconCashBanknote
                          className="size-3.5 shrink-0 opacity-70"
                          stroke={1.75}
                        />
                        <span className="min-w-0 truncate">
                          {description || 'People payout'}
                        </span>
                      </>
                    )}
                  </div>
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
    </div>
  )
}
