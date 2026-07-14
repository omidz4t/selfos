import {
  IconCalendarDollar,
  IconGlobe,
  IconReceipt2,
} from '@tabler/icons-react'

import type { PorkbunAccountBalance } from '@/lib/porkbun-account-balance'
import { PorkbunBrandIcon, porkbunBrandColor } from '@/lib/porkbun-brand'
import {
  formatPaidTillNowLabel,
  formatUpcomingRenewalsLabel,
  type PorkbunAccountStats,
} from '@/lib/porkbun-account-stats'
import { cn } from '@/lib/utils'

type PorkbunAccountStatusCardProps = {
  stats: PorkbunAccountStats
  balance?: PorkbunAccountBalance
  /** @deprecated use `balance` */
  balanceDisplay?: string
  isLoading?: boolean
  className?: string
}

function StatBlock({
  icon: Icon,
  label,
  value,
  detail,
  isLoading = false,
}: {
  icon: typeof IconGlobe
  label: string
  value: string
  detail?: string
  isLoading?: boolean
}) {
  return (
    <div className="min-w-0 space-y-2 rounded-xl border border-border/70 bg-card px-4 py-4 shadow-xs">
      <div className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        <Icon className="size-3.5 shrink-0" stroke={1.75} />
        <span>{label}</span>
      </div>
      {isLoading ? (
        <div className="space-y-2">
          <div className="h-7 w-24 animate-pulse rounded-md bg-muted/70" />
          <div className="h-3 w-full max-w-48 animate-pulse rounded bg-muted/50" />
        </div>
      ) : (
        <>
          <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
            {value}
          </p>
          {detail ? (
            <p className="text-xs leading-relaxed text-muted-foreground">{detail}</p>
          ) : null}
        </>
      )}
    </div>
  )
}

export function PorkbunAccountStatusCard({
  stats,
  balance,
  balanceDisplay,
  isLoading = false,
  className,
}: PorkbunAccountStatusCardProps) {
  const resolvedBalance =
    balance ??
    (balanceDisplay
      ? {
          display: balanceDisplay,
          cents: null,
          syncedAt: null,
          isSynced: true,
        }
      : undefined)
  const paidLabel = formatPaidTillNowLabel(stats)
  const upcomingLabel = formatUpcomingRenewalsLabel(stats)

  const domainValue = String(stats.domainCount)
  const domainDetail =
    stats.domainCount === 0
      ? 'No domains linked yet'
      : stats.domainCount === 1
        ? '1 domain on this account'
        : `${stats.domainCount} domains on this account`

  const paidValue = paidLabel ?? '—'
  const paidDetail = paidLabel
    ? stats.paidIsEstimated
      ? `Estimated from ${stats.estimatedPaidDomainCount} domain${stats.estimatedPaidDomainCount === 1 ? '' : 's'} (years owned × renewal price)`
      : [
          stats.paidInvoiceCount > 0
            ? `${stats.paidInvoiceCount} paid invoice${stats.paidInvoiceCount === 1 ? '' : 's'}`
            : null,
          stats.purchaseTotal.length > 0 ? 'includes domain purchase prices' : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Recorded in SelfOS'
    : 'Sync domains or add purchase prices to estimate spend'

  const upcomingValue = upcomingLabel ?? '—'
  const upcomingDetail = upcomingLabel
    ? stats.pendingInvoiceCount > 0
      ? `${stats.pendingInvoiceCount} upcoming renewal${stats.pendingInvoiceCount === 1 ? '' : 's'} synced from Porkbun`
      : 'Upcoming renewals synced from Porkbun'
    : 'Sync from Porkbun to import renewal invoices'

  const balanceValue =
    resolvedBalance?.display ??
    (resolvedBalance?.isSynced ? '$0.00' : '—')
  const balanceDetail = resolvedBalance?.isSynced
    ? resolvedBalance.cents != null
      ? `${resolvedBalance.cents}¢ available Porkbun account credit`
      : 'Available Porkbun account credit'
    : 'Sync from Porkbun to refresh balance'

  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex items-center gap-2">
        <PorkbunBrandIcon size="sm" />
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Billing overview
        </h2>
      </div>

      <div
        className="w-full rounded-xl border px-4 py-4 shadow-xs sm:px-5"
        style={{
          borderColor: `${porkbunBrandColor}35`,
          background:
            'linear-gradient(135deg, color-mix(in srgb, #E91E8C 10%, transparent), transparent 55%)',
        }}
      >
        <p className="mb-4 text-sm text-muted-foreground">
          Spending snapshot for domains on this Porkbun account.
        </p>

        <div className="grid gap-3 sm:grid-cols-3">
          <StatBlock
            icon={IconGlobe}
            label="Domains"
            value={domainValue}
            detail={domainDetail}
            isLoading={isLoading}
          />
          <StatBlock
            icon={IconReceipt2}
            label={stats.paidIsEstimated ? 'Paid till now (est.)' : 'Paid till now'}
            value={paidValue}
            detail={paidDetail}
            isLoading={isLoading}
          />
          <StatBlock
            icon={IconCalendarDollar}
            label="Upcoming renewals"
            value={upcomingValue}
            detail={upcomingDetail}
            isLoading={isLoading}
          />
          <StatBlock
            icon={IconReceipt2}
            label="Balance"
            value={balanceValue}
            detail={balanceDetail}
            isLoading={isLoading}
          />
        </div>
      </div>
    </section>
  )
}