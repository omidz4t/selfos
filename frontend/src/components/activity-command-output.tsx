import { IconCopy, IconTerminal2 } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { copyText } from '@/lib/clipboard'

type ActivityCommandOutputProps = {
  command?: string
  output?: string
}

function CommandBlock({
  label,
  value,
  copyLabel,
}: {
  label: string
  value: string
  copyLabel: string
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 px-2.5 text-xs"
          onClick={() => copyText(copyLabel, value)}
        >
          <IconCopy className="size-3.5" />
          Copy
        </Button>
      </div>
      <pre className="max-h-[min(50vh,420px)] overflow-auto rounded-lg border border-border/60 bg-muted/25 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-foreground">
        {value}
      </pre>
    </section>
  )
}

export function ActivityCommandOutput({
  command,
  output,
}: ActivityCommandOutputProps) {
  if (!command && !output) {
    return null
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <IconTerminal2 className="size-4 shrink-0" stroke={1.75} />
        <h2 className="font-medium text-foreground">Remote execution</h2>
      </div>

      {command ? (
        <CommandBlock
          label="Command"
          value={command}
          copyLabel="Command"
        />
      ) : null}

      {output ? (
        <CommandBlock
          label="Output"
          value={output}
          copyLabel="Output"
        />
      ) : null}
    </section>
  )
}