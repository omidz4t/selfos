import type { SshSessionStatus } from '@/hooks/use-ssh-sessions'
import { isDemoMode } from '@/lib/backend-config'
import {
  trackWebSocketClosed,
  trackWebSocketOpened,
} from '@/lib/backend-status'
import {
  demoShellBanner,
  demoShellPrompt,
  runDemoShellCommand,
  type DemoShellMeta,
} from '@/lib/demo-ssh-shell'
import {
  decodeBinaryPtyFrame,
  decodePayload,
  encodeStdinBinary,
  formatSshCommand,
  sshWebSocketUrl,
  type WsServerMessage,
} from '@/lib/ssh-ws'

type StatusListener = (status: SshSessionStatus, error?: string) => void
type OutputListener = (chunk: string) => void
type ResetListener = () => void

export class SshConnection {
  private ws: WebSocket | null = null
  private connectTimeout: number | undefined
  private statusListeners = new Set<StatusListener>()
  private outputListeners = new Set<OutputListener>()
  private resetListeners = new Set<ResetListener>()
  private transcript = ''
  private disposed = false
  private reconnecting = false
  private historyLoaded = false
  private lastError: string | undefined
  private sessionMeta:
    | { host: string; port: number; username: string; label: string }
    | null = null
  /** Demo mode: in-browser fake PTY (no WebSocket). */
  private demoMode = false
  private demoLineBuffer = ''
  private demoMeta: DemoShellMeta = {
    host: 'selfos-demo',
    username: 'root',
  }

  constructor(
    private readonly sessionId: string,
    onStatus: StatusListener,
  ) {
    this.statusListeners.add(onStatus)
    this.start()
  }

  getTranscript(): string {
    return this.transcript
  }

  subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  subscribeOutput(listener: OutputListener): () => void {
    this.outputListeners.add(listener)
    return () => {
      this.outputListeners.delete(listener)
    }
  }

  subscribeReset(listener: ResetListener): () => void {
    this.resetListeners.add(listener)
    return () => {
      this.resetListeners.delete(listener)
    }
  }

  reconnect(): void {
    // Allow re-open after demo shell `exit` (which sets disposed).
    this.disposed = false
    this.reconnecting = true
    this.lastError = undefined
    this.demoMode = false
    this.demoLineBuffer = ''

    if (this.connectTimeout) {
      window.clearTimeout(this.connectTimeout)
      this.connectTimeout = undefined
    }

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      this.ws.close()
    }
    this.ws = null
    this.historyLoaded = false
    this.transcript = ''
    this.lastResize = null
    this.pendingResize = null
    this.lastEmittedStatus = undefined
    this.lastEmittedError = undefined

    for (const listener of this.resetListeners) {
      listener()
    }

    this.start()
  }

  private lastResize: { cols: number; rows: number } | null = null
  private pendingResize: { cols: number; rows: number } | null = null

  sendStdin(data: string): void {
    if (this.demoMode) {
      this.handleDemoStdin(data)
      return
    }
    if (this.ws?.readyState === WebSocket.OPEN) {
      // Binary frames avoid base64+JSON on every keystroke (server accepts raw Binary).
      const bytes = encodeStdinBinary(data)
      // Copy into a plain ArrayBuffer for strict DOM lib typing.
      const copy = new Uint8Array(bytes.byteLength)
      copy.set(bytes)
      this.ws.send(copy)
    }
  }

  sendResize(cols: number, rows: number): void {
    const safeCols = Math.max(2, Math.min(500, Math.floor(cols)))
    const safeRows = Math.max(2, Math.min(500, Math.floor(rows)))
    this.pendingResize = { cols: safeCols, rows: safeRows }

    if (this.demoMode) {
      this.lastResize = { cols: safeCols, rows: safeRows }
      this.pendingResize = null
      return
    }

    if (this.ws?.readyState !== WebSocket.OPEN) {
      return
    }

    if (
      this.lastResize?.cols === safeCols &&
      this.lastResize?.rows === safeRows
    ) {
      return
    }

    this.lastResize = { cols: safeCols, rows: safeRows }
    this.pendingResize = null
    this.ws.send(
      JSON.stringify({
        type: 'resize',
        cols: safeCols,
        rows: safeRows,
      }),
    )
  }

  private flushPendingResize(): void {
    if (!this.pendingResize) {
      return
    }

    const { cols, rows } = this.pendingResize
    this.lastResize = null
    this.sendResize(cols, rows)
  }

  close(): void {
    this.disposed = true
    if (this.connectTimeout) {
      window.clearTimeout(this.connectTimeout)
      this.connectTimeout = undefined
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      this.ws.close()
    }
    this.ws = null
    this.statusListeners.clear()
    this.outputListeners.clear()
    this.resetListeners.clear()
  }

  private lastEmittedStatus: SshSessionStatus | undefined
  private lastEmittedError: string | undefined

  private emitStatus(status: SshSessionStatus, error?: string): void {
    if (error) {
      this.lastError = error
    }

    const effectiveStatus: SshSessionStatus =
      status === 'error' || (status === 'closed' && this.lastError)
        ? 'error'
        : status
    const effectiveError = error ?? this.lastError

    // Avoid notifying React when nothing changed (prevents tree re-renders).
    if (
      this.lastEmittedStatus === effectiveStatus &&
      this.lastEmittedError === effectiveError
    ) {
      return
    }
    this.lastEmittedStatus = effectiveStatus
    this.lastEmittedError = effectiveError

    for (const listener of this.statusListeners) {
      listener(effectiveStatus, effectiveError)
    }
  }

  private appendOutput(data: string): void {
    // Cap in-memory transcript so long sessions do not grow without bound
    // (reconnect history still comes from the backend).
    const maxTranscript = 512_000
    this.transcript =
      this.transcript.length + data.length > maxTranscript
        ? (this.transcript + data).slice(-maxTranscript)
        : this.transcript + data
    for (const listener of this.outputListeners) {
      listener(data)
    }
  }

  private mapBackendStatus(status: string): SshSessionStatus {
    if (status === 'connected') {
      return 'connected'
    }
    if (status === 'error') {
      return 'error'
    }
    if (status === 'closed') {
      return 'closed'
    }
    return 'connecting'
  }

  private handleDemoStdin(data: string): void {
    if (this.disposed) {
      return
    }

    for (const char of data) {
      // Enter
      if (char === '\r' || char === '\n') {
        this.appendOutput('\r\n')
        const line = this.demoLineBuffer
        this.demoLineBuffer = ''
        const result = runDemoShellCommand(line, this.demoMeta)
        if (result.output) {
          this.appendOutput(result.output)
        }
        if (result.exit) {
          this.emitStatus('closed')
          this.disposed = true
        }
        continue
      }

      // Backspace
      if (char === '\u007f' || char === '\b') {
        if (this.demoLineBuffer.length > 0) {
          this.demoLineBuffer = this.demoLineBuffer.slice(0, -1)
          this.appendOutput('\b \b')
        }
        continue
      }

      // Ctrl+C
      if (char === '\u0003') {
        this.demoLineBuffer = ''
        this.appendOutput('^C\r\n' + demoShellPrompt(this.demoMeta))
        continue
      }

      // Ctrl+D on empty line → exit
      if (char === '\u0004') {
        if (this.demoLineBuffer.length === 0) {
          this.appendOutput('logout\r\n')
          this.emitStatus('closed')
          this.disposed = true
        }
        continue
      }

      // Ignore other control chars
      if (char < ' ' && char !== '\t') {
        continue
      }

      this.demoLineBuffer += char
      this.appendOutput(char)
    }
  }

  private startDemo(): void {
    this.demoMode = true
    this.emitStatus('connecting')

    const boot = async () => {
      // Prefer session row for host/username (create + seed).
      try {
        const { apiGet } = await import('@/lib/api')
        const row = await apiGet<{
          host?: string
          username?: string
          label?: string
          port?: number
        }>(`/api/v1/ssh-sessions/${this.sessionId}`)
        this.demoMeta = {
          host: String(row.host ?? 'selfos-demo'),
          username: String(row.username ?? 'root'),
          label: typeof row.label === 'string' ? row.label : undefined,
        }
        this.sessionMeta = {
          host: this.demoMeta.host,
          port: Number(row.port ?? 22),
          username: this.demoMeta.username,
          label: this.demoMeta.label ?? `${this.demoMeta.username}@${this.demoMeta.host}`,
        }
      } catch {
        // Keep defaults
      }

      if (this.disposed) {
        return
      }

      this.emitStatus('connected')
      this.appendOutput(demoShellBanner(this.demoMeta))
      this.flushPendingResize()
    }

    void boot()
  }

  private start(): void {
    if (typeof window !== 'undefined' && isDemoMode()) {
      this.startDemo()
      return
    }

    const wsUrl = sshWebSocketUrl(this.sessionId)
    const ws = new WebSocket(wsUrl)
    ws.binaryType = 'arraybuffer'
    this.ws = ws

    let tracked = true
    const releaseWebSocket = () => {
      if (!tracked) {
        return
      }
      tracked = false
      trackWebSocketClosed()
    }

    trackWebSocketOpened()
    ws.addEventListener('close', releaseWebSocket, { once: true })

    this.emitStatus('connecting')

    this.connectTimeout = window.setTimeout(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.CONNECTING) {
        return
      }
      const message = `WebSocket timed out (${wsUrl}). Is the backend running on :8070?`
      this.emitStatus('error', message)
      this.ws.close()
    }, 10_000)

    ws.addEventListener('open', () => {
      if (this.connectTimeout) {
        window.clearTimeout(this.connectTimeout)
        this.connectTimeout = undefined
      }
    })

    ws.addEventListener('message', (event) => {
      if (this.disposed) {
        return
      }

      const raw = event.data

      // Hot path: binary PTY frames from the backend.
      if (raw instanceof ArrayBuffer) {
        const decoded = decodeBinaryPtyFrame(raw)
        if (decoded) {
          this.appendOutput(decoded.text)
        }
        return
      }
      if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(raw)) {
        const view = raw as ArrayBufferView
        const copy = view.buffer.slice(
          view.byteOffset,
          view.byteOffset + view.byteLength,
        ) as ArrayBuffer
        const decoded = decodeBinaryPtyFrame(copy)
        if (decoded) {
          this.appendOutput(decoded.text)
        }
        return
      }
      if (typeof Blob !== 'undefined' && raw instanceof Blob) {
        void raw.arrayBuffer().then((buffer) => {
          if (this.disposed) {
            return
          }
          const decoded = decodeBinaryPtyFrame(buffer)
          if (decoded) {
            this.appendOutput(decoded.text)
          }
        })
        return
      }

      let message: WsServerMessage
      try {
        message = JSON.parse(String(raw)) as WsServerMessage
      } catch {
        return
      }

      switch (message.type) {
        case 'session':
          this.sessionMeta = {
            host: message.host,
            port: message.port,
            username: message.username,
            label: message.label,
          }
          if (message.error_message) {
            this.lastError = message.error_message
          }
          this.emitStatus(
            this.mapBackendStatus(message.status),
            message.error_message,
          )
          break
        case 'history':
          if (!this.historyLoaded) {
            this.historyLoaded = true
            for (const chunk of message.chunks) {
              this.appendOutput(decodePayload(chunk.data))
            }
          }
          break
        case 'connected':
          this.emitStatus('connected')
          this.flushPendingResize()
          break
        case 'stdout':
        case 'stderr':
          // JSON/base64 fallback (history-compatible / older servers).
          this.appendOutput(decodePayload(message.data))
          break
        case 'error':
          this.emitStatus('error', message.message)
          break
        case 'exit_status':
          break
        case 'closed':
          this.emitStatus('closed')
          break
      }
    })

    ws.addEventListener('close', () => {
      if (this.connectTimeout) {
        window.clearTimeout(this.connectTimeout)
        this.connectTimeout = undefined
      }
      if (this.disposed) {
        return
      }
      if (this.reconnecting) {
        this.reconnecting = false
        return
      }
      if (this.lastError) {
        this.emitStatus('error', this.lastError)
        return
      }
      this.emitStatus('closed')
    })

    ws.addEventListener('error', () => {
      if (this.connectTimeout) {
        window.clearTimeout(this.connectTimeout)
        this.connectTimeout = undefined
      }
      if (this.disposed) {
        return
      }
      const label = this.sessionMeta
        ? formatSshCommand(this.sessionMeta)
        : `session ${this.sessionId}`
      const message = `WebSocket connection failed (${label})`
      this.emitStatus('error', message)
    })
  }
}