import {
  IconBell,
  IconCalendarDue,
  IconCategory,
  IconCreditCard,
  IconRefresh,
  IconRepeat,
} from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import type { Section } from '@/sections'
import { entityIdFrom } from '@/lib/entity-id'
import { formatAmount } from '@/lib/finance-calendar'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 240
const CARD_HEIGHT = 196

type SubscriptionSectionCardsProps = {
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

function subscriptionName(row: Record<string, unknown>): string {
  return str(row, 'name') || 'Untitled subscription'
}

function billingCycleLabel(cycle: string): string {
  switch (cycle.toLowerCase()) {
    case 'weekly':
      return 'Weekly'
    case 'monthly':
      return 'Monthly'
    case 'quarterly':
      return 'Quarterly'
    case 'yearly':
      return 'Yearly'
    default:
      return cycle ? cycle.replace(/_/g, ' ') : 'Monthly'
  }
}

function statusLabel(status: string): string {
  if (!status) {
    return 'Active'
  }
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
          'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
        accent: 'from-emerald-500/15 via-emerald-500/5 to-transparent',
        ring: 'hover:border-emerald-500/35',
      }
    case 'trial':
      return {
        badge:
          'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200',
        accent: 'from-sky-500/15 via-sky-500/5 to-transparent',
        ring: 'hover:border-sky-500/35',
      }
    case 'paused':
      return {
        badge:
          'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200',
        accent: 'from-amber-500/15 via-amber-500/5 to-transparent',
        ring: 'hover:border-amber-500/35',
      }
    case 'cancelled':
    case 'canceled':
      return {
        badge:
          'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200',
        accent: 'from-rose-500/12 via-rose-500/5 to-transparent',
        ring: 'hover:border-rose-500/30',
      }
    default:
      return {
        badge: 'border-border/60 bg-muted/40 text-muted-foreground',
        accent: 'from-primary/10 via-primary/5 to-transparent',
        ring: 'hover:border-primary/30',
      }
  }
}

/** Normalize recurring cost to an approximate monthly amount. */
function monthlyEquivalent(amount: number, cycle: string): number {
  switch (cycle.toLowerCase()) {
    case 'weekly':
      return (amount * 52) / 12
    case 'quarterly':
      return amount / 3
    case 'yearly':
      return amount / 12
    case 'monthly':
    default:
      return amount
  }
}

function formatDateLabel(value: string): string | null {
  if (!value) {
    return null
  }
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) {
    return value
  }
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (Number.isNaN(date.getTime())) {
    return value
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function isPastDate(value: string): boolean {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) {
    return false
  }
  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  return match[0] < todayKey
}

function isWithinDays(value: string, days: number): boolean {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) {
    return false
  }
  const today = new Date()
  const end = new Date(today)
  end.setDate(today.getDate() + days)
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const endKey = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`
  return match[0] >= todayKey && match[0] <= endKey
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

export function SubscriptionSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: SubscriptionSectionCardsProps) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No subscriptions yet. Track SaaS, media, and other recurring bills here.
      </div>
    )
  }

  const activeRows = rows.filter((row) => {
    const status = str(row, 'status').toLowerCase() || 'active'
    return status === 'active' || status === 'trial'
  })

  const monthlyTotal = activeRows.reduce((sum, row) => {
    const amount = Number(row.amount)
    if (!Number.isFinite(amount)) {
      return sum
    }
    return sum + monthlyEquivalent(amount, str(row, 'billing_cycle') || 'monthly')
  }, 0)

  const primaryCurrency =
    activeRows
      .map((row) => str(row, 'currency') || 'USD')
      .find(Boolean) ?? 'USD'

  const monthlyLabel =
    formatAmount(monthlyTotal, primaryCurrency) ??
    `$${monthlyTotal.toFixed(2)}`

  return (
    <div className="space-y-4">
      <div className="flex max-w-3xl flex-col gap-3 sm:flex-row sm:flex-wrap">
        <SummaryChip
          label="Subscriptions"
          value={String(rows.length)}
          hint={`${activeRows.length} active or trial`}
        />
        <SummaryChip
          label="Est. monthly"
          value={monthlyLabel}
          hint="Normalized from active / trial cycles"
        />
        <SummaryChip
          label="Next due soon"
          value={String(
            activeRows.filter((row) => {
              const next = str(row, 'next_billing_date')
              return next ? isWithinDays(next, 14) : false
            }).length,
          )}
          hint="Billing in the next 14 days"
        />
        <SummaryChip
          label="Cancel reminders"
          value={String(
            activeRows.filter((row) => {
              const reminder = str(row, 'cancel_reminder_date')
              return reminder ? isWithinDays(reminder, 14) : false
            }).length,
          )}
          hint="Review / cancel in the next 14 days"
        />
      </div>

      <div className="flex min-w-0 flex-wrap gap-4">
        {rows.map((row, index) => {
          const name = subscriptionName(row)
          const status = str(row, 'status') || 'active'
          const cycle = str(row, 'billing_cycle') || 'monthly'
          const amountLabel =
            formatAmount(row.amount, str(row, 'currency') || 'USD') ?? '—'
          const category = str(row, 'category')
          const nextBilling = str(row, 'next_billing_date')
          const nextLabel = formatDateLabel(nextBilling)
          const pastDue = nextBilling ? isPastDate(nextBilling) : false
          const cancelReminder = str(row, 'cancel_reminder_date')
          const cancelReminderLabel = formatDateLabel(cancelReminder)
          const cancelReminderPast = cancelReminder
            ? isPastDate(cancelReminder)
            : false
          const autoRenew = Boolean(row.auto_renew)
          const description = str(row, 'description')
          const styles = statusStyles(status)
          const validRecordId = entityIdFrom(row.id)
          const dimmed =
            status.toLowerCase() === 'cancelled' ||
            status.toLowerCase() === 'canceled'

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
                'group relative flex h-[196px] w-[240px] max-w-full flex-none flex-col overflow-hidden rounded-2xl border border-border/70 bg-card px-4 py-3.5 text-left shadow-xs transition-all',
                styles.ring,
                'hover:shadow-sm',
                'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                dimmed && 'opacity-80',
              )}
              onClick={() => onViewRecord?.(row)}
            >
              <div
                aria-hidden
                className={cn(
                  'pointer-events-none absolute inset-0 bg-gradient-to-br',
                  styles.accent,
                )}
              />
              <IconCreditCard
                aria-hidden
                className="pointer-events-none absolute -right-4 -bottom-4 size-36 text-foreground/[0.04] transition-opacity group-hover:text-foreground/[0.07]"
                stroke={1}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-card via-card/90 to-transparent"
              />

              <div className="relative z-10 flex h-full w-full flex-col">
                <div className="flex shrink-0 items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="line-clamp-2 text-sm font-semibold leading-snug tracking-tight">
                      {name}
                    </div>
                    {description ? (
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                        {description}
                      </p>
                    ) : null}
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
                    <IconRepeat className="size-3.5 shrink-0 opacity-70" stroke={1.75} />
                    <span className="truncate">
                      {billingCycleLabel(cycle)}
                      {autoRenew ? ' · auto-renew' : ' · no auto-renew'}
                    </span>
                  </div>
                </div>

                <div className="mt-auto space-y-1.5 border-t border-border/50 pt-2.5">
                  {cancelReminderLabel ? (
                    <div
                      className={cn(
                        'flex items-center gap-1.5 text-[11px]',
                        cancelReminderPast
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-amber-700/90 dark:text-amber-200/90',
                      )}
                    >
                      <IconBell
                        className="size-3.5 shrink-0 opacity-80"
                        stroke={1.75}
                      />
                      <span className="min-w-0 truncate">
                        {cancelReminderPast ? 'Cancel by ' : 'Review by '}
                        {cancelReminderLabel}
                      </span>
                    </div>
                  ) : null}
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
                      <span>No next billing date</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {category ? (
                      <>
                        <IconCategory
                          className="size-3.5 shrink-0 opacity-70"
                          stroke={1.75}
                        />
                        <span className="min-w-0 truncate capitalize">
                          {category}
                        </span>
                      </>
                    ) : (
                      <>
                        <IconRefresh
                          className="size-3.5 shrink-0 opacity-70"
                          stroke={1.75}
                        />
                        <span className="min-w-0 truncate">
                          {autoRenew ? 'Renews automatically' : 'Manual renew'}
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
