import { CircleX, RefreshCw, Unplug } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import type { SshSession } from '@/hooks/use-ssh-sessions'
import { useSshSessions } from '@/hooks/use-ssh-sessions'
import { formatSshCommand } from '@/lib/ssh-ws'

type SshSessionFailedOverlayProps = {
  session: SshSession
}

export function SshSessionFailedOverlay({
  session,
}: SshSessionFailedOverlayProps) {
  const { sessions, disconnect, reconnect } = useSshSessions()
  const navigate = useNavigate()

  const handleDisconnect = () => {
    const remaining = sessions.filter((entry) => entry.id !== session.id)
    void disconnect(session.id)

    const next = remaining.at(-1)
    if (next) {
      navigate({
        to: '/ssh/$sessionId',
        params: { sessionId: next.id },
      })
      return
    }

    navigate({ to: '/ssh' })
  }

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#111111]/94 backdrop-blur-[2px]">
      <div className="flex max-w-sm flex-col items-center gap-5 px-6 text-center">
        <div className="flex size-16 items-center justify-center rounded-2xl border border-destructive/35 bg-destructive/10 shadow-[0_0_32px_-8px_rgba(239,68,68,0.45)]">
          <CircleX className="size-8 text-destructive" strokeWidth={1.5} />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-sm font-semibold text-zinc-100">
            Connection failed
          </h2>
          <p className="font-mono text-xs text-zinc-400">
            {formatSshCommand(session)}
          </p>
          <p className="text-xs text-destructive/90">
            {session.error ?? 'Unable to establish an SSH connection.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => reconnect(session.id)}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            <RefreshCw className="size-3.5" />
            Retry
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDisconnect}
            className="border-zinc-700/80 bg-zinc-900/60 text-zinc-300 hover:border-zinc-600 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <Unplug className="size-3.5" />
            Disconnect
          </Button>
        </div>
      </div>
    </div>
  )
}