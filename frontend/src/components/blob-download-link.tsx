import type { ReactNode } from 'react'
import { IconDownload } from '@tabler/icons-react'

import { blobDownloadUrl } from '@/lib/blob-upload-api'
import { cn } from '@/lib/utils'

type BlobDownloadLinkProps = {
  blobId: string
  children: ReactNode
  filename?: string | null
  className?: string
}

export function BlobDownloadLink({
  blobId,
  children,
  filename,
  className,
}: BlobDownloadLinkProps) {
  const downloadName =
    filename && filename.trim() ? filename.trim() : undefined

  return (
    <a
      href={blobDownloadUrl(blobId)}
      download={downloadName}
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-md border border-border/60 bg-muted/30 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/30 hover:bg-muted/50',
        className,
      )}
    >
      <IconDownload className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{children}</span>
    </a>
  )
}