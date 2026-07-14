import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { IconFile, IconUpload } from '@tabler/icons-react'

import { uploadBlob } from '@/lib/blob-upload-api'
import { notify } from '@/lib/notifications'
import type { Section } from '@/sections'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'

type BlobAddModalProps = {
  section: Section
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function BlobAddModal({
  section,
  open,
  onOpenChange,
}: BlobAddModalProps) {
  const queryClient = useQueryClient()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [isUploading, setIsUploading] = React.useState(false)

  React.useEffect(() => {
    if (!open) {
      setSelectedFile(null)
      setIsUploading(false)
    }
  }, [open])

  async function handleUpload() {
    if (!selectedFile) {
      return
    }

    setIsUploading(true)
    try {
      const response = await uploadBlob(selectedFile)
      const sizeKb = (response.blob.size_bytes / 1024).toFixed(1)
      notify.success(
        `Stored ${response.blob.original_filename} · ${sizeKb} KB`,
      )
      void queryClient.invalidateQueries({
        queryKey: ['section-list', section.id],
      })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      onOpenChange(false)
    } catch (uploadError) {
      notify.error(
        uploadError instanceof Error
          ? uploadError.message
          : 'Failed to upload blob.',
      )
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-[rgba(15,15,15,0.35)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
        className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-[480px] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)] [&_[data-slot=dialog-close]]:top-3.5 [&_[data-slot=dialog-close]]:right-3.5 [&_[data-slot=dialog-close]]:rounded-md [&_[data-slot=dialog-close]]:opacity-50 [&_[data-slot=dialog-close]]:hover:bg-muted/60 [&_[data-slot=dialog-close]]:hover:opacity-100"
        showCloseButton
      >
        <div className="border-b border-border/60 px-[1.5em] py-[1em] pr-[3em]">
          <DialogTitle className="text-[0.95em] font-semibold tracking-tight text-foreground">
            Add blob
          </DialogTitle>
          <DialogDescription className="text-[0.75em]">
            Choose a file to store on disk under data/blobs/.
          </DialogDescription>
        </div>

        <div className="space-y-4 px-6 py-5">
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null
              setSelectedFile(file)
              event.target.value = ''
            }}
          />

          {selectedFile ? (
            <div className="flex items-center gap-3 rounded-lg border border-border/80 bg-muted/20 px-4 py-3">
              <IconFile className="size-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {(selectedFile.size / 1024).toFixed(1)} KB
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shrink-0"
                onClick={() => inputRef.current?.click()}
              >
                Change
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-auto w-full flex-col gap-2 py-8"
              onClick={() => inputRef.current?.click()}
            >
              <IconUpload className="size-5 text-muted-foreground" />
              <span className="text-sm font-medium">Choose file</span>
            </Button>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border/60 bg-muted/20 px-6 py-3">
          <Button
            type="button"
            variant="ghost"
            className="h-8 px-3 text-[13px] font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!selectedFile || isUploading}
            className="h-8 rounded-md bg-foreground px-4 text-[13px] font-medium text-background shadow-none hover:bg-foreground/90"
            onClick={() => void handleUpload()}
          >
            {isUploading ? 'Uploading…' : 'Upload'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}