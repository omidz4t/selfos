import * as React from 'react'
import { IconTerminal2 } from '@tabler/icons-react'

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

type ServerSshConnectDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  serverLabel: string
  initialConfig: SshConnectConfig
  onConnect: (config: SshConnectConfig) => void
}

export function ServerSshConnectDialog({
  open,
  onOpenChange,
  serverLabel: _serverLabel,
  initialConfig,
  onConnect,
}: ServerSshConnectDialogProps) {
  const [host, setHost] = React.useState(initialConfig.host)
  const [port, setPort] = React.useState(String(initialConfig.port))
  const [username, setUsername] = React.useState(initialConfig.username)
  const [password, setPassword] = React.useState(initialConfig.password ?? '')

  React.useEffect(() => {
    if (!open) {
      return
    }
    setHost(initialConfig.host)
    setPort(String(initialConfig.port))
    setUsername(initialConfig.username)
    setPassword(initialConfig.password ?? '')
  }, [open, initialConfig])

  const sshCommand = React.useMemo(() => {
    const parsedPort = Number(port)
    if (!host.trim() || !username.trim() || !Number.isFinite(parsedPort)) {
      return null
    }

    return formatSshCommand({
      host: host.trim(),
      port: parsedPort,
      username: username.trim(),
    })
  }, [host, port, username])

  const handleConnect = () => {
    const parsedPort = Number(port)
    if (!host.trim() || !username.trim() || !Number.isFinite(parsedPort)) {
      return
    }

    onConnect({
      host: host.trim(),
      port: parsedPort,
      username: username.trim(),
      ...(password ? { password } : {}),
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle className="flex items-center gap-2 text-[15px]">
          <IconTerminal2 className="size-4" />
          SSH Terminal
        </DialogTitle>
        <DialogDescription className="font-mono text-xs">
          {sshCommand ?? `ssh ${username}@${host || 'host'}`}
        </DialogDescription>

        <div className="grid gap-3 py-2">
          <div className="grid gap-1.5">
            <Label htmlFor="ssh-host">Host</Label>
            <Input
              id="ssh-host"
              value={host}
              onChange={(event) => setHost(event.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="ssh-port">Port</Label>
              <Input
                id="ssh-port"
                value={port}
                onChange={(event) => setPort(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ssh-user">User</Label>
              <Input
                id="ssh-user"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ssh-password">Password</Label>
            <Input
              id="ssh-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Required unless key auth is configured server-side"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleConnect}>
            Connect
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}