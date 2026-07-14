import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api'
import type { SshConnectConfig } from '@/lib/ssh-ws'

export type BackendSshSession = {
  id: string
  label: string
  host: string
  port: number
  username: string
  status: 'connecting' | 'connected' | 'error' | 'closed'
  error_message?: string | null
  cols: number
  rows: number
  created_at: string
  updated_at: string
}

export async function fetchSshSessions(): Promise<BackendSshSession[]> {
  return apiGet<BackendSshSession[]>('/api/v1/ssh-sessions')
}

export async function createSshSession(
  label: string,
  config: SshConnectConfig,
): Promise<BackendSshSession> {
  return apiPost<BackendSshSession>('/api/v1/ssh-sessions', {
    label,
    host: config.host,
    port: config.port,
    username: config.username,
    ...(config.password ? { password: config.password } : {}),
    ...(config.private_key ? { private_key: config.private_key } : {}),
    ...(config.command ? { command: config.command } : {}),
  })
}

export async function deleteSshSession(sessionId: string): Promise<void> {
  await apiDelete(`/api/v1/ssh-sessions/${sessionId}`)
}

export async function renameSshSession(
  sessionId: string,
  label: string,
): Promise<BackendSshSession> {
  return apiPut<BackendSshSession>(`/api/v1/ssh-sessions/${sessionId}`, {
    label,
  })
}