import { Cable, Loader2, Unplug } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import type { SshSession } from '@/hooks/use-ssh-sessions'
import { useSshSessions } from '@/hooks/use-ssh-sessions'
import { formatSshCommand } from '@/lib/ssh-ws'

type SshSessionConnectingOverlayProps = {
  session: SshSession
}

export function SshSessionConnectingOverlay({
  session,
}: SshSessionConnectingOverlayProps) {
  const { sessions, disconnect } = useSshSessions()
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
        <div className="relative flex size-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 shadow-[0_0_32px_-8px_rgba(245,158,11,0.45)]">
          <span
            className="absolute inset-0 rounded-2xl border border-amber-500/20 animate-ping"
            aria-hidden
          />
          <Cable className="relative size-8 text-amber-400" strokeWidth={1.5} />
          <Loader2
            className="absolute -bottom-1.5 -right-1.5 size-5 animate-spin text-amber-500"
            strokeWidth={2}
          />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-sm font-semibold text-zinc-100">Connecting</h2>
          <p className="font-mono text-xs text-zinc-400">
            {formatSshCommand(session)}
          </p>
          <p className="text-xs text-zinc-500">
            The backend is establishing an SSH connection…
          </p>
        </div>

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
  )
}