import * as React from 'react'
import { IconBraces, IconCopy } from '@tabler/icons-react'
import { JsonPretty } from '@/components/json-pretty'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatMetadata } from '@/lib/format-metadata'
import { copyText } from '@/lib/clipboard'

type MetadataViewerProps = {
  value: unknown
  title?: string
  variant?: 'section' | 'inline'
}

export function MetadataViewer({
  value,
  title = 'Metadata',
  variant = 'section',
}: MetadataViewerProps) {
  const [open, setOpen] = React.useState(false)
  const text = String(value ?? '').trim()

  if (!text) {
    return null
  }

  const { formatted, isJson, keyCount } = formatMetadata(text)

  const trigger = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-7 gap-1.5 px-2.5 text-xs"
      onClick={() => setOpen(true)}
    >
      <IconBraces className="size-3.5" />
      {variant === 'inline' ? 'View metadata' : 'Open JSON'}
      {isJson && keyCount > 0 ? (
        <span className="text-muted-foreground">
          · {keyCount} {keyCount === 1 ? 'key' : 'keys'}
        </span>
      ) : null}
    </Button>
  )

  return (
    <>
      {variant === 'section' ? (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {title}
            </h2>
            {trigger}
          </div>
          <p className="line-clamp-2 font-mono text-xs text-muted-foreground">
            {formatted.split('\n').slice(0, 2).join(' ')}
            {formatted.includes('\n') ? '…' : ''}
          </p>
        </section>
      ) : (
        trigger
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          overlayClassName="bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px]"
          className="flex max-h-[min(90vh,720px)] flex-col gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.25)] sm:max-w-2xl dark:border-white/[0.08]"
          showCloseButton
        >
          <div className="flex items-center justify-between gap-3 border-b border-border/60 px-5 py-4 pr-12">
            <div>
              <DialogTitle className="text-[15px] font-semibold tracking-tight">
                {title}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {isJson ? 'Formatted JSON' : 'Raw text'}
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 shrink-0"
              onClick={() => copyText(title, formatted)}
            >
              <IconCopy className="size-3.5" />
              Copy
            </Button>
          </div>

          <div className="overflow-y-auto px-5 py-4">
            {isJson ? (
              <JsonPretty value={formatted} />
            ) : (
              <pre className="max-h-[min(60vh,520px)] overflow-auto rounded-lg border border-border/60 bg-muted/25 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                {formatted}
              </pre>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}