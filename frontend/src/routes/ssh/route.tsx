import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'

import { SshServerPicker } from '@/components/ssh-server-picker'
import { SshTerminalLayout } from '@/components/ssh-terminal-layout'
import { SshTerminalWorkspace } from '@/components/ssh-terminal-workspace'
import { Button } from '@/components/ui/button'
import { isSshSessionFailed, useSshSessions } from '@/hooks/use-ssh-sessions'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/ssh')({
  component: SshRouteLayout,
})

function getSshRouteState(pathname: string) {
  if (pathname === '/ssh' || pathname === '/ssh/') {
    return { kind: 'picker' as const, sessionId: null }
  }

  const match = pathname.match(/^\/ssh\/([^/]+)$/)
  if (match) {
    return { kind: 'session' as const, sessionId: match[1] }
  }

  return { kind: 'picker' as const, sessionId: null }
}

function SessionNotFound() {
  const navigate = useNavigate()
  const { sessions } = useSshSessions()

  return (
    <div className="relative z-10 flex flex-col items-center justify-center gap-4 bg-background px-6 py-24 text-center">
      <h1 className="text-lg font-semibold">Session not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        This terminal tab is no longer active. Open another tab or start a new
        connection.
      </p>
      {sessions.length > 0 ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const next = sessions.at(-1)
            if (next) {
              navigate({
                to: '/ssh/$sessionId',
                params: { sessionId: next.id },
              })
            }
          }}
        >
          Open another tab
        </Button>
      ) : (
        <Button asChild variant="outline">
          <Link to="/ssh">Connect to a server</Link>
        </Button>
      )}
    </div>
  )
}

function SshRouteLayout() {
  const { sessions, sessionsLoading } = useSshSessions()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const { kind, sessionId } = getSshRouteState(pathname)

  if (sessions.length === 0) {
    return <Outlet />
  }

  const session = sessionId
    ? sessions.find((entry) => entry.id === sessionId)
    : undefined
  const activeSessionId = kind === 'picker' ? null : sessionId
  const showPicker = kind === 'picker'
  const showNotFound =
    kind === 'session' && !session && !sessionsLoading

  return (
    <SshTerminalLayout
      activeSessionId={activeSessionId}
      contentClassName={cn(
        showPicker ? 'overflow-hidden' : 'overflow-hidden bg-[#111111]',
        kind === 'session' &&
          session &&
          isSshSessionFailed(session) &&
          'ring-1 ring-inset ring-destructive/30',
      )}
    >
      <div className="relative h-full min-h-0 bg-[#111111]">
        <SshTerminalWorkspace activeSessionId={activeSessionId} />

        {showPicker ? (
          <div className="absolute inset-0 z-10 overflow-y-auto overscroll-y-contain bg-background px-4 py-6 lg:px-6">
            <SshServerPicker />
          </div>
        ) : null}

        {showNotFound ? <SessionNotFound /> : null}
      </div>
    </SshTerminalLayout>
  )
}