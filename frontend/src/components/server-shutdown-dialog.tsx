import * as React from 'react'
import { useMutation } from '@tanstack/react-query'
import { IconLoader2 } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'
import { shutdownLinodeServer } from '@/lib/server-shutdown-api'

type ServerShutdownDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  serverId: string
  serverName: string
  linodeInstanceId?: string | null
  description?: React.ReactNode
  onSuccess?: () => void
}

export function ServerShutdownDialog({
  open,
  onOpenChange,
  serverId,
  serverName,
  linodeInstanceId,
  description,
  onSuccess,
}: ServerShutdownDialogProps) {
  const shutdownMutation = useMutation({
    mutationFn: () => shutdownLinodeServer(serverId),
    onSuccess: () => {
      onOpenChange(false)
      notify.success('Server turned off — Linode instance is shutting down')
      onSuccess?.()
    },
    onError: (error) => {
      notify.error(
        formatApiErrorMessage(error) || 'Failed to shut down server',
      )
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>Turn off server?</DialogTitle>
        <DialogDescription asChild>
          <div className="space-y-3 text-sm text-muted-foreground">
            {description ?? (
              <p>
                This sends a graceful shutdown to the Linode instance for{' '}
                <span className="font-medium text-foreground">{serverName}</span>
                .
              </p>
            )}
            <p>
              Services on this server go offline until you boot the instance
              again from Linode. The server record stays in SelfOS.
            </p>
            {linodeInstanceId ? (
              <p className="font-mono text-xs text-foreground">
                Linode instance {linodeInstanceId}
              </p>
            ) : null}
          </div>
        </DialogDescription>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            disabled={shutdownMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={shutdownMutation.isPending}
            onClick={() => shutdownMutation.mutate()}
          >
            {shutdownMutation.isPending ? (
              <>
                <IconLoader2 className="size-4 animate-spin" />
                Shutting down…
              </>
            ) : (
              'Turn off server'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}