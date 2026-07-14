import { createFileRoute } from '@tanstack/react-router'

import { SshServerPicker } from '@/components/ssh-server-picker'
import { useSshSessions } from '@/hooks/use-ssh-sessions'

export const Route = createFileRoute('/ssh/')({
  component: SshTerminalHubPage,
})

function SshTerminalHubPage() {
  const { sessions } = useSshSessions()

  if (sessions.length > 0) {
    return null
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-6 lg:px-6">
      <SshServerPicker />
    </div>
  )
}