/**
 * WebSocket clients for SelfOS realtime features (SSH PTY attach + job logs).
 * Bun has a global WebSocket implementation.
 */

export function httpToWsBase(apiUrl: string): string {
  const url = new URL(apiUrl)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = ''
  url.search = ''
  url.hash = ''
  // strip trailing slash from origin-style
  return url.origin
}

export type JobLogLine = {
  ts: string
  stream: string
  text: string
}

export type StreamJobLogsResult = {
  job_id: string
  lines: JobLogLine[]
  finished: boolean
  status?: string
  has_archive?: boolean
  error?: string
  timed_out: boolean
  duration_ms: number
}

/** Connect to /ws/job-logs/{job_id}, collect history + live lines until finished or timeout. */
export async function streamJobLogs(
  apiUrl: string,
  jobId: string,
  options?: { timeout_ms?: number; max_lines?: number },
): Promise<StreamJobLogsResult> {
  const timeoutMs = options?.timeout_ms ?? 120_000
  const maxLines = options?.max_lines ?? 5_000
  const wsUrl = `${httpToWsBase(apiUrl)}/ws/job-logs/${encodeURIComponent(jobId)}`
  const started = Date.now()
  const lines: JobLogLine[] = []

  return new Promise((resolve) => {
    let settled = false
    let finished = false
    let status: string | undefined
    let hasArchive: boolean | undefined
    let error: string | undefined
    let timedOut = false

    const finish = () => {
      if (settled) return
      settled = true
      try {
        ws.close()
      } catch {
        // ignore
      }
      resolve({
        job_id: jobId,
        lines,
        finished,
        status,
        has_archive: hasArchive,
        error,
        timed_out: timedOut,
        duration_ms: Date.now() - started,
      })
    }

    const timer = setTimeout(() => {
      timedOut = true
      finish()
    }, timeoutMs)

    const ws = new WebSocket(wsUrl)

    ws.onmessage = (event) => {
      const raw = typeof event.data === 'string' ? event.data : String(event.data)
      let msg: {
        type?: string
        lines?: JobLogLine[]
        line?: JobLogLine
        status?: string
        has_archive?: boolean
        message?: string
      }
      try {
        msg = JSON.parse(raw)
      } catch {
        return
      }
      if (msg.type === 'history' && Array.isArray(msg.lines)) {
        for (const line of msg.lines) {
          if (lines.length < maxLines) lines.push(line)
        }
      } else if (msg.type === 'line' && msg.line) {
        if (lines.length < maxLines) lines.push(msg.line)
      } else if (msg.type === 'finished') {
        finished = true
        status = msg.status
        hasArchive = msg.has_archive
        clearTimeout(timer)
        finish()
      } else if (msg.type === 'error') {
        error = msg.message ?? 'job log stream error'
        clearTimeout(timer)
        finish()
      }
    }

    ws.onerror = () => {
      error = error ?? `WebSocket error connecting to ${wsUrl}`
      clearTimeout(timer)
      finish()
    }

    ws.onclose = () => {
      clearTimeout(timer)
      finish()
    }
  })
}

export type SshSessionIoResult = {
  session_id: string
  stdout: string
  stderr: string
  events: string[]
  connected: boolean
  exit_code?: number
  error?: string
  timed_out: boolean
  duration_ms: number
}

function decodeB64(data: string): string {
  try {
    return Buffer.from(data, 'base64').toString('utf8')
  } catch {
    return data
  }
}

function decodeBinaryFrame(
  data: ArrayBuffer | Buffer | Uint8Array,
): { stream: 'stdout' | 'stderr'; text: string } | null {
  const bytes =
    data instanceof ArrayBuffer
      ? new Uint8Array(data)
      : data instanceof Uint8Array
        ? data
        : new Uint8Array(data)
  if (bytes.length === 0) return null
  const tag = bytes[0]
  const payload = bytes.subarray(1)
  const text = new TextDecoder().decode(payload)
  if (tag === 1) return { stream: 'stderr', text }
  return { stream: 'stdout', text }
}

/**
 * Attach to an existing SSH session WebSocket, optionally send stdin, collect output.
 * Uses /ws/ssh/{session_id}. Session must already be created via REST.
 */
export async function sshSessionIo(
  apiUrl: string,
  sessionId: string,
  options?: {
    stdin?: string
    /** Close after this many ms of silence after connect (default 2000). */
    idle_ms?: number
    timeout_ms?: number
    /** If true, send close after stdin. */
    close_after?: boolean
  },
): Promise<SshSessionIoResult> {
  const timeoutMs = options?.timeout_ms ?? 60_000
  const idleMs = options?.idle_ms ?? 2_000
  const wsUrl = `${httpToWsBase(apiUrl)}/ws/ssh/${encodeURIComponent(sessionId)}`
  const started = Date.now()
  let stdout = ''
  let stderr = ''
  const events: string[] = []
  let connected = false
  let exitCode: number | undefined
  let error: string | undefined
  let timedOut = false

  return new Promise((resolve) => {
    let settled = false
    let idleTimer: ReturnType<typeof setTimeout> | null = null

    const bumpIdle = () => {
      if (idleTimer) clearTimeout(idleTimer)
      if (options?.stdin !== undefined || connected) {
        idleTimer = setTimeout(() => finish(), idleMs)
      }
    }

    const finish = () => {
      if (settled) return
      settled = true
      if (idleTimer) clearTimeout(idleTimer)
      clearTimeout(hardTimer)
      try {
        ws.close()
      } catch {
        // ignore
      }
      resolve({
        session_id: sessionId,
        stdout,
        stderr,
        events,
        connected,
        exit_code: exitCode,
        error,
        timed_out: timedOut,
        duration_ms: Date.now() - started,
      })
    }

    const hardTimer = setTimeout(() => {
      timedOut = true
      finish()
    }, timeoutMs)

    const ws = new WebSocket(wsUrl)
    // binary frames for PTY (Bun / browsers)
    if ('binaryType' in ws) {
      ;(ws as WebSocket & { binaryType: string }).binaryType = 'arraybuffer'
    }

    ws.onopen = () => {
      events.push('ws_open')
      if (options?.stdin !== undefined && options.stdin.length > 0) {
        // Prefer raw binary stdin (no base64)
        const bytes = new TextEncoder().encode(options.stdin)
        ws.send(bytes)
        if (options.close_after) {
          ws.send(JSON.stringify({ type: 'close' }))
        }
      }
      bumpIdle()
    }

    ws.onmessage = (event) => {
      bumpIdle()
      if (typeof event.data !== 'string') {
        const frame = decodeBinaryFrame(event.data as ArrayBuffer)
        if (frame) {
          if (frame.stream === 'stderr') stderr += frame.text
          else stdout += frame.text
        }
        return
      }
      let msg: {
        type?: string
        data?: string
        message?: string
        code?: number
        status?: string
        chunks?: Array<{ stream: string; data: string }>
      }
      try {
        msg = JSON.parse(event.data)
      } catch {
        return
      }
      events.push(msg.type ?? 'unknown')
      if (msg.type === 'connected') {
        connected = true
      } else if (msg.type === 'stdout' && msg.data) {
        stdout += decodeB64(msg.data)
      } else if (msg.type === 'stderr' && msg.data) {
        stderr += decodeB64(msg.data)
      } else if (msg.type === 'history' && Array.isArray(msg.chunks)) {
        for (const chunk of msg.chunks) {
          const text = decodeB64(chunk.data)
          if (chunk.stream === 'stderr') stderr += text
          else stdout += text
        }
      } else if (msg.type === 'exit_status') {
        exitCode = msg.code
        finish()
      } else if (msg.type === 'error') {
        error = msg.message
        finish()
      } else if (msg.type === 'closed') {
        finish()
      } else if (msg.type === 'session' && msg.status === 'error') {
        // session meta may include error_message in other fields — keep going
      }
    }

    ws.onerror = () => {
      error = error ?? `WebSocket error connecting to ${wsUrl}`
      finish()
    }

    ws.onclose = () => {
      finish()
    }
  })
}

/**
 * Create SSH session with optional command, attach WS, collect output until exit/timeout.
 */
export async function sshRunViaSession(
  apiUrl: string,
  createBody: Record<string, unknown>,
  options?: { timeout_ms?: number; idle_ms?: number },
): Promise<
  SshSessionIoResult & {
    session?: Record<string, unknown>
  }
> {
  const createRes = await fetch(`${apiUrl}/api/v1/ssh-sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(createBody),
  })
  const createText = await createRes.text()
  let session: Record<string, unknown>
  try {
    session = JSON.parse(createText) as Record<string, unknown>
  } catch {
    throw new Error(`create session failed: ${createText}`)
  }
  if (!createRes.ok) {
    throw new Error(
      typeof session.message === 'string'
        ? session.message
        : `create session HTTP ${createRes.status}`,
    )
  }
  const sessionId = String(session.id ?? '')
  if (!sessionId) {
    throw new Error('create session returned no id')
  }

  // Give the backend a moment to start the SSH connection
  await Bun.sleep(300)

  const io = await sshSessionIo(apiUrl, sessionId, {
    timeout_ms: options?.timeout_ms ?? 90_000,
    idle_ms: options?.idle_ms ?? 3_000,
  })

  // Best-effort disconnect
  try {
    await fetch(`${apiUrl}/api/v1/ssh-sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    })
  } catch {
    // ignore
  }

  return { ...io, session }
}
