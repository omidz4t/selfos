import type { ReactNode } from 'react'
import { Circle } from 'lucide-react'

import {
  formatLastSuccessfulRequest,
  useActiveWebSocketCount,
  useLastSuccessfulRequestAt,
} from '@/lib/backend-status'
import { resolveBackendUrl, resolveConnectionMode } from '@/lib/backend-url'
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

type BackendConnectionDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  online: boolean
}

type StatRowProps = {
  label: string
  value: ReactNode
}

function StatRow({ label, value }: StatRowProps) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="text-sm text-foreground">{value}</div>
    </div>
  )
}

export function BackendConnectionDialog({
  open,
  onOpenChange,
  online,
}: BackendConnectionDialogProps) {
  const backendUrl = resolveBackendUrl()
  const lastSuccessfulRequestAt = useLastSuccessfulRequestAt()
  const activeWebSocketCount = useActiveWebSocketCount()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-md dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)] [&_[data-slot=dialog-close]]:top-3.5 [&_[data-slot=dialog-close]]:right-3.5 [&_[data-slot=dialog-close]]:rounded-md [&_[data-slot=dialog-close]]:opacity-50 [&_[data-slot=dialog-close]]:hover:bg-muted/60 [&_[data-slot=dialog-close]]:hover:opacity-100"
      >
        <div className="border-b border-border/60 px-6 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-foreground">
            <Circle
              className={cn(
                'size-3',
                online
                  ? 'fill-emerald-500 text-emerald-500'
                  : 'fill-destructive text-destructive',
              )}
            />
            Backend connection
          </DialogTitle>
        </div>

        <div className="space-y-5 px-6 py-5">
          <StatRow
            label="Connection"
            value={
              <div className="space-y-2">
                <p className="font-mono text-xs">{backendUrl}</p>
                <p className="text-xs text-muted-foreground">
                  {resolveConnectionMode()}
                </p>
              </div>
            }
          />

          <StatRow
            label="Last successful request"
            value={formatLastSuccessfulRequest(lastSuccessfulRequestAt)}
          />

          <StatRow
            label="Active WebSocket connections"
            value={online ? String(activeWebSocketCount) : 'Unavailable while offline'}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}