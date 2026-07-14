import { IconLoader2, IconRefresh } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import { LinodeBrandIcon, linodeBrandColor } from '@/lib/linode-brand'
import { serverStatusLabel } from '@/lib/server-status'
import { cn } from '@/lib/utils'

type ProvisioningProvider = 'linode' | 'hetzner'

type ServerProvisioningCardProps = {
  provider: ProvisioningProvider
  serverName: string
  cloudStatus?: string | null
  syncing: boolean
  lastCheckedAt: Date | null
  pollIntervalMs: number
  selfosStatus?: string | null
  onSync: () => void
  className?: string
}

const providerConfig = {
  linode: {
    label: 'Linode',
    brandColor: linodeBrandColor,
    borderClass: 'border-[#00b050]/25 from-[#00b050]/12 via-[#00b050]/6',
    iconBorderClass: 'border-[#00b050]/20',
    BrandIcon: LinodeBrandIcon,
  },
  hetzner: {
    label: 'Hetzner',
    brandColor: hetznerBrandColor,
    borderClass: 'border-[#d50c2d]/25 from-[#d50c2d]/12 via-[#d50c2d]/6',
    iconBorderClass: 'border-[#d50c2d]/20',
    BrandIcon: HetznerBrandIcon,
  },
} as const

function formatCheckedAt(value: Date | null): string | null {
  if (!value) {
    return null
  }
  return value.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function ServerProvisioningCard({
  provider,
  serverName,
  cloudStatus,
  syncing,
  lastCheckedAt,
  pollIntervalMs,
  selfosStatus,
  onSync,
  className,
}: ServerProvisioningCardProps) {
  const config = providerConfig[provider]
  const { BrandIcon } = config
  const checkedLabel = formatCheckedAt(lastCheckedAt)
  const displayCloudStatus = cloudStatus ?? 'initializing'

  return (
    <div
      className={cn(
        'w-full rounded-xl border bg-gradient-to-r to-background px-4 py-4 shadow-xs sm:px-5',
        config.borderClass,
        className,
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background/80',
              config.iconBorderClass,
            )}
            style={{ color: config.brandColor }}
          >
            {syncing ? (
              <IconLoader2 className="size-5 animate-spin" />
            ) : (
              <BrandIcon size="md" />
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-semibold text-foreground">
              Provisioning
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {config.label} is still setting up{' '}
              <span className="font-medium text-foreground">{serverName}</span>.
              Current {config.label} status:{' '}
              <span className="font-medium text-foreground">
                {displayCloudStatus}
              </span>
              {selfosStatus ? (
                <>
                  {' '}
                  · SelfOS status:{' '}
                  <span className="font-medium text-foreground">
                    {serverStatusLabel(selfosStatus)}
                  </span>
                </>
              ) : null}
              .
            </p>
            <p className="text-xs text-muted-foreground">
              {checkedLabel
                ? `Last checked ${checkedLabel}.`
                : 'Waiting for first status check.'}{' '}
              Auto-checks every {Math.round(pollIntervalMs / 1000)} seconds
              while provisioning.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 gap-1.5 self-start sm:self-center"
          disabled={syncing}
          onClick={onSync}
        >
          {syncing ? (
            <IconLoader2 className="size-4 animate-spin" />
          ) : (
            <IconRefresh className="size-4" />
          )}
          Check status
        </Button>
      </div>
    </div>
  )
}