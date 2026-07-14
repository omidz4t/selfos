import * as React from 'react'
import { IconBook2 } from '@tabler/icons-react'

import { MarkdownViewer } from '@/components/markdown-viewer'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  providerTokenDoc,
  type ProviderTokenDocId,
} from '@/lib/provider-token-docs'

type ProviderTokenDocsLinkProps = {
  docId: ProviderTokenDocId
  label?: string
  className?: string
}

export function ProviderTokenDocsLink({
  docId,
  label = 'How to create a token',
  className,
}: ProviderTokenDocsLinkProps) {
  const [open, setOpen] = React.useState(false)
  const doc = providerTokenDoc(docId)

  return (
    <>
      <button
        type="button"
        className={className ?? 'inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline'}
        onClick={() => setOpen(true)}
      >
        <IconBook2 className="size-3.5 shrink-0" aria-hidden />
        {label}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="grid max-h-[min(92vh,900px)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-[min(92vw,52em)]">
          <DialogHeader className="shrink-0 border-b border-border/60 px-6 py-4">
            <DialogTitle className="text-lg">{doc.title}</DialogTitle>
            <DialogDescription className="text-sm">
              Step-by-step guide for connecting this provider.
            </DialogDescription>
          </DialogHeader>
          <div
            className="min-h-0 overflow-y-auto overscroll-y-contain px-6 py-5 pr-4"
            onWheel={(event) => event.stopPropagation()}
          >
            <MarkdownViewer
              markdown={doc.markdown}
              className="prose-base prose-table:text-sm"
            />
          </div>
          <div className="flex shrink-0 justify-end border-t border-border/60 px-6 py-3.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}