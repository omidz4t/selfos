export type JobLogStream = 'info' | 'step' | 'stdout' | 'stderr' | 'error'

export type JobLogLine = {
  ts: string
  stream: JobLogStream
  text: string
}

export type JobLogWsMessage =
  | { type: 'history'; lines: JobLogLine[] }
  | { type: 'line'; line: JobLogLine }
  | { type: 'finished'; status: string; has_archive: boolean }
  | { type: 'error'; message: string }

/** Must match Makefile `BACKEND_PORT` (default 8070). */
const DEFAULT_DEV_BACKEND = 'http://127.0.0.1:8070'

function backendWebSocketUrl(httpBase: string, jobId: string): string {
  const url = new URL(httpBase)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = `/ws/job-logs/${jobId}`
  url.search = ''
  url.hash = ''
  return url.toString()
}

export function jobLogsWebSocketUrl(jobId: string): string {
  if (typeof window === 'undefined') {
    return ''
  }

  if (import.meta.env.DEV) {
    const envBackend = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim()
    const httpBase = envBackend || DEFAULT_DEV_BACKEND
    return backendWebSocketUrl(httpBase, jobId)
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/job-logs/${jobId}`
}

export function parseJobLogMessage(raw: string): JobLogWsMessage | null {
  try {
    return JSON.parse(raw) as JobLogWsMessage
  } catch {
    return null
  }
}

export function streamColor(stream: JobLogStream): string {
  switch (stream) {
    case 'error':
      return 'text-destructive'
    case 'stderr':
      return 'text-amber-600 dark:text-amber-500'
    case 'step':
      return 'text-primary'
    case 'stdout':
      return 'text-foreground/90'
    case 'info':
    default:
      return 'text-muted-foreground'
  }
}