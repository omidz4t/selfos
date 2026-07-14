import {
  IconCalendarDollar,
  IconCloud,
  IconCoin,
  IconServer,
} from '@tabler/icons-react'

import { ArvanBrandIcon, arvanBrandColor } from '@/lib/arvan-brand'
import type { ArvanAccountStats } from '@/lib/arvan-wizard-api'
import { cn } from '@/lib/utils'

type ArvanAccountStatusCardProps = {
  stats: ArvanAccountStats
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
  icon: typeof IconServer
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

function formatBalanceLabel(stats: ArvanAccountStats): string | null {
  const display = String(stats.account_balance_display ?? '').trim()
  if (display) {
    return display
  }
  if (stats.account_balance_rials != null) {
    return `${stats.account_balance_rials.toLocaleString()} IRR`
  }
  return null
}

function formatMonthlyEstimateLabel(stats: ArvanAccountStats): string | null {
  const display = String(stats.monthly_estimate_display ?? '').trim()
  if (display) {
    return display
  }
  if (stats.monthly_estimate_rials != null) {
    return `${stats.monthly_estimate_rials.toLocaleString()} IRR`
  }
  return null
}

export function emptyArvanAccountStats(
  accountId = '',
  accountEmail = '',
): ArvanAccountStats {
  return {
    account_id: accountId,
    account_email: accountEmail,
    server_count: 0,
    regions: [],
  }
}

export function ArvanAccountStatusCard({
  stats,
  isLoading = false,
  className,
}: ArvanAccountStatusCardProps) {
  const balanceLabel = formatBalanceLabel(stats)
  const monthlyLabel = formatMonthlyEstimateLabel(stats)
  const linkedDomainCount = stats.linked_domain_count ?? 0
  const cdnReportedCount = stats.cdn_domain_count ?? 0

  const linkedCount = stats.server_count
  const quotaInstances = stats.instances_used ?? 0
  const serverValue = String(linkedCount)
  const serverDetail =
    linkedCount === 0 && quotaInstances > 0
      ? `${quotaInstances} in Arvan quota — import or create to link`
      : linkedCount === 0
        ? 'No servers linked in SelfOS'
        : linkedCount === 1
          ? '1 server linked in SelfOS'
          : `${linkedCount} servers linked in SelfOS`

  const balanceValue = balanceLabel ?? '—'
  const balanceDetail = balanceLabel
    ? stats.balance_synced_at
      ? 'Available Arvan account credit (IRR)'
      : 'Synced Arvan account balance'
    : stats.billing_synced_at
      ? 'Arvan wallet API unavailable — balance could not be fetched'
      : 'Sync from Arvan to refresh balance'

  const monthlyValue = monthlyLabel ?? '—'
  const monthlyDetail = monthlyLabel
    ? stats.billing_synced_at
      ? 'Estimated monthly spend from Arvan billing'
      : 'Monthly estimate synced from Arvan'
    : stats.server_count > 0
      ? 'Sync from Arvan to load billing estimate'
      : 'Import servers to estimate monthly spend'

  const cdnValue = String(linkedDomainCount)
  const cdnDetail =
    linkedDomainCount === 0 && cdnReportedCount > 0
      ? `${cdnReportedCount} in Arvan CDN API — sync to link`
      : linkedDomainCount === 0
        ? cdnReportedCount === 0
          ? 'No CDN domains linked or returned by API'
          : 'No CDN domains linked in SelfOS'
        : linkedDomainCount === 1
          ? '1 CDN domain linked in SelfOS'
          : `${linkedDomainCount} CDN domains linked in SelfOS`

  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex items-center gap-2">
        <ArvanBrandIcon size="sm" />
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Account overview
        </h2>
      </div>

      <div
        className="w-full rounded-xl border px-4 py-4 shadow-xs sm:px-5"
        style={{
          borderColor: `${arvanBrandColor}35`,
          background: `linear-gradient(135deg, color-mix(in srgb, ${arvanBrandColor} 10%, transparent), transparent 55%)`,
        }}
      >
        <p className="mb-4 text-sm text-muted-foreground">
          Billing snapshot for servers and CDN on this Arvan Cloud account.
        </p>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatBlock
            icon={IconServer}
            label="Servers"
            value={serverValue}
            detail={serverDetail}
            isLoading={isLoading}
          />
          <StatBlock
            icon={IconCoin}
            label="Balance"
            value={balanceValue}
            detail={balanceDetail}
            isLoading={isLoading}
          />
          <StatBlock
            icon={IconCalendarDollar}
            label="Est. monthly"
            value={monthlyValue}
            detail={monthlyDetail}
            isLoading={isLoading}
          />
          <StatBlock
            icon={IconCloud}
            label="CDN domains"
            value={cdnValue}
            detail={cdnDetail}
            isLoading={isLoading}
          />
        </div>
      </div>
    </section>
  )
}