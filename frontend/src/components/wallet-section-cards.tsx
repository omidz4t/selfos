import {
  IconCopy,
  IconExternalLink,
  IconRefresh,
  IconWallet,
} from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { Section } from '@/sections'
import { entityIdFrom } from '@/lib/entity-id'
import { CurrencyIcon } from '@/components/currency-icon'
import { formatCryptoAmount, parseCryptoAmount } from '@/lib/wallet-balances'
import { invalidateFinanceAssetQueries } from '@/hooks/use-finance-asset-dashboard'
import { networkIconCode, networkLabel, syncWallet } from '@/lib/wallet-api'
import { resolveExplorerAddressUrl } from '@/lib/wallet-explorers'
import { notify } from '@/lib/notifications'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const CARD_WIDTH = 260
const CARD_HEIGHT = 200

type WalletSectionCardsProps = {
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

function shortAddress(address: string): string {
  if (address.length <= 14) {
    return address
  }
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

export function WalletSectionCards({
  rows,
  section,
  assignmentMap,
  assignmentsLoading = false,
  onViewRecord,
}: WalletSectionCardsProps) {
  const queryClient = useQueryClient()
  const syncMutation = useMutation({
    mutationFn: (walletId: string) => syncWallet(walletId),
    onSuccess: (result) => {
      notify.success(result.message)
      invalidateFinanceAssetQueries(queryClient)
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to sync wallet',
      )
    },
  })

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No wallets yet. Import a public address to track history.
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-4">
      {rows.map((row, index) => {
        const name = str(row, 'name') || 'Wallet'
        const network = str(row, 'network')
        const address = str(row, 'address')
        const balanceRaw = str(row, 'native_balance')
        const balanceLabel = balanceRaw
          ? formatCryptoAmount(parseCryptoAmount(balanceRaw))
          : ''
        const symbol = str(row, 'native_symbol')
        const explorer = resolveExplorerAddressUrl(
          network,
          address,
          str(row, 'explorer_url'),
        )
        const lastSynced = str(row, 'last_synced_at')
        const active = row.is_active !== false && row.is_active !== 0
        const validRecordId = entityIdFrom(row.id)
        const syncing =
          syncMutation.isPending &&
          syncMutation.variables === validRecordId

        const card = (
          <div
            style={{
              width: CARD_WIDTH,
              height: CARD_HEIGHT,
              maxWidth: '100%',
              flex: 'none',
            }}
            className={cn(
              'group relative flex h-[200px] w-[260px] max-w-full flex-none flex-col overflow-hidden rounded-2xl border border-border/70 bg-card px-4 py-3.5 text-left shadow-xs transition-all',
              'hover:border-primary/30 hover:shadow-sm',
              !active && 'opacity-70',
            )}
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
            />
            <IconWallet
              aria-hidden
              className="pointer-events-none absolute -right-3 -bottom-3 size-32 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]"
              stroke={1}
            />

            <div className="relative z-10 flex h-full flex-col">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  className="min-w-0 text-left"
                  onClick={() => onViewRecord?.(row)}
                >
                  <div className="line-clamp-1 text-sm font-semibold tracking-tight">
                    {name}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {network ? (
                      <CurrencyIcon
                        code={networkIconCode(network)}
                        size="xs"
                        className="shrink-0"
                      />
                    ) : null}
                    <span className="truncate">{networkLabel(network)}</span>
                  </div>
                </button>
                <Badge
                  variant="outline"
                  className={cn(
                    'shrink-0 text-[10px]',
                    active
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                      : 'text-muted-foreground',
                  )}
                >
                  {active ? 'Active' : 'Inactive'}
                </Badge>
              </div>

              <button
                type="button"
                className="mt-3 min-w-0 text-left"
                onClick={() => onViewRecord?.(row)}
              >
                <div className="font-mono text-xs text-foreground/90">
                  {shortAddress(address)}
                </div>
                {balanceLabel ? (
                  <div
                    className="mt-2 text-xl font-semibold tabular-nums tracking-tight"
                    title={
                      balanceRaw
                        ? `${balanceRaw}${symbol ? ` ${symbol}` : ''}`
                        : undefined
                    }
                  >
                    {balanceLabel}{' '}
                    <span className="text-sm font-medium text-muted-foreground">
                      {symbol || ''}
                    </span>
                  </div>
                ) : (
                  <div className="mt-2 text-sm text-muted-foreground">
                    Sync to load balance & history
                  </div>
                )}
              </button>

              <div className="mt-auto flex items-center gap-1 border-t border-border/50 pt-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 px-2 text-[11px]"
                  disabled={!validRecordId || syncing}
                  onClick={(event) => {
                    event.stopPropagation()
                    if (validRecordId) {
                      syncMutation.mutate(validRecordId)
                    }
                  }}
                >
                  <IconRefresh
                    className={cn('size-3.5', syncing && 'animate-spin')}
                  />
                  {syncing ? 'Syncing…' : 'Sync'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[11px]"
                  onClick={(event) => {
                    event.stopPropagation()
                    void navigator.clipboard.writeText(address)
                    notify.success('Address copied')
                  }}
                >
                  <IconCopy className="size-3.5" />
                </Button>
                {explorer ? (
                  <a
                    href={explorer}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-7 items-center rounded-md px-2 text-[11px] text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <IconExternalLink className="size-3.5" />
                  </a>
                ) : null}
                {lastSynced ? (
                  <span className="ml-auto truncate text-[10px] text-muted-foreground">
                    {lastSynced.slice(0, 10)}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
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
