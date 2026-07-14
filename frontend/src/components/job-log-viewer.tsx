import * as React from 'react'

import {
  isActiveJobStatus,
  jobLogsDownloadUrl,
  type BackgroundJob,
} from '@/lib/background-jobs-api'
import {
  jobLogsWebSocketUrl,
  parseJobLogMessage,
  streamColor,
  type JobLogLine,
} from '@/lib/job-logs-ws'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'

type JobLogViewerProps = {
  job: BackgroundJob
  className?: string
  /** Use full available height instead of the compact jobs-sheet panel. */
  expanded?: boolean
}

function LogLine({ line }: { line: JobLogLine }) {
  return (
    <div className={cn('font-mono text-[11px] leading-relaxed', streamColor(line.stream))}>
      <span className="text-muted-foreground/70">{line.ts} </span>
      <span className="uppercase text-[9px] tracking-wide opacity-70">
        [{line.stream}]
      </span>{' '}
      <span className="whitespace-pre-wrap break-all">{line.text}</span>
    </div>
  )
}

export function JobLogViewer({
  job,
  className,
  expanded = false,
}: JobLogViewerProps) {
  const [lines, setLines] = React.useState<JobLogLine[]>([])
  const [connected, setConnected] = React.useState(false)
  const [finished, setFinished] = React.useState(!isActiveJobStatus(job.status))
  const bottomRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    setLines([])
    setFinished(!isActiveJobStatus(job.status))
    setConnected(false)

    const url = jobLogsWebSocketUrl(job.id)
    if (!url) {
      return
    }

    const socket = new WebSocket(url)

    socket.onopen = () => {
      setConnected(true)
    }

    socket.onmessage = (event) => {
      const message = parseJobLogMessage(String(event.data))
      if (!message) {
        return
      }

      switch (message.type) {
        case 'history':
          setLines(message.lines)
          break
        case 'line':
          setLines((current) => [...current, message.line])
          break
        case 'finished':
          setFinished(true)
          setConnected(false)
          break
        case 'error':
          setLines((current) => [
            ...current,
            {
              ts: new Date().toISOString(),
              stream: 'error',
              text: message.message,
            },
          ])
          setFinished(true)
          break
        default:
          break
      }
    }

    socket.onclose = () => {
      setConnected(false)
    }

    return () => {
      socket.close()
    }
  }, [job.id, job.status])

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [lines.length])

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
          {connected ? 'Streaming logs' : finished ? 'Log complete' : 'Connecting…'}
        </p>
        {job.has_log_archive ? (
          <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[10px]" asChild>
            <a href={jobLogsDownloadUrl(job.id)} download>
              Download .tar.gz
            </a>
          </Button>
        ) : null}
      </div>
      <ScrollArea
        className={cn(
          'rounded-md border bg-muted/20 p-2',
          expanded ? 'min-h-0 flex-1' : 'h-44',
        )}
      >
        <div className="space-y-0.5">
          {lines.length === 0 ? (
            <p className="text-xs text-muted-foreground">Waiting for log output…</p>
          ) : (
            lines.map((line, index) => (
              <LogLine key={`${line.ts}-${index}`} line={line} />
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>
    </div>
  )
}