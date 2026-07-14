import { IconLoader2, IconRefresh, IconTrash } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { LinodeBrandIcon } from '@/lib/linode-brand'
import type { ServerDeleteResponse } from '@/lib/server-delete-api'
import { cn } from '@/lib/utils'

type ServerDeletingCardProps = {
  serverName: string
  syncing: boolean
  lastCheckedAt: Date | null
  pollIntervalMs: number
  lastResult?: ServerDeleteResponse | null
  onSync: () => void
  className?: string
}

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

export function ServerDeletingCard({
  serverName,
  syncing,
  lastCheckedAt,
  pollIntervalMs,
  onSync,
  className,
}: ServerDeletingCardProps) {
  const checkedLabel = formatCheckedAt(lastCheckedAt)

  return (
    <div
      className={cn(
        'w-full rounded-xl border border-destructive/25 bg-gradient-to-r from-destructive/10 via-destructive/5 to-background px-4 py-4 shadow-xs sm:px-5',
        className,
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-destructive/20 bg-background/80 text-destructive">
            {syncing ? (
              <IconLoader2 className="size-5 animate-spin" />
            ) : (
              <IconTrash className="size-5" />
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-semibold text-foreground">Deleting server</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Linode is removing{' '}
              <span className="font-medium text-foreground">{serverName}</span>. This
              record stays in SelfOS with status{' '}
              <span className="font-medium text-foreground">Deleted</span> until the
              instance is gone.
            </p>
            <p className="inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <LinodeBrandIcon size="sm" />
              <span>
                {checkedLabel
                  ? `Last checked ${checkedLabel}.`
                  : 'Waiting for first status check.'}{' '}
                Auto-checks every {Math.round(pollIntervalMs / 1000)} seconds.
              </span>
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 gap-1.5 self-start border-destructive/30 sm:self-center"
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