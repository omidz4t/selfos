import {
  IconCalendarDollar,
  IconReceipt2,
  IconServer,
} from '@tabler/icons-react'

import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import {
  formatMonthlyEstimateLabel,
  formatPaidTillNowLabel,
  type HetznerAccountStats,
} from '@/lib/hetzner-account-stats'
import { paidInvoiceCount } from '@/lib/server-invoice-totals'
import { cn } from '@/lib/utils'

type HetznerAccountStatusCardProps = {
  stats: HetznerAccountStats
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

export function HetznerAccountStatusCard({
  stats,
  isLoading = false,
  className,
}: HetznerAccountStatusCardProps) {
  const monthlyLabel = formatMonthlyEstimateLabel(stats)
  const paidLabel = formatPaidTillNowLabel(stats)
  const paidCount = paidInvoiceCount(stats.paidTotals)

  const serverValue = String(stats.serverCount)
  const serverDetail =
    stats.serverCount === 0
      ? 'No billable servers linked'
      : stats.serverCount === 1
        ? '1 active server on this account'
        : `${stats.serverCount} active servers on this account`

  const monthlyValue = monthlyLabel ?? '—'
  const monthlyDetail = monthlyLabel
    ? `${stats.monthLabel} estimate from plan pricing`
    : stats.serverCount > 0
      ? 'Sync servers or add monthly cost to see an estimate'
      : 'Add servers to estimate monthly spend'

  const paidValue = paidLabel ?? '—'
  const paidDetail = paidLabel
    ? paidCount > 0
      ? `${paidCount} paid invoice${paidCount === 1 ? '' : 's'} synced from Hetzner`
      : 'Paid invoices synced from Hetzner'
    : 'Sync from Hetzner to import invoice history'

  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex items-center gap-2">
        <HetznerBrandIcon size="sm" />
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Account overview
        </h2>
      </div>

      <div
        className="w-full rounded-xl border px-4 py-4 shadow-xs sm:px-5"
        style={{
          borderColor: `${hetznerBrandColor}35`,
          background:
            'linear-gradient(135deg, color-mix(in srgb, #d50c2d 10%, transparent), transparent 55%)',
        }}
      >
        <p className="mb-4 text-sm text-muted-foreground">
          Billing snapshot for servers on this Hetzner account.
        </p>

        <div className="grid gap-3 sm:grid-cols-3">
          <StatBlock
            icon={IconServer}
            label="Servers"
            value={serverValue}
            detail={serverDetail}
            isLoading={isLoading}
          />
          <StatBlock
            icon={IconCalendarDollar}
            label="Est. this month"
            value={monthlyValue}
            detail={monthlyDetail}
            isLoading={isLoading}
          />
          <StatBlock
            icon={IconReceipt2}
            label="Paid till now"
            value={paidValue}
            detail={paidDetail}
            isLoading={isLoading}
          />
        </div>
      </div>
    </section>
  )
}