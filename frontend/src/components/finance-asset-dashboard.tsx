import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  IconAlertTriangle,
  IconArrowDownLeft,
  IconArrowRight,
  IconArrowUpRight,
  IconArrowsExchange,
  IconBuildingBank,
  IconCalendar,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCoin,
  IconDots,
  IconEye,
  IconReceipt2,
  IconRefresh,
  IconWallet,
} from '@tabler/icons-react'

import { EntityRecordLink } from '@/components/entity-record-link'
import { SectionLink } from '@/components/section-link'
import { TransactionCategoryButton } from '@/components/transaction-category-sheet'
import { CurrencyIcon } from '@/components/currency-icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  summarizePayloadForMonth,
  useFinanceAssetDashboard,
  useUpdateTransactionCategory,
  useUpdateTransactionIgnored,
  useUpdateTransactionNotes,
} from '@/hooks/use-finance-asset-dashboard'
import {
  buildDashboardMonthOptions,
  dashboardMonthKey,
  formatCryptoAmount,
  formatMonthKeyLabel,
  formatTxTimestamp,
  formatUsdDashboard,
  monthKeyToDate,
  type RecentTransactionRow,
} from '@/lib/finance-asset-dashboard'
import { collectCategories } from '@/lib/transaction-categories'
import { addMonths, normalizeCalendarMonth } from '@/lib/finance-calendar'
import { notify } from '@/lib/notifications'
import { networkLabel } from '@/lib/wallet-api'
import { cn } from '@/lib/utils'

function KpiCard({
  label,
  value,
  icon: Icon,
  tone = 'default',
  hint,
}: {
  label: string
  value: string
  icon: typeof IconWallet
  tone?: 'default' | 'wealth' | 'cost' | 'income'
  hint?: string
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border px-5 py-4 shadow-xs',
        tone === 'wealth' &&
          'border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-card to-card',
        tone === 'income' &&
          'border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-card to-card',
        tone === 'cost' &&
          'border-rose-500/25 bg-gradient-to-br from-rose-500/10 via-card to-card',
        tone === 'default' && 'border-border/60 bg-card',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
            {label}
          </div>
          <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
            {value}
          </div>
          {hint ? (
            <div className="mt-1 truncate text-[11px] text-muted-foreground">
              {hint}
            </div>
          ) : null}
        </div>
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl border',
            (tone === 'wealth' || tone === 'income') &&
              'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
            tone === 'cost' &&
              'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-300',
            tone === 'default' && 'border-border/60 bg-muted/40 text-muted-foreground',
          )}
        >
          <Icon className="size-5" stroke={1.75} />
        </div>
      </div>
    </div>
  )
}

function directionMeta(direction: string): {
  label: string
  icon: typeof IconArrowDownLeft
  className: string
  amountClass: string
  sign: string
} {
  switch (direction.toLowerCase()) {
    case 'in':
      return {
        label: 'In',
        icon: IconArrowDownLeft,
        className:
          'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
        amountClass: 'text-emerald-700 dark:text-emerald-300',
        sign: '+',
      }
    case 'out':
      return {
        label: 'Out',
        icon: IconArrowUpRight,
        className:
          'border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-200',
        amountClass: 'text-rose-700 dark:text-rose-300',
        sign: '−',
      }
    default:
      return {
        label: direction || 'Tx',
        icon: IconArrowsExchange,
        className: 'border-border/60 bg-muted/40 text-muted-foreground',
        amountClass: 'text-foreground',
        sign: '',
      }
  }
}

function TransactionNotesField({
  tx,
  onSaved,
}: {
  tx: RecentTransactionRow
  onSaved?: () => void
}) {
  const [value, setValue] = React.useState(tx.notes)
  const [dirty, setDirty] = React.useState(false)
  const mutation = useUpdateTransactionNotes()

  React.useEffect(() => {
    setValue(tx.notes)
    setDirty(false)
  }, [tx.id, tx.notes])

  const save = () => {
    const next = value.trim()
    if (next === tx.notes.trim()) {
      setDirty(false)
      return
    }
    mutation.mutate(
      { id: tx.id, notes: next },
      {
        onSuccess: () => {
          notify.success('Description saved')
          setDirty(false)
          onSaved?.()
        },
        onError: (err) => {
          notify.error(
            err instanceof Error ? err.message : 'Failed to save description',
          )
        },
      },
    )
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <Input
        value={value}
        placeholder="Add description…"
        className="h-8 min-w-0 flex-1 text-xs"
        disabled={mutation.isPending}
        onChange={(event) => {
          setValue(event.target.value)
          setDirty(true)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            save()
          }
          if (event.key === 'Escape') {
            setValue(tx.notes)
            setDirty(false)
          }
        }}
        onBlur={() => {
          if (dirty) save()
        }}
      />
      {dirty || mutation.isPending ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 shrink-0 px-2"
          disabled={mutation.isPending}
          onClick={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <IconCheck className="size-3.5" />
        </Button>
      ) : null}
    </div>
  )
}

type FinanceAssetDashboardProps = {
  /** Selected calendar month `YYYY-MM` (from URL search). */
  monthKey?: string
  /** Push a new month into the URL so browser Back works. */
  onMonthKeyChange?: (monthKey: string) => void
}

export function FinanceAssetDashboard({
  monthKey: monthKeyProp,
  onMonthKeyChange,
}: FinanceAssetDashboardProps) {
  const query = useFinanceAssetDashboard()
  const categoryMutation = useUpdateTransactionCategory()
  const ignoredMutation = useUpdateTransactionIgnored()
  const [localMonthKey, setLocalMonthKey] = React.useState(
    () => monthKeyProp ?? dashboardMonthKey(),
  )

  // Prefer controlled URL month; fall back to local state (e.g. embed without route).
  const monthKey = monthKeyProp ?? localMonthKey

  function setMonthKey(next: string) {
    if (onMonthKeyChange) {
      onMonthKeyChange(next)
    } else {
      setLocalMonthKey(next)
    }
  }

  // Sync local state if parent prop changes (back/forward).
  React.useEffect(() => {
    if (monthKeyProp) {
      setLocalMonthKey(monthKeyProp)
    }
  }, [monthKeyProp])

  const monthOptions = React.useMemo(
    () => buildDashboardMonthOptions(query.data?.transactions ?? []),
    [query.data?.transactions],
  )

  // Keep the selected month in the option list (e.g. after data loads).
  React.useEffect(() => {
    if (monthOptions.length === 0) return
    if (!monthOptions.includes(monthKey)) {
      const fallback = monthOptions[0] ?? dashboardMonthKey()
      if (onMonthKeyChange) {
        onMonthKeyChange(fallback)
      } else {
        setLocalMonthKey(fallback)
      }
    }
  }, [monthOptions, monthKey, onMonthKeyChange])

  const selectedMonth = React.useMemo(
    () => normalizeCalendarMonth(monthKeyToDate(monthKey)),
    [monthKey],
  )

  const data = React.useMemo(() => {
    if (!query.data) return undefined
    return summarizePayloadForMonth(query.data, selectedMonth)
  }, [query.data, selectedMonth])

  const monthLabel = formatMonthKeyLabel(monthKey)
  const isCurrentMonth = monthKey === dashboardMonthKey()

  // No loading skeletons — zero/empty fallbacks per project rules.
  const totalWealth = data?.totalWealthUsd ?? null
  const recurringMonthly = data?.recurringMonthlyUsd ?? 0
  const monthly = data?.monthlyTotalUsd ?? 0
  const monthIncome = data?.monthIncomeUsd ?? 0
  const monthIncomeCount = data?.monthIncomeCount ?? 0
  const allTimeIncome = data?.allTimeIncomeUsd ?? 0
  const allTimeCost = data?.allTimeCostUsd ?? 0
  const walletMonthOut = data?.walletMonthCostUsd ?? 0
  const walletRows = data?.walletRows ?? []
  const buckets = data?.monthlyBuckets ?? []
  const recentTxs = data?.recentTransactions ?? []
  const monthNet = monthIncome - walletMonthOut
  const knownCategories = React.useMemo(
    () => collectCategories(query.data?.transactions ?? []),
    [query.data?.transactions],
  )

  // monthOptions is newest-first: index 0 = latest, higher = older.
  const monthIndex = monthOptions.indexOf(monthKey)
  const canGoNewer = monthIndex > 0
  const canGoOlder =
    monthIndex >= 0
      ? monthIndex < monthOptions.length - 1
      : monthOptions.length > 0

  /** delta +1 = newer month, delta -1 = older month */
  function shiftMonth(delta: number) {
    if (monthOptions.length === 0) {
      setMonthKey(dashboardMonthKey(addMonths(selectedMonth, delta)))
      return
    }
    const base = monthIndex < 0 ? 0 : monthIndex
    const idx = Math.max(
      0,
      Math.min(monthOptions.length - 1, base - delta),
    )
    const next = monthOptions[idx]
    if (next) setMonthKey(next)
  }

  if (query.isError) {
    return (
      <div className="rounded-2xl border border-dashed border-rose-500/30 px-5 py-6 text-sm text-rose-700 dark:text-rose-300">
        Could not load asset dashboard.
        {query.error instanceof Error ? ` ${query.error.message}` : null}
      </div>
    )
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <IconBuildingBank
            className="size-5 shrink-0 text-primary"
            stroke={1.75}
          />
          <h3 className="truncate text-base font-semibold tracking-tight">
            Asset management
          </h3>
          {!isCurrentMonth ? (
            <Badge variant="outline" className="text-[10px] tabular-nums">
              {monthLabel}
            </Badge>
          ) : null}
        </div>

        {/* Pushes month + actions to the right with space between title */}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-8 shrink-0"
              disabled={!canGoOlder}
              title="Previous month"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
            >
              <IconChevronLeft className="size-4" />
            </Button>
            <Select
              value={monthKey}
              onValueChange={(value) => {
                if (value) setMonthKey(value)
              }}
            >
              <SelectTrigger
                size="sm"
                className="h-8 w-[10.5rem] shrink-0 sm:w-[12rem]"
                aria-label="Select dashboard month"
              >
                <SelectValue placeholder="Month" />
              </SelectTrigger>
              <SelectContent align="end" className="max-h-72">
                {monthOptions.map((key) => (
                  <SelectItem key={key} value={key}>
                    {formatMonthKeyLabel(key)}
                    {key === dashboardMonthKey() ? ' · now' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-8 shrink-0"
              disabled={!canGoNewer}
              title="Next month"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
            >
              <IconChevronRight className="size-4" />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-8"
              disabled={query.isFetching}
              title={query.isFetching ? 'Refreshing…' : 'Refresh'}
              aria-label={query.isFetching ? 'Refreshing' : 'Refresh'}
              onClick={() => {
                void query.refetch()
              }}
            >
              <IconRefresh
                className={cn('size-3.5', query.isFetching && 'animate-spin')}
              />
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8 gap-1.5">
              <SectionLink
                sectionId="wallets"
                title="Wallets · Alt+click to preview"
              >
                Wallets
                <IconArrowRight className="size-3.5" />
              </SectionLink>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8 gap-1.5">
              <SectionLink
                sectionId="payouts"
                title="Payouts · Alt+click to preview"
              >
                Payouts
              </SectionLink>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8 gap-1.5">
              <SectionLink
                sectionId="wallet-transactions"
                title="Transactions · Alt+click to preview"
              >
                Transactions
              </SectionLink>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8 gap-1.5">
              <SectionLink
                sectionId="exchange-rates"
                title="Rates · Alt+click to preview"
              >
                Rates
              </SectionLink>
            </Button>
            <Button asChild size="icon" variant="outline" className="size-8">
              <Link to="/finance/calendar" title="Finance calendar">
                <IconCalendar className="size-3.5" aria-hidden />
                <span className="sr-only">Calendar</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          label="Total wallet wealth"
          value={formatUsdDashboard(totalWealth)}
          icon={IconCoin}
          tone="wealth"
          hint={
            isCurrentMonth
              ? undefined
              : `End of ${monthLabel}`
          }
        />
        <KpiCard
          label={`Income (${monthLabel})`}
          value={formatUsdDashboard(monthIncome)}
          icon={IconArrowDownLeft}
          tone="income"
          hint={
            monthIncomeCount > 0
              ? `${monthIncomeCount} in · all-time ${formatUsdDashboard(allTimeIncome)}`
              : `All-time ${formatUsdDashboard(allTimeIncome)}`
          }
        />
        <KpiCard
          label={`Costs (${monthLabel})`}
          value={formatUsdDashboard(monthly)}
          icon={IconReceipt2}
          tone="cost"
          hint={
            walletMonthOut > 0
              ? `Recurring ${formatUsdDashboard(recurringMonthly)} + wallet out ${formatUsdDashboard(walletMonthOut)}`
              : recurringMonthly > 0
                ? `Recurring ${formatUsdDashboard(recurringMonthly)}`
                : `All-time out ${formatUsdDashboard(allTimeCost)}`
          }
        />
        <KpiCard
          label={`Net (${monthLabel})`}
          value={`${monthNet >= 0 ? '+' : '−'}${formatUsdDashboard(Math.abs(monthNet))}`}
          icon={IconArrowsExchange}
          tone={monthNet >= 0 ? 'income' : 'cost'}
          hint="Wallet in − wallet out"
        />
        <KpiCard
          label="Wallets"
          value={String(data?.walletCount ?? 0)}
          icon={IconWallet}
        />
        <KpiCard
          label="Runway"
          value={
            totalWealth !== null && recurringMonthly > 0
              ? `${(totalWealth / recurringMonthly).toFixed(1)} mo`
              : '—'
          }
          icon={IconBuildingBank}
          hint={
            recurringMonthly > 0
              ? `${formatUsdDashboard(recurringMonthly)}/mo`
              : undefined
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-border/60 bg-card/40">
          <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
            <h4 className="text-sm font-medium">
              Wallet wealth
              {!isCurrentMonth ? (
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  · end of {monthLabel}
                </span>
              ) : null}
            </h4>
            <Badge variant="outline" className="text-[10px]">
              {walletRows.length}
            </Badge>
          </div>
          {walletRows.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              —
            </div>
          ) : (
            <ul className="divide-y divide-border/50">
              {walletRows.slice(0, 12).map((row) => (
                <li key={row.walletId}>
                  <EntityRecordLink
                    sectionId="wallets"
                    recordId={row.walletId}
                    title={`${row.name} · Alt+click to preview`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
                  >
                    {row.symbol ? (
                      <CurrencyIcon code={row.symbol} size="md" />
                    ) : (
                      <div className="flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-bold">
                        ?
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {row.name}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {networkLabel(row.network)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold tabular-nums">
                        {formatUsdDashboard(row.balanceUsd)}
                      </div>
                      <div className="text-[11px] tabular-nums text-muted-foreground">
                        {formatCryptoAmount(row.balance, row.symbol || undefined)}
                      </div>
                    </div>
                  </EntityRecordLink>
                </li>
              ))}
            </ul>
          )}
          {walletRows.length > 12 ? (
            <div className="border-t border-border/60 px-4 py-2 text-center text-xs text-muted-foreground">
              +{walletRows.length - 12} more
            </div>
          ) : null}
        </div>

        <div className="overflow-hidden rounded-2xl border border-border/60 bg-card/40">
          <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
            <h4 className="text-sm font-medium">Income & costs</h4>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="outline"
                className="text-[10px] tabular-nums text-emerald-700 dark:text-emerald-300"
              >
                +{formatUsdDashboard(monthIncome)}
              </Badge>
              <Badge
                variant="outline"
                className="text-[10px] tabular-nums text-rose-700 dark:text-rose-300"
              >
                −{formatUsdDashboard(monthly)}
              </Badge>
            </div>
          </div>
          {/* Income row */}
          <div className="border-b border-border/50 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-emerald-800 dark:text-emerald-200">
                  Wallet income
                </div>
                <div className="text-xs text-muted-foreground">
                  {monthIncomeCount} inflow
                  {monthIncomeCount === 1 ? '' : 's'} in {monthLabel}
                  {allTimeIncome > 0
                    ? ` · all-time ${formatUsdDashboard(allTimeIncome)}`
                    : ''}
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {formatUsdDashboard(monthIncome)}
                </div>
              </div>
            </div>
            <div className="mt-2">
              <SectionLink
                sectionId="wallet-transactions"
                title="Open transactions · Alt+click to preview"
                className="text-xs font-medium text-primary hover:underline"
              >
                Open transactions
              </SectionLink>
            </div>
          </div>
          {buckets.length === 0 && monthIncome <= 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              —
            </div>
          ) : buckets.length === 0 ? null : (
            <ul className="divide-y divide-border/50">
              {buckets.map((bucket) => {
                const pct =
                  monthly > 0 ? Math.round((bucket.amountUsd / monthly) * 100) : 0
                const sectionId =
                  bucket.key === 'subscriptions'
                    ? 'subscriptions'
                    : bucket.key === 'payouts'
                      ? 'payouts'
                      : bucket.key === 'wallet-out'
                        ? 'wallet-transactions'
                        : 'servers'
                const countLabel =
                  bucket.key === 'wallet-out'
                    ? `${bucket.count} tx${bucket.count === 1 ? '' : 's'}`
                    : bucket.key === 'payouts'
                      ? `${bucket.count} payout${bucket.count === 1 ? '' : 's'}`
                      : `${bucket.count} item${bucket.count === 1 ? '' : 's'}`
                return (
                  <li key={bucket.key} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium">{bucket.label}</div>
                        <div className="text-xs text-muted-foreground">
                          {countLabel}
                          {bucket.key === 'wallet-out'
                            ? ` in ${monthLabel}`
                            : bucket.key === 'servers' ||
                                bucket.key === 'subscriptions' ||
                                bucket.key === 'payouts'
                              ? ' recurring'
                              : ''}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-semibold tabular-nums text-rose-700 dark:text-rose-300">
                          {formatUsdDashboard(bucket.amountUsd)}
                          {bucket.key !== 'wallet-out' ? (
                            <span className="text-xs font-normal text-muted-foreground">
                              /mo
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {pct}%
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-rose-500/70"
                        style={{ width: `${Math.min(100, Math.max(pct, 2))}%` }}
                      />
                    </div>
                    <div className="mt-2">
                      <SectionLink
                        sectionId={sectionId}
                        title={`Open ${bucket.label.toLowerCase()} · Alt+click to preview`}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Open {bucket.label.toLowerCase()}
                      </SectionLink>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card/40">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
          <h4 className="text-sm font-medium">
            Transactions · {monthLabel}
          </h4>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[10px]">
              {recentTxs.length}
            </Badge>
            <Button asChild size="sm" variant="ghost" className="h-7 text-xs">
              <SectionLink
                sectionId="wallet-transactions"
                title="Transactions · Alt+click to preview"
              >
                View all
              </SectionLink>
            </Button>
          </div>
        </div>

        {recentTxs.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            —
          </div>
        ) : (
          <ul className="divide-y divide-border/50">
            {recentTxs.map((tx) => {
              const meta = directionMeta(tx.direction)
              const DirIcon = meta.icon
              const amountBody = formatCryptoAmount(
                Number(tx.amount.replace(/,/g, '')) || 0,
                tx.symbol || undefined,
              )
              const notNative = !tx.token.isNative
              return (
                <li
                  key={tx.id}
                  className={cn(
                    'flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3',
                    notNative && 'bg-amber-500/[0.04]',
                    tx.ignored && 'opacity-70',
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                    <div
                      className={cn(
                        'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border',
                        meta.className,
                      )}
                    >
                      <DirIcon className="size-3.5" stroke={1.75} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span
                          className={cn(
                            'text-sm font-semibold tabular-nums',
                            notNative
                              ? 'text-muted-foreground line-through decoration-amber-600/50'
                              : meta.amountClass,
                          )}
                        >
                          {meta.sign}
                          {amountBody}
                        </span>
                        {tx.amountUsd !== null && tx.token.isNative ? (
                          <span
                            className="text-xs tabular-nums text-muted-foreground"
                            title={
                              tx.rateAtTx !== null
                                ? `${formatUsdDashboard(tx.rateAtTx)} per ${tx.symbol || 'unit'}`
                                : undefined
                            }
                          >
                            ≈ {formatUsdDashboard(tx.amountUsd)}
                          </span>
                        ) : notNative ? (
                          <span className="text-xs text-amber-800 dark:text-amber-200">
                            not real {tx.symbol || 'asset'} value
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <EntityRecordLink
                          sectionId="wallets"
                          recordId={tx.walletId}
                          title={`${tx.walletName} · Alt+click to preview`}
                          className="font-medium text-foreground/80 hover:underline"
                        >
                          {tx.walletName}
                        </EntityRecordLink>
                        <span className="text-border">·</span>
                        {formatTxTimestamp(tx.txTimestamp)}
                        {tx.txHash ? (
                          <>
                            <span className="text-border">·</span>
                            <EntityRecordLink
                              sectionId="wallet-transactions"
                              recordId={tx.id}
                              className="font-mono hover:underline"
                              title={`${tx.txHash} · Alt+click to preview`}
                            >
                              {tx.txHash.length > 14
                                ? `${tx.txHash.slice(0, 8)}…${tx.txHash.slice(-4)}`
                                : tx.txHash}
                            </EntityRecordLink>
                          </>
                        ) : null}
                      </div>
                      {tx.token.badge || tx.ignored ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {tx.ignored ? (
                            <Badge
                              variant="outline"
                              className="h-5 border-rose-500/35 bg-rose-500/10 px-1.5 text-[10px] text-rose-800 dark:text-rose-200"
                            >
                              Scam · ignored
                            </Badge>
                          ) : null}
                          {tx.token.badge ? (
                            <Badge
                              variant="outline"
                              title={tx.token.detail ?? undefined}
                              className="h-5 max-w-full truncate border-amber-500/40 bg-amber-500/10 px-1.5 text-[10px] text-amber-900 dark:text-amber-200"
                            >
                              {tx.token.badge}
                            </Badge>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:max-w-md sm:flex-1 sm:justify-end">
                    <TransactionCategoryButton
                      category={tx.category || null}
                      knownCategories={knownCategories}
                      isPending={
                        categoryMutation.isPending &&
                        categoryMutation.variables?.id === tx.id
                      }
                      onSelect={(category) => {
                        categoryMutation.mutate(
                          { id: tx.id, category },
                          {
                            onSuccess: () => {
                              notify.success(
                                category
                                  ? `Category: ${category}`
                                  : 'Category cleared',
                              )
                            },
                            onError: (err) => {
                              notify.error(
                                err instanceof Error
                                  ? err.message
                                  : 'Failed to update category',
                              )
                            },
                          },
                        )
                      }}
                    />
                    <TransactionNotesField tx={tx} />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-8 shrink-0"
                          title="More actions"
                          aria-label="More transaction actions"
                          disabled={
                            ignoredMutation.isPending &&
                            ignoredMutation.variables?.id === tx.id
                          }
                        >
                          <IconDots className="size-3.5" stroke={1.75} />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        {tx.ignored ? (
                          <DropdownMenuItem
                            disabled={
                              ignoredMutation.isPending &&
                              ignoredMutation.variables?.id === tx.id
                            }
                            onSelect={() => {
                              ignoredMutation.mutate(
                                { id: tx.id, ignored: false },
                                {
                                  onSuccess: () => {
                                    notify.success(
                                      'Scam mark removed · back in finance totals',
                                    )
                                  },
                                  onError: (err) => {
                                    notify.error(
                                      err instanceof Error
                                        ? err.message
                                        : 'Failed to update',
                                    )
                                  },
                                },
                              )
                            }}
                          >
                            <IconEye stroke={1.75} />
                            Remove scam mark
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            variant="destructive"
                            disabled={
                              ignoredMutation.isPending &&
                              ignoredMutation.variables?.id === tx.id
                            }
                            onSelect={() => {
                              ignoredMutation.mutate(
                                { id: tx.id, ignored: true },
                                {
                                  onSuccess: () => {
                                    notify.success(
                                      'Marked as scam · ignored in totals',
                                    )
                                  },
                                  onError: (err) => {
                                    notify.error(
                                      err instanceof Error
                                        ? err.message
                                        : 'Failed to update',
                                    )
                                  },
                                },
                              )
                            }}
                          >
                            <IconAlertTriangle stroke={1.75} />
                            Mark as scam
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

/** Group-page shortcut card — same size as section cards. */
export function FinanceAssetDashboardCard() {
  return (
    <Link
      to="/finance/dashboard"
      search={{}}
      style={{ width: 225, height: 180, maxWidth: '100%', flex: 'none' }}
      className={cn(
        'group relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 shadow-xs transition-all',
        'hover:border-primary/30 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-emerald-500/10 via-card to-card transition-colors group-hover:to-emerald-500/[0.06]"
      />
      <IconBuildingBank
        aria-hidden
        className="pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]"
        stroke={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <span className="relative z-10 text-base font-medium tracking-tight">
        Dashboard
      </span>
    </Link>
  )
}
