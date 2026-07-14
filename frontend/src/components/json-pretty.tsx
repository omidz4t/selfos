import * as React from 'react'

import { cn } from '@/lib/utils'

type JsonPrettyProps = {
  value: string
  className?: string
}

function colorizeToken(token: string, key: string): React.ReactNode {
  if (/^"/.test(token)) {
    if (token.endsWith(':')) {
      return (
        <span key={key} className="text-sky-600 dark:text-sky-400">
          {token}
        </span>
      )
    }
    return (
      <span key={key} className="text-emerald-600 dark:text-emerald-400">
        {token}
      </span>
    )
  }

  if (/^(true|false|null)$/.test(token)) {
    return (
      <span key={key} className="text-violet-600 dark:text-violet-400">
        {token}
      </span>
    )
  }

  if (/^-?\d/.test(token)) {
    return (
      <span key={key} className="text-amber-600 dark:text-amber-400">
        {token}
      </span>
    )
  }

  return <span key={key}>{token}</span>
}

function colorizeLine(line: string, lineKey: string): React.ReactNode {
  const parts = line.split(/("(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}\[\],:])/g)
  return parts.map((part, index) =>
    part ? colorizeToken(part, `${lineKey}:${index}`) : null,
  )
}

export function JsonPretty({ value, className }: JsonPrettyProps) {
  const lines = value.split('\n')

  return (
    <pre
      className={cn(
        'max-h-[min(60vh,520px)] overflow-auto rounded-lg border border-border/60 bg-muted/25 p-4 font-mono text-[13px] leading-relaxed text-foreground',
        className,
      )}
    >
      <code>
        {lines.map((line, index) => (
          <div key={index} className="flex">
            <span className="mr-4 inline-block w-6 shrink-0 select-none text-right text-[11px] text-muted-foreground/70">
              {index + 1}
            </span>
            <span className="min-w-0 whitespace-pre-wrap break-words">
              {colorizeLine(line, String(index))}
            </span>
          </div>
        ))}
      </code>
    </pre>
  )
}