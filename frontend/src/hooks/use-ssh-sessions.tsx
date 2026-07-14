import * as React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { notify } from '@/lib/notifications'

import { SshConnection } from '@/lib/ssh-connection'
import {
  createSshSession,
  deleteSshSession,
  fetchSshSessions,
  renameSshSession,
  type BackendSshSession,
} from '@/lib/ssh-sessions-api'
import type { SshConnectConfig } from '@/lib/ssh-ws'

export type SshSessionStatus = 'connecting' | 'connected' | 'error' | 'closed'

export function isSshSessionFailed(session: SshSession): boolean {
  return session.status === 'error' || Boolean(session.error?.trim())
}

export type SshSession = {
  id: string
  label: string
  host: string
  port: number
  username: string
  status: SshSessionStatus
  error?: string
}

type SshSessionsState = {
  sessions: SshSession[]
  sessionsLoading: boolean
}

type SshSessionsActions = {
  connect: (label: string, config: SshConnectConfig) => Promise<string>
  disconnect: (sessionId: string) => Promise<void>
  reconnect: (sessionId: string) => void
  renameSession: (sessionId: string, label: string) => Promise<void>
  updateSession: (
    sessionId: string,
    patch: Partial<Pick<SshSession, 'status' | 'error' | 'label'>>,
  ) => void
  getConnection: (sessionId: string) => SshConnection | undefined
  ensureConnection: (sessionId: string) => SshConnection | undefined
  detachConnection: (sessionId: string) => void
}

/** Full value kept for backward-compatible `useSshSessions()`. */
type SshSessionsContextValue = SshSessionsState & SshSessionsActions

const defaultState: SshSessionsState = {
  sessions: [],
  sessionsLoading: false,
}

const defaultActions: SshSessionsActions = {
  connect: async () => '',
  disconnect: async () => {},
  reconnect: () => {},
  renameSession: async () => {},
  updateSession: () => {},
  getConnection: () => undefined,
  ensureConnection: () => undefined,
  detachConnection: () => {},
}

/**
 * Split contexts so consumers that only need stable actions (e.g. the xterm
 * host) do not re-render when the session list / status badges update.
 */
const SshSessionsStateContext =
  React.createContext<SshSessionsState>(defaultState)
const SshSessionsActionsContext =
  React.createContext<SshSessionsActions>(defaultActions)
/** Primitive count — consumers skip re-render when the number is unchanged. */
const SshSessionCountContext = React.createContext(0)

const EMPTY_BACKEND_SESSIONS: BackendSshSession[] = []

function mapBackendSession(row: BackendSshSession): SshSession {
  return {
    id: row.id,
    label: row.label,
    host: row.host,
    port: row.port,
    username: row.username,
    status:
      row.status === 'connected' ||
      row.status === 'error' ||
      row.status === 'closed'
        ? row.status
        : 'connecting',
    error: row.error_message ?? undefined,
  }
}

/** Stable signature so identical session lists do not thrash React. */
function sessionsSignature(sessions: SshSession[]): string {
  return sessions
    .map(
      (session) =>
        `${session.id}\0${session.label}\0${session.status}\0${session.error ?? ''}\0${session.host}\0${session.port}\0${session.username}`,
    )
    .join('\n')
}

export function SshSessionsProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const queryClient = useQueryClient()
  const connectionsRef = React.useRef(new Map<string, SshConnection>())
  const liveStatusRef = React.useRef(
    new Map<string, Partial<Pick<SshSession, 'status' | 'error' | 'label'>>>(),
  )
  const [liveVersion, setLiveVersion] = React.useState(0)
  const sessionsCacheRef = React.useRef<SshSession[]>([])
  const sessionsSignatureRef = React.useRef('')

  const { data, isLoading: sessionsLoading } = useQuery({
    queryKey: ['ssh-sessions'],
    queryFn: fetchSshSessions,
    staleTime: 5_000,
    refetchInterval: 15_000,
  })

  const backendSessions = data ?? EMPTY_BACKEND_SESSIONS

  const sessions = React.useMemo(() => {
    const next = backendSessions.map((row) => {
      const mapped = mapBackendSession(row)
      const live = liveStatusRef.current.get(mapped.id)
      if (!live) {
        return mapped
      }

      const merged = { ...mapped, ...live }

      if (live.status === 'connecting') {
        return merged
      }

      if (mapped.status === 'error' || mapped.error) {
        return {
          ...merged,
          status: 'error' as const,
          error: live.error ?? mapped.error,
        }
      }

      if (live.status === 'error' || live.error) {
        return {
          ...merged,
          status: 'error' as const,
          error: live.error ?? mapped.error,
        }
      }

      return merged
    })

    // Preserve previous array reference when nothing user-visible changed.
    // Stops tabs/sidebar/workspace from re-rendering on no-op poll ticks.
    const signature = sessionsSignature(next)
    if (
      signature === sessionsSignatureRef.current &&
      sessionsCacheRef.current.length === next.length
    ) {
      return sessionsCacheRef.current
    }
    sessionsSignatureRef.current = signature
    sessionsCacheRef.current = next
    return next
  }, [backendSessions, liveVersion])

  const sessionsRef = React.useRef(sessions)
  sessionsRef.current = sessions

  const updateSession = React.useCallback(
    (
      sessionId: string,
      patch: Partial<Pick<SshSession, 'status' | 'error' | 'label'>>,
    ) => {
      const current = liveStatusRef.current.get(sessionId) ?? {}
      const next = { ...current, ...patch }
      if (
        current.status === next.status &&
        current.error === next.error &&
        current.label === next.label
      ) {
        return
      }
      liveStatusRef.current.set(sessionId, next)
      setLiveVersion((version) => version + 1)
    },
    [],
  )

  const startConnection = React.useCallback(
    (sessionId: string) => {
      if (typeof window === 'undefined') {
        return undefined
      }

      const existing = connectionsRef.current.get(sessionId)
      if (existing) {
        return existing
      }

      const connection = new SshConnection(sessionId, (status, error) => {
        // Only push into React when status/error actually change (deduped in updateSession).
        updateSession(sessionId, { status, error })
      })
      connectionsRef.current.set(sessionId, connection)
      return connection
    },
    [updateSession],
  )

  React.useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    for (const row of backendSessions) {
      if (row.status === 'connecting' || row.status === 'connected') {
        startConnection(row.id)
      }
    }
  }, [backendSessions, startConnection])

  const connect = React.useCallback(
    async (label: string, config: SshConnectConfig) => {
      const created = await createSshSession(label, config)
      await queryClient.invalidateQueries({ queryKey: ['ssh-sessions'] })
      startConnection(created.id)
      return created.id
    },
    [queryClient, startConnection],
  )

  const disconnect = React.useCallback(
    async (sessionId: string) => {
      connectionsRef.current.get(sessionId)?.close()
      connectionsRef.current.delete(sessionId)
      liveStatusRef.current.delete(sessionId)

      try {
        await deleteSshSession(sessionId)
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to disconnect session'
        notify.error(message)
      }

      await queryClient.invalidateQueries({ queryKey: ['ssh-sessions'] })
    },
    [queryClient],
  )

  const getConnection = React.useCallback((sessionId: string) => {
    return connectionsRef.current.get(sessionId)
  }, [])

  const ensureConnection = React.useCallback(
    (sessionId: string) => {
      const existing = connectionsRef.current.get(sessionId)
      if (existing) {
        return existing
      }

      const session = sessionsRef.current.find((entry) => entry.id === sessionId)
      if (!session || session.status === 'closed' || isSshSessionFailed(session)) {
        return undefined
      }

      return startConnection(sessionId)
    },
    [startConnection],
  )

  const detachConnection = React.useCallback((sessionId: string) => {
    connectionsRef.current.get(sessionId)?.close()
    connectionsRef.current.delete(sessionId)
  }, [])

  const reconnect = React.useCallback(
    (sessionId: string) => {
      const session = sessionsRef.current.find((entry) => entry.id === sessionId)
      if (!session) {
        return
      }

      updateSession(sessionId, { status: 'connecting', error: undefined })

      const existing = connectionsRef.current.get(sessionId)
      if (existing) {
        existing.reconnect()
        return
      }

      startConnection(sessionId)
    },
    [startConnection, updateSession],
  )

  const renameSession = React.useCallback(
    async (sessionId: string, label: string) => {
      const trimmed = label.trim()
      if (!trimmed) {
        return
      }

      const previous = sessionsRef.current.find((entry) => entry.id === sessionId)
      if (!previous || previous.label === trimmed) {
        return
      }

      updateSession(sessionId, { label: trimmed })

      try {
        await renameSshSession(sessionId, trimmed)
        await queryClient.invalidateQueries({ queryKey: ['ssh-sessions'] })
      } catch (error) {
        updateSession(sessionId, { label: previous.label })
        const message =
          error instanceof Error ? error.message : 'Failed to rename session'
        notify.error(message)
        throw error
      }
    },
    [queryClient, updateSession],
  )

  // Actions are intentionally independent of `sessions` so the actions context
  // identity stays stable across status polls / keystroke-unrelated updates.
  const actions = React.useMemo<SshSessionsActions>(
    () => ({
      connect,
      disconnect,
      reconnect,
      renameSession,
      updateSession,
      getConnection,
      ensureConnection,
      detachConnection,
    }),
    [
      connect,
      disconnect,
      reconnect,
      renameSession,
      updateSession,
      getConnection,
      ensureConnection,
      detachConnection,
    ],
  )

  const state = React.useMemo<SshSessionsState>(
    () => ({
      sessions,
      sessionsLoading,
    }),
    [sessions, sessionsLoading],
  )

  return (
    <SshSessionsActionsContext.Provider value={actions}>
      <SshSessionsStateContext.Provider value={state}>
        <SshSessionCountContext.Provider value={sessions.length}>
          {children}
        </SshSessionCountContext.Provider>
      </SshSessionsStateContext.Provider>
    </SshSessionsActionsContext.Provider>
  )
}

/** Session list + loading flag. Re-renders when sessions change. */
export function useSshSessionsState(): SshSessionsState {
  return React.useContext(SshSessionsStateContext)
}

/**
 * Stable connection/session actions. Does **not** re-render when the session
 * list updates — safe for the xterm host path.
 */
export function useSshSessionsActions(): SshSessionsActions {
  return React.useContext(SshSessionsActionsContext)
}

/** Sidebar badge — re-renders only when the open-session count changes. */
export function useSshSessionCount(): number {
  return React.useContext(SshSessionCountContext)
}

/**
 * Full hook (state + actions). Prefer `useSshSessionsState` /
 * `useSshSessionsActions` in hot paths to avoid unnecessary re-renders.
 */
export function useSshSessions(): SshSessionsContextValue {
  const state = useSshSessionsState()
  const actions = useSshSessionsActions()
  return React.useMemo(
    () => ({
      ...state,
      ...actions,
    }),
    [state, actions],
  )
}
