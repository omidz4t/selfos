import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  IconArrowDownLeft,
  IconArrowUpRight,
  IconArrowsExchange,
  IconExternalLink,
  IconNotes,
  IconPlus,
  IconQuestionMark,
} from '@tabler/icons-react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { LinkedEntity, RelationGroupCreate } from '@/hooks/use-entity-detail'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { invalidateFinanceAssetQueries } from '@/hooks/use-finance-asset-dashboard'
import { WalletTxTokenControls } from '@/components/wallet-tx-token-controls'
import { apiGet, apiPut } from '@/lib/api'
import {
  inspectWalletTxToken,
  isTxIgnored,
} from '@/lib/wallet-tx-token'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { collectCategories } from '@/lib/transaction-categories'
import {
  buildUsdPriceMap,
  formatCryptoAmount,
  formatUsd,
  parseCryptoAmount,
  toUsd,
} from '@/lib/wallet-balances'
import { resolveExplorerTxUrl } from '@/lib/wallet-explorers'
import { notify } from '@/lib/notifications'
import { RelationAddButton } from '@/components/relation-add-button'
import { TransactionCategoryButton } from '@/components/transaction-category-sheet'
import { Badge } from '@/components/ui/badge'
import { findSection } from '@/sections'
import { cn } from '@/lib/utils'

type WalletTransactionsSectionProps = {
  items: LinkedEntity[]
  create?: RelationGroupCreate
  onCreated: () => void
  walletLabel?: string
  /** Wallet network for default explorer links when tx.explorer_url is empty. */
  network?: string
}

function str(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  return typeof value === 'string' ? value.trim() : ''
}

function shortHash(hash: string): string {
  if (hash.length <= 14) {
    return hash
  }
  return `${hash.slice(0, 8)}…${hash.slice(-6)}`
}

function shortAddress(address: string): string {
  if (!address) {
    return ''
  }
  if (address.length <= 12) {
    return address
  }
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

function formatTimestamp(value: string): string {
  if (!value) {
    return 'Unknown time'
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    // Try unix seconds
    const asNum = Number(value)
    if (Number.isFinite(asNum) && asNum > 1_000_000_000) {
      const fromUnix = new Date(asNum > 1e12 ? asNum : asNum * 1000)
      if (!Number.isNaN(fromUnix.getTime())) {
        return fromUnix.toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      }
    }
    return value
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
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
        label: 'Received',
        icon: IconArrowDownLeft,
        className:
          'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
        amountClass: 'text-emerald-700 dark:text-emerald-300',
        sign: '+',
      }
    case 'out':
      return {
        label: 'Sent',
        icon: IconArrowUpRight,
        className:
          'border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-200',
        amountClass: 'text-rose-700 dark:text-rose-300',
        sign: '−',
      }
    case 'self':
      return {
        label: 'Self',
        icon: IconArrowsExchange,
        className:
          'border-sky-500/25 bg-sky-500/10 text-sky-800 dark:text-sky-200',
        amountClass: 'text-sky-700 dark:text-sky-300',
        sign: '',
      }
    default:
      return {
        label: 'Unknown',
        icon: IconQuestionMark,
        className: 'border-border/60 bg-muted/40 text-muted-foreground',
        amountClass: 'text-foreground',
        sign: '',
      }
  }
}

function statusVariant(
  status: string,
): 'default' | 'secondary' | 'outline' | 'destructive' {
  switch (status.toLowerCase()) {
    case 'confirmed':
      return 'default'
    case 'pending':
      return 'secondary'
    case 'failed':
      return 'destructive'
    default:
      return 'outline'
  }
}

function formatAmountDisplay(amount: string, symbol: string, sign: string): string {
  const num = parseCryptoAmount(amount)
  const body = formatCryptoAmount(num, symbol || undefined)
  return sign ? `${sign}${body}` : body
}

function storedUsd(record: Record<string, unknown>): number | null {
  const raw = record.amount_usd
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw
  }
  if (typeof raw === 'string' && raw.trim()) {
    const n = Number(raw)
    return Number.isFinite(n) ? n : null
  }
  return null
}

function storedRate(record: Record<string, unknown>): number | null {
  const raw = record.exchange_rate_usd
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw
  }
  if (typeof raw === 'string' && raw.trim()) {
    const n = Number(raw)
    return Number.isFinite(n) && n > 0 ? n : null
  }
  return null
}

/** USD at transaction time (stored) and value now (live exchange rates). */
function resolveTxUsd(
  record: Record<string, unknown>,
  prices: Map<string, number>,
): {
  atTxUsd: number | null
  atTxRate: number | null
  nowUsd: number | null
  nowRate: number | null
} {
  const amount = parseCryptoAmount(record.amount)
  const symbol = str(record, 'asset_symbol')
  const rate = storedRate(record)
  const stored = storedUsd(record)

  let atTxUsd: number | null = null
  let atTxRate: number | null = rate
  if (stored !== null) {
    atTxUsd = stored
  } else if (rate !== null) {
    atTxUsd = amount * rate
  }

  const nowRate = prices.get(symbol.toUpperCase()) ?? null
  const nowUsd = toUsd(amount, symbol, prices)

  return { atTxUsd, atTxRate, nowUsd, nowRate }
}

export function WalletTransactionsSection({
  items,
  create,
  onCreated,
  walletLabel,
  network,
}: WalletTransactionsSectionProps) {
  const { openRecord } = useEntityRecordPopup()
  const queryClient = useQueryClient()
  const createSection = create
    ? findSection(create.sectionId)
    : findSection('wallet-transactions')

  const ratesQuery = useQuery({
    queryKey: ['exchange-rates', 'wallet-usd'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/exchange-rates'),
    staleTime: 60_000,
  })

  const categoryMutation = useMutation({
    mutationFn: async ({
      id,
      category,
    }: {
      id: string
      category: string | null
    }) => {
      return apiPut<Record<string, unknown>>(
        `/api/v1/wallet-transactions/${encodeURIComponent(id)}`,
        { category: category?.trim() ?? '' },
      )
    },
    onSuccess: () => {
      invalidateFinanceAssetQueries(queryClient)
    },
  })

  const ignoredMutation = useMutation({
    mutationFn: async ({
      id,
      ignored,
    }: {
      id: string
      ignored: boolean
    }) => {
      return apiPut<Record<string, unknown>>(
        `/api/v1/wallet-transactions/${encodeURIComponent(id)}`,
        {
          ignored,
          category: ignored ? 'Scam' : '',
        },
      )
    },
    onSuccess: () => {
      invalidateFinanceAssetQueries(queryClient)
      onCreated()
    },
  })

  const usdPrices = React.useMemo(
    () => buildUsdPriceMap(ratesQuery.data ?? []),
    [ratesQuery.data],
  )

  const knownCategories = React.useMemo(
    () => collectCategories(items.map((item) => item.record)),
    [items],
  )

  const sorted = React.useMemo(() => {
    return [...items].sort((left, right) => {
      const a = str(left.record, 'tx_timestamp')
      const b = str(right.record, 'tx_timestamp')
      if (a && b) {
        return b.localeCompare(a)
      }
      if (a) {
        return -1
      }
      if (b) {
        return 1
      }
      return left.recordId.localeCompare(right.recordId)
    })
  }, [items])

  const totals = React.useMemo(() => {
    let incoming = 0
    let outgoing = 0
    let incomingAtTxUsd = 0
    let outgoingAtTxUsd = 0
    let incomingNowUsd = 0
    let outgoingNowUsd = 0
    let hasAtTxUsd = false
    let hasNowUsd = false
    for (const item of sorted) {
      const amount = parseCryptoAmount(item.record.amount)
      if (!Number.isFinite(amount)) {
        continue
      }
      const direction = str(item.record, 'direction').toLowerCase()
      const { atTxUsd, nowUsd } = resolveTxUsd(item.record, usdPrices)
      if (direction === 'in') {
        incoming += amount
        if (atTxUsd !== null) {
          incomingAtTxUsd += atTxUsd
          hasAtTxUsd = true
        }
        if (nowUsd !== null) {
          incomingNowUsd += nowUsd
          hasNowUsd = true
        }
      } else if (direction === 'out') {
        outgoing += amount
        if (atTxUsd !== null) {
          outgoingAtTxUsd += atTxUsd
          hasAtTxUsd = true
        }
        if (nowUsd !== null) {
          outgoingNowUsd += nowUsd
          hasNowUsd = true
        }
      }
    }
    return {
      incoming,
      outgoing,
      incomingAtTxUsd,
      outgoingAtTxUsd,
      incomingNowUsd,
      outgoingNowUsd,
      hasAtTxUsd,
      hasNowUsd,
      count: sorted.length,
    }
  }, [sorted, usdPrices])

  const primarySymbol =
    sorted
      .map((item) => str(item.record, 'asset_symbol'))
      .find((symbol) => symbol) ?? ''

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <IconArrowsExchange className="size-4 shrink-0" stroke={1.75} />
        <h2 className="font-medium text-foreground">Transactions</h2>
        <span className="text-xs tabular-nums">{totals.count}</span>
        {totals.count > 0 ? (
          <span className="hidden text-xs sm:inline">
            <span className="text-emerald-600 dark:text-emerald-400">
              +{formatCryptoAmount(totals.incoming, primarySymbol || undefined)}
            </span>
            <span className="mx-1 text-border">/</span>
            <span className="text-rose-600 dark:text-rose-400">
              −{formatCryptoAmount(totals.outgoing, primarySymbol || undefined)}
            </span>
            {totals.hasAtTxUsd ? (
              <span className="ml-1.5 text-muted-foreground">
                at tx {formatUsd(totals.incomingAtTxUsd)} in ·{' '}
                {formatUsd(totals.outgoingAtTxUsd)} out
              </span>
            ) : null}
            {totals.hasNowUsd ? (
              <span className="ml-1.5 text-muted-foreground">
                now {formatUsd(totals.incomingNowUsd)} in ·{' '}
                {formatUsd(totals.outgoingNowUsd)} out
              </span>
            ) : null}
          </span>
        ) : null}
        {createSection && create ? (
          <div className="ml-auto shrink-0">
            <RelationAddButton
              section={createSection}
              variant="inline"
              initialValues={
                create.prefill
                  ? create.prefill
                  : create.prefillField && create.prefillValue
                    ? { [create.prefillField]: create.prefillValue }
                    : undefined
              }
              onCreated={onCreated}
            />
          </div>
        ) : (
          <div className="ml-auto" />
        )}
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
          No transactions yet.
          {walletLabel ? ` Sync history for ${walletLabel} or add one manually.` : ' Sync history or add one manually.'}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border/60 bg-card/40">
          <ul className="divide-y divide-border/50">
            {sorted.map((item) => {
              const record = item.record
              const direction = str(record, 'direction') || 'unknown'
              const meta = directionMeta(direction)
              const DirectionIcon = meta.icon
              const amount = str(record, 'amount') || '0'
              const symbol = str(record, 'asset_symbol') || ''
              const hash = str(record, 'tx_hash')
              const status = str(record, 'status') || 'confirmed'
              const notes = str(record, 'notes')
              const category = str(record, 'category')
              const timestamp = str(record, 'tx_timestamp')
              const from = str(record, 'from_address')
              const to = str(record, 'to_address')
              const explorer = resolveExplorerTxUrl(
                network,
                hash,
                str(record, 'explorer_url'),
              )
              const fee = str(record, 'fee_amount')
              const counterparty =
                direction === 'in'
                  ? from
                  : direction === 'out'
                    ? to
                    : from || to

              const token = inspectWalletTxToken(record)
              const ignored = isTxIgnored(record)
              const valuation = token.isNative
                ? resolveTxUsd(record, usdPrices)
                : {
                    atTxUsd: null as number | null,
                    atTxRate: null as number | null,
                    nowUsd: null as number | null,
                    nowRate: null as number | null,
                  }

              return (
                <li key={`${item.sectionId}:${item.recordId}`}>
                  <Link
                    {...entityRecordRoute('wallet-transactions', item.recordId)}
                    className={cn(
                      'group flex gap-3 px-3 py-3 transition-colors hover:bg-muted/30 sm:px-4',
                      !token.isNative && 'bg-amber-500/[0.04]',
                      ignored && 'opacity-60',
                    )}
                    onClick={(event) => {
                      if (event.altKey) {
                        event.preventDefault()
                        event.stopPropagation()
                        openRecord('wallet-transactions', item.recordId)
                      }
                    }}
                  >
                    <div
                      className={cn(
                        'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border',
                        meta.className,
                      )}
                    >
                      <DirectionIcon className="size-4" stroke={1.75} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium text-foreground">
                              {meta.label}
                            </span>
                            <Badge
                              variant={statusVariant(status)}
                              className="h-5 px-1.5 text-[10px] capitalize"
                            >
                              {status}
                            </Badge>
                            {symbol ? (
                              <Badge
                                variant="outline"
                                className={cn(
                                  'h-5 px-1.5 text-[10px]',
                                  !token.isNative &&
                                    'border-amber-500/40 text-amber-900 dark:text-amber-200',
                                )}
                              >
                                {symbol}
                                {!token.isNative ? ' · token' : ''}
                              </Badge>
                            ) : null}
                            {token.badge ? (
                              <Badge
                                variant="outline"
                                title={token.detail ?? undefined}
                                className="h-5 max-w-[12rem] truncate border-amber-500/40 bg-amber-500/10 px-1.5 text-[10px] text-amber-900 dark:text-amber-200"
                              >
                                {token.badge}
                              </Badge>
                            ) : null}
                          </div>
                          <div className="mt-0.5 text-xs text-muted-foreground">
                            {formatTimestamp(timestamp)}
                            {counterparty ? (
                              <>
                                <span className="mx-1 text-border">·</span>
                                <span className="font-mono">
                                  {shortAddress(counterparty)}
                                </span>
                              </>
                            ) : null}
                          </div>
                        </div>

                        <div className="text-right">
                          <div
                            className={cn(
                              'text-base font-semibold tabular-nums tracking-tight',
                              !token.isNative
                                ? 'text-muted-foreground line-through decoration-amber-600/40'
                                : meta.amountClass,
                            )}
                          >
                            {formatAmountDisplay(amount, symbol, meta.sign)}
                          </div>
                          {!token.isNative ? (
                            <div className="text-[11px] text-amber-800 dark:text-amber-200">
                              not native · no real USD
                            </div>
                          ) : null}
                          {valuation.atTxUsd !== null ? (
                            <div
                              className="text-[11px] tabular-nums text-muted-foreground"
                              title={
                                valuation.atTxRate !== null
                                  ? `Rate at tx: ${formatUsd(valuation.atTxRate)} per unit`
                                  : 'USD value when the transaction happened'
                              }
                            >
                              <span className="opacity-70">at tx</span>{' '}
                              {formatUsd(valuation.atTxUsd)}
                              {valuation.atTxRate !== null ? (
                                <span className="ml-1 opacity-60">
                                  @ {formatUsd(valuation.atTxRate)}
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <div className="text-[11px] text-muted-foreground/70">
                              at tx: re-sync wallet
                            </div>
                          )}
                          {valuation.nowUsd !== null ? (
                            <div
                              className="text-[11px] tabular-nums text-foreground/80"
                              title={
                                valuation.nowRate !== null
                                  ? `Current rate: ${formatUsd(valuation.nowRate)} per unit`
                                  : 'USD value at current exchange rates'
                              }
                            >
                              <span className="text-muted-foreground opacity-70">
                                now
                              </span>{' '}
                              {formatUsd(valuation.nowUsd)}
                              {valuation.nowRate !== null ? (
                                <span className="ml-1 text-muted-foreground opacity-60">
                                  @ {formatUsd(valuation.nowRate)}
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <div className="text-[11px] text-muted-foreground/70">
                              now: update crypto rates
                            </div>
                          )}
                          {fee ? (
                            <div className="text-[11px] text-muted-foreground tabular-nums">
                              fee {fee}
                              {symbol ? ` ${symbol}` : ''}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        {hash ? (
                          <span className="font-mono" title={hash}>
                            {shortHash(hash)}
                          </span>
                        ) : null}
                        {notes ? (
                          <span className="inline-flex min-w-0 max-w-full items-center gap-1">
                            <IconNotes className="size-3 shrink-0 opacity-70" />
                            <span className="truncate">{notes}</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground/70">
                            No notes — open to add details
                          </span>
                        )}
                        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
                          <WalletTxTokenControls
                            record={record}
                            token={token}
                            isPending={
                              ignoredMutation.isPending &&
                              ignoredMutation.variables?.id === item.recordId
                            }
                            onToggleIgnored={(nextIgnored) => {
                              ignoredMutation.mutate(
                                {
                                  id: item.recordId,
                                  ignored: nextIgnored,
                                },
                                {
                                  onSuccess: () => {
                                    notify.success(
                                      nextIgnored
                                        ? 'Marked as scam · ignored in totals'
                                        : 'Restored to finance totals',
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
                          />
                          <TransactionCategoryButton
                            category={category || null}
                            knownCategories={knownCategories}
                            isPending={
                              categoryMutation.isPending &&
                              categoryMutation.variables?.id === item.recordId
                            }
                            onSelect={(next) => {
                              categoryMutation.mutate(
                                { id: item.recordId, category: next },
                                {
                                  onSuccess: () => {
                                    notify.success(
                                      next
                                        ? `Category: ${next}`
                                        : 'Category cleared',
                                    )
                                    onCreated()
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
                          {explorer ? (
                            <a
                              href={explorer}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted/60 hover:text-foreground"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <IconExternalLink className="size-3.5" />
                              Explorer
                            </a>
                          ) : null}
                          <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-foreground group-hover:bg-muted/60">
                            Details
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {createSection && create && sorted.length === 0 ? (
        <div className="flex justify-center">
          <RelationAddButton
            section={createSection}
            variant="outline"
            initialValues={
              create.prefill
                ? create.prefill
                : create.prefillField && create.prefillValue
                  ? { [create.prefillField]: create.prefillValue }
                  : undefined
            }
            onCreated={onCreated}
          />
          <span className="sr-only">
            <IconPlus />
          </span>
        </div>
      ) : null}
    </section>
  )
}
