export type SshConnectConfig = {
  host: string
  port: number
  username: string
  password?: string
  private_key?: string
  command?: string
}

export type WsServerMessage =
  | {
      type: 'session'
      id: string
      status: string
      label: string
      host: string
      port: number
      username: string
      error_message?: string
    }
  | {
      type: 'history'
      chunks: { stream: string; data: string }[]
    }
  | { type: 'connected' }
  | { type: 'stdout'; data: string }
  | { type: 'stderr'; data: string }
  | { type: 'exit_status'; code: number }
  | { type: 'error'; message: string }
  | { type: 'closed' }

export const SSH_TEST_DOCKER_NAME = 'test-server-docker'

export const SSH_TEST_DOCKER: SshConnectConfig = {
  host: '127.0.0.1',
  port: 2222,
  username: 'root',
  password: 'root',
}

/** Must match Makefile BACKEND_PORT / vite proxy (not the old :3000 default). */
const DEFAULT_DEV_BACKEND = 'http://127.0.0.1:8070'

/** Matches backend `WS_BINARY_STDOUT` / `WS_BINARY_STDERR`. */
export const WS_BINARY_STDOUT = 0
export const WS_BINARY_STDERR = 1

function backendWebSocketUrl(httpBase: string, sessionId: string): string {
  const url = new URL(httpBase)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = `/ws/ssh/${sessionId}`
  url.search = ''
  url.hash = ''
  return url.toString()
}

export function sshWebSocketUrl(sessionId: string): string {
  if (typeof window === 'undefined') {
    return ''
  }

  // TanStack Start dev middleware blocks Vite's /ws proxy — connect
  // directly to the Rust backend in development.
  if (import.meta.env.DEV) {
    const envBackend = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim()
    // Prefer configured URL; otherwise same hostname as the UI with API port
    // so LAN access (http://192.168.x.x:8071) still reaches the API.
    const httpBase =
      envBackend ||
      `http://${window.location.hostname}:8070` ||
      DEFAULT_DEV_BACKEND
    return backendWebSocketUrl(httpBase, sessionId)
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/ssh/${sessionId}`
}

export function decodePayload(data: string): string {
  const binary = atob(data)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function encodePayload(data: string): string {
  const bytes = new TextEncoder().encode(data)
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

/** Raw UTF-8 bytes for binary WebSocket stdin (no base64). */
export function encodeStdinBinary(data: string): Uint8Array {
  return textEncoder.encode(data)
}

/** Decode a binary PTY frame from the server: `[stream_tag, ...bytes]`. */
export function decodeBinaryPtyFrame(
  buffer: ArrayBuffer,
): { stream: 'stdout' | 'stderr'; text: string } | null {
  const bytes = new Uint8Array(buffer)
  if (bytes.length === 0) {
    return null
  }
  const tag = bytes[0]
  const payload = bytes.subarray(1)
  const text = textDecoder.decode(payload)
  if (tag === WS_BINARY_STDERR) {
    return { stream: 'stderr', text }
  }
  if (tag === WS_BINARY_STDOUT) {
    return { stream: 'stdout', text }
  }
  // Unknown tag — treat entire buffer as stdout for forward compatibility.
  return { stream: 'stdout', text: textDecoder.decode(bytes) }
}

export function isTestDockerServer(record: Record<string, unknown>): boolean {
  return String(record.name ?? '') === SSH_TEST_DOCKER_NAME
}

export function serverSshConfig(
  record: Record<string, unknown>,
  password?: string,
): SshConnectConfig {
  const host =
    String(record.ipv4 ?? record.hostname ?? '127.0.0.1').trim() || '127.0.0.1'
  const port = Number.parseInt(String(record.ssh_port ?? ''), 10) || 22
  const username = String(record.ssh_user || 'root')
  const resolvedPassword = password ?? (isTestDockerServer(record) ? 'root' : undefined)

  return {
    host,
    port,
    username,
    ...(resolvedPassword ? { password: resolvedPassword } : {}),
  }
}

export function serverLabel(record: Record<string, unknown>): string {
  const name = String(record.name || record.hostname || 'Server')
  const id =
    typeof record.id === 'string' ? record.id : String(record.id ?? '')
  return id ? `${name} (#${id})` : name
}

export function formatSshCommand(
  config: Pick<SshConnectConfig, 'username' | 'host' | 'port'>,
): string {
  const portFlag =
    config.port === 22 ? '' : ` -p ${config.port}`
  return `ssh ${config.username}@${config.host}${portFlag}`
}