import * as React from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  IconArrowsExchange,
  IconChevronDown,
  IconChevronRight,
  IconCurrencyBitcoin,
  IconRefresh,
} from '@tabler/icons-react'

import type { Section } from '@/sections'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { invalidateFinanceAssetQueries } from '@/hooks/use-finance-asset-dashboard'
import { syncCryptoExchangeRates } from '@/lib/exchange-rate-api'
import {
  buildUsdReferenceRows,
  collectCurrencies,
  collectUsdReferenceCurrencies,
  currencyMeta,
  filterExchangeRateGroups,
  formatExchangeRate,
  formatRateDate,
  groupExchangeRates,
  MATRIX_REFERENCE_CURRENCY,
  type CurrencyPairGroup,
  type UsdReferenceRow,
} from '@/lib/exchange-rates'
import { notify } from '@/lib/notifications'
import { CurrencyIcon } from '@/components/currency-icon'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

type ExchangeRatesSectionViewProps = {
  rates: Record<string, unknown>[]
  section: Section
  search: string
  onViewRecord?: (row: Record<string, unknown>) => void
}

function CurrencyBadge({
  code,
  size = 'md',
  showIcon = true,
}: {
  code: string
  size?: 'sm' | 'md'
  showIcon?: boolean
}) {
  const meta = currencyMeta(code)

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border font-semibold',
        meta.accent,
        size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-xs',
      )}
    >
      {showIcon ? (
        <CurrencyIcon code={code} size={size === 'sm' ? 'xs' : 'sm'} />
      ) : null}
      <span className="font-mono">{code}</span>
      <span className="opacity-70">{meta.symbol}</span>
    </span>
  )
}

function SummaryStat({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-card/60 px-4 py-3">
      <div className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
        {value}
      </div>
      {hint ? (
        <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>
      ) : null}
    </div>
  )
}

function RateMatrix({
  rows,
  onSelect,
}: {
  rows: UsdReferenceRow[]
  onSelect: (recordId: string) => void
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        No rates against {MATRIX_REFERENCE_CURRENCY} yet. Update crypto rates or
        add a pair ending in USD.
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-card/40">
      <div className="border-b border-border/60 px-4 py-3">
        <h2 className="text-sm font-medium">Latest rate matrix</h2>
        <p className="text-xs text-muted-foreground">
          USD is the only reference — values are USD per 1 unit of currency.
          Click a rate to open the record.
        </p>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[160px]">Currency</TableHead>
              <TableHead className="min-w-[140px] text-right">
                <span className="inline-flex items-center gap-1.5">
                  <CurrencyBadge code={MATRIX_REFERENCE_CURRENCY} size="sm" />
                  <span className="text-muted-foreground font-normal">
                    per 1 unit
                  </span>
                </span>
              </TableHead>
              <TableHead className="w-[140px]">As of</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.currency}>
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <CurrencyIcon code={row.currency} size="md" />
                    <div className="min-w-0">
                      <div className="font-mono text-sm font-semibold tracking-tight">
                        {row.currency}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {currencyMeta(row.currency).label}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <button
                    type="button"
                    className="inline-flex items-center justify-end gap-1.5 rounded-md px-2 py-1 font-mono text-sm font-semibold tabular-nums transition-colors hover:bg-muted/70"
                    onClick={() => onSelect(row.recordId)}
                    title={
                      row.inverted
                        ? 'Derived by inverting USD → currency pair'
                        : 'Direct currency → USD rate'
                    }
                  >
                    {formatExchangeRate(row.rateUsd)}
                    <span className="inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
                      <CurrencyIcon code={MATRIX_REFERENCE_CURRENCY} size="xs" />
                      {MATRIX_REFERENCE_CURRENCY}
                    </span>
                  </button>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {formatRateDate(row.rateDate)}
                  {row.inverted ? (
                    <span className="ml-1.5 text-[10px] opacity-70">
                      inverted
                    </span>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function PairHistoryRow({
  record,
  section,
  isLatest,
  onViewRecord,
}: {
  record: Record<string, unknown>
  section: Section
  isLatest: boolean
  onViewRecord?: (row: Record<string, unknown>) => void
}) {
  const rate = Number(record.rate)
  const source = String(record.source ?? '').trim()

  return (
    <RecordContextMenu
      section={section}
      record={record}
      onView={() => onViewRecord?.(record)}
    >
      <TableRow
        className="cursor-pointer"
        onClick={() => onViewRecord?.(record)}
      >
        <TableCell>
          <span className="text-sm font-medium">
            {formatRateDate(String(record.rate_date ?? ''))}
          </span>
        </TableCell>
        <TableCell>
          <span className="font-mono text-sm font-semibold tabular-nums">
            {formatExchangeRate(rate)}
          </span>
        </TableCell>
        <TableCell>
          {source ? (
            <Badge variant="outline" className="text-[10px]">
              {source}
            </Badge>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )}
        </TableCell>
        <TableCell>
          {isLatest ? (
            <Badge className="text-[10px]">Latest</Badge>
          ) : (
            <span className="text-xs text-muted-foreground">Historical</span>
          )}
        </TableCell>
      </TableRow>
    </RecordContextMenu>
  )
}

function ExchangeRatePairCard({
  group,
  section,
  onViewRecord,
}: {
  group: CurrencyPairGroup
  section: Section
  onViewRecord?: (row: Record<string, unknown>) => void
}) {
  const [expanded, setExpanded] = React.useState(false)
  const latest = group.latest
  const source = latest.source?.trim()

  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-card/50 shadow-xs transition-colors hover:border-primary/25">
      <button
        type="button"
        className="flex w-full items-start gap-3 px-4 py-4 text-left"
        onClick={() => onViewRecord?.(latest as unknown as Record<string, unknown>)}
      >
        <div className="mt-1 flex shrink-0 items-center gap-1.5">
          <CurrencyBadge code={group.fromCurrency} />
          <IconArrowsExchange className="size-3.5 text-muted-foreground" />
          <CurrencyBadge code={group.toCurrency} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="font-mono text-3xl font-semibold tracking-tight tabular-nums">
              {formatExchangeRate(latest.rate)}
            </span>
            <span className="text-sm text-muted-foreground">
              per 1 {group.fromCurrency}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>{formatRateDate(latest.rate_date)}</span>
            {source ? (
              <Badge variant="secondary" className="text-[10px]">
                {source}
              </Badge>
            ) : null}
            <Badge variant="outline" className="text-[10px]">
              {group.history.length} rate
              {group.history.length === 1 ? '' : 's'}
            </Badge>
          </div>
        </div>
      </button>

      <div className="border-t border-border/60 px-4 py-2">
        <button
          type="button"
          className="flex w-full items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? (
            <IconChevronDown className="size-3.5" />
          ) : (
            <IconChevronRight className="size-3.5" />
          )}
          {expanded ? 'Hide rate history' : 'Show rate history'}
        </button>
      </div>

      {expanded ? (
        <div className="border-t border-border/60 px-2 pb-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Rate</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {group.history.map((record, index) => (
                <PairHistoryRow
                  key={record.id}
                  record={record as unknown as Record<string, unknown>}
                  section={section}
                  isLatest={index === 0}
                  onViewRecord={onViewRecord}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </div>
  )
}

export function ExchangeRatesSectionView({
  rates,
  section,
  search,
  onViewRecord,
}: ExchangeRatesSectionViewProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [baseCurrency, setBaseCurrency] = React.useState<string | null>(null)

  const syncCryptoMutation = useMutation({
    mutationFn: syncCryptoExchangeRates,
    onSuccess: (result) => {
      notify.success(result.message)
      void queryClient.invalidateQueries({
        queryKey: ['section-list', 'exchange-rates'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['exchange-rates'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['section-list', 'wallet-transactions'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail'],
      })
      invalidateFinanceAssetQueries(queryClient)
    },
    onError: (err) => {
      notify.error(
        err instanceof Error
          ? err.message
          : 'Failed to update crypto exchange rates',
      )
    },
  })

  const groups = React.useMemo(() => groupExchangeRates(rates), [rates])
  const currencies = React.useMemo(() => collectCurrencies(groups), [groups])
  const filteredGroups = React.useMemo(
    () => filterExchangeRateGroups(groups, search, baseCurrency),
    [baseCurrency, groups, search],
  )
  const usdMatrixRows = React.useMemo(
    () => buildUsdReferenceRows(groups, MATRIX_REFERENCE_CURRENCY),
    [groups],
  )
  const usdCurrencies = React.useMemo(
    () => collectUsdReferenceCurrencies(groups),
    [groups],
  )

  const latestDate = React.useMemo(() => {
    let max = 0
    let label = '—'
    for (const group of groups) {
      const parsed = Date.parse(group.latest.rate_date)
      if (!Number.isNaN(parsed) && parsed > max) {
        max = parsed
        label = formatRateDate(group.latest.rate_date)
      }
    }
    return label
  }, [groups])

  const openRecord = React.useCallback(
    (recordId: string) => {
      navigate(entityRecordRoute(section.id, recordId))
    },
    [navigate, section.id],
  )

  const syncButton = (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-8 gap-1.5"
      disabled={syncCryptoMutation.isPending}
      onClick={() => syncCryptoMutation.mutate()}
    >
      {syncCryptoMutation.isPending ? (
        <IconRefresh className="size-3.5 animate-spin" />
      ) : (
        <IconCurrencyBitcoin className="size-3.5" />
      )}
      {syncCryptoMutation.isPending
        ? 'Updating crypto rates…'
        : 'Update crypto rates'}
    </Button>
  )

  if (rates.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            No exchange rates yet. Pull live crypto→USD prices, or add a rate
            manually.
          </p>
          {syncButton}
        </div>
        <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
          Crypto rates (BTC, ETH, SOL, …) power “value now” on wallet
          transactions. Historical value at transaction time is stored when you
          sync a wallet.
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-xs text-muted-foreground">
          Live crypto rates update “value now” on transactions. Amount USD at
          transaction time is stored on each wallet tx when history is synced.
        </p>
        {syncButton}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryStat
          label="Currency pairs"
          value={String(groups.length)}
          hint="Grouped by from → to"
        />
        <SummaryStat
          label="Currencies"
          value={String(currencies.length)}
          hint={currencies.join(' · ')}
        />
        <SummaryStat
          label={`vs ${MATRIX_REFERENCE_CURRENCY}`}
          value={String(usdCurrencies.length)}
          hint={`Pairs with ${MATRIX_REFERENCE_CURRENCY} as reference`}
        />
        <SummaryStat
          label="Latest update"
          value={latestDate}
          hint="Most recent rate date"
        />
      </div>

      <RateMatrix rows={usdMatrixRows} onSelect={openRecord} />

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          Base currency
        </span>
        <Button
          type="button"
          size="sm"
          variant={baseCurrency === null ? 'default' : 'outline'}
          className="h-7 px-2.5 text-xs"
          onClick={() => setBaseCurrency(null)}
        >
          All
        </Button>
        {currencies.map((currency) => (
          <Button
            key={currency}
            type="button"
            size="sm"
            variant={baseCurrency === currency ? 'default' : 'outline'}
            className="h-7 gap-1.5 px-2.5 text-xs"
            onClick={() =>
              setBaseCurrency((current) =>
                current === currency ? null : currency,
              )
            }
          >
            <CurrencyBadge code={currency} size="sm" />
          </Button>
        ))}
      </div>

      {filteredGroups.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          No pairs match your search or filter.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredGroups.map((group) => (
            <ExchangeRatePairCard
              key={group.key}
              group={group}
              section={section}
              onViewRecord={onViewRecord}
            />
          ))}
        </div>
      )}
    </div>
  )
}