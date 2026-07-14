import * as React from 'react'

import { SshSessionConnectingOverlay } from '@/components/ssh-session-connecting-overlay'
import { SshSessionFailedOverlay } from '@/components/ssh-session-failed-overlay'
import { SshTerminalView } from '@/components/ssh-terminal-view'
import {
  isSshSessionFailed,
  useSshSessionsState,
  type SshSession,
  type SshSessionStatus,
} from '@/hooks/use-ssh-sessions'
import { cn } from '@/lib/utils'

type SshTerminalWorkspaceProps = {
  activeSessionId: string | null
}

type SshTerminalPaneProps = {
  sessionId: string
  active: boolean
  status: SshSessionStatus
  failed: boolean
  session: SshSession
}

/**
 * One session pane. Memoized so sibling tab status changes (or list polls)
 * do not re-render inactive terminals — and never re-render on keypresses.
 */
const SshTerminalPane = React.memo(function SshTerminalPane({
  sessionId,
  active,
  status,
  failed,
  session,
}: SshTerminalPaneProps) {
  return (
    <div
      className={cn(
        'absolute inset-0 h-full min-h-0 bg-[#111111]',
        active ? 'z-10' : 'z-0 pointer-events-none',
      )}
      aria-hidden={!active}
    >
      <SshTerminalView sessionId={sessionId} active={active} />
      {active && status === 'connecting' && !failed ? (
        <SshSessionConnectingOverlay session={session} />
      ) : null}
      {active && failed ? <SshSessionFailedOverlay session={session} /> : null}
    </div>
  )
}, (prev, next) => {
  return (
    prev.sessionId === next.sessionId &&
    prev.active === next.active &&
    prev.status === next.status &&
    prev.failed === next.failed &&
    // Overlay copy only needs label/host when visible
    (!next.active ||
      (prev.session.label === next.session.label &&
        prev.session.host === next.session.host &&
        prev.session.error === next.session.error))
  )
})

export function SshTerminalWorkspace({
  activeSessionId,
}: SshTerminalWorkspaceProps) {
  const { sessions } = useSshSessionsState()

  if (sessions.length === 0) {
    return null
  }

  return (
    <>
      {sessions.map((session) => (
        <SshTerminalPane
          key={session.id}
          sessionId={session.id}
          active={activeSessionId === session.id}
          status={session.status}
          failed={isSshSessionFailed(session)}
          session={session}
        />
      ))}
    </>
  )
}
