import { IconAlertTriangle, IconEyeOff, IconEye } from '@tabler/icons-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  inspectWalletTxToken,
  isTxIgnored,
  type WalletTxTokenInfo,
} from '@/lib/wallet-tx-token'
import { cn } from '@/lib/utils'

type WalletTxTokenControlsProps = {
  record: Record<string, unknown>
  /** Precomputed token info (optional — derived from record if omitted). */
  token?: WalletTxTokenInfo
  isPending?: boolean
  onToggleIgnored: (ignored: boolean) => void
  className?: string
  /** Compact for dense lists. */
  size?: 'sm' | 'default'
}

/**
 * Badge for non-native tokens + Mark scam / Ignore button.
 */
export function WalletTxTokenControls({
  record,
  token: tokenProp,
  isPending = false,
  onToggleIgnored,
  className,
  size = 'sm',
}: WalletTxTokenControlsProps) {
  const token = tokenProp ?? inspectWalletTxToken(record)
  const ignored = isTxIgnored(record)

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-1.5',
        className,
      )}
    >
      {ignored ? (
        <Badge
          variant="outline"
          className={cn(
            'border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200',
            size === 'sm' ? 'h-5 px-1.5 text-[10px]' : 'h-6 px-2 text-[11px]',
          )}
        >
          Ignored · scam
        </Badge>
      ) : null}

      <Button
        type="button"
        variant={
          ignored
            ? 'outline'
            : token.likelySpam || !token.isNative
              ? 'secondary'
              : 'outline'
        }
        size="sm"
        disabled={isPending}
        title={
          ignored
            ? 'Remove scam mark and restore to income/cost totals'
            : 'Mark as scam and ignore in finance totals'
        }
        className={cn(
          size === 'sm' && 'h-7 gap-1 px-2 text-[11px]',
          size === 'default' && 'h-8 gap-1.5 px-2.5 text-xs',
          !ignored &&
            (token.likelySpam || !token.isNative) &&
            'border border-rose-500/30 bg-rose-500/10 text-rose-800 hover:bg-rose-500/15 dark:text-rose-200',
        )}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onToggleIgnored(!ignored)
        }}
      >
        {ignored ? (
          <>
            <IconEye className="size-3.5 shrink-0" stroke={1.75} />
            Remove scam mark
          </>
        ) : (
          <>
            <IconEyeOff className="size-3.5 shrink-0" stroke={1.75} />
            <IconAlertTriangle className="size-3.5 shrink-0 opacity-80" stroke={1.75} />
            {token.likelySpam || !token.isNative ? 'Scam · ignore' : 'Ignore'}
          </>
        )}
      </Button>
    </div>
  )
}
