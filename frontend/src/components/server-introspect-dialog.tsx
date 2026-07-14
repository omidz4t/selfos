import * as React from 'react'
import { IconDatabaseImport } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatSshCommand, type SshConnectConfig } from '@/lib/ssh-ws'

type ServerIntrospectDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  serverLabel: string
  initialConfig: SshConnectConfig
  onStart: (credentials: { password?: string; private_key?: string }) => void
  running?: boolean
}

export function ServerIntrospectDialog({
  open,
  onOpenChange,
  serverLabel,
  initialConfig,
  onStart,
  running = false,
}: ServerIntrospectDialogProps) {
  const [password, setPassword] = React.useState(initialConfig.password ?? '')

  React.useEffect(() => {
    if (!open) {
      return
    }
    setPassword(initialConfig.password ?? '')
  }, [open, initialConfig.password])

  const sshCommand = formatSshCommand(initialConfig)

  const handleStart = () => {
    if (!password.trim()) {
      return
    }
    onStart({ password: password.trim() })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle className="flex items-center gap-2 text-[15px]">
          <IconDatabaseImport className="size-4" />
          Sync from server
        </DialogTitle>
        <DialogDescription className="space-y-1 text-xs">
          <span className="block font-medium text-foreground">{serverLabel}</span>
          <span className="block font-mono">{sshCommand}</span>
          <span className="block text-muted-foreground">
            Connects in the background over SSH, collects OS/hardware info,
            systemd units, and open ports, then updates this server record.
          </span>
        </DialogDescription>

        <div className="grid gap-3 py-2">
          <div className="grid gap-1.5">
            <Label htmlFor="introspect-password">SSH password</Label>
            <Input
              id="introspect-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Required unless key auth is configured server-side"
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  handleStart()
                }
              }}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={running}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleStart}
            disabled={running || !password.trim()}
          >
            {running ? 'Syncing…' : 'Start sync'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}