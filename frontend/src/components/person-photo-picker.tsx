import * as React from 'react'
import { IconPhoto, IconTrash, IconUpload } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { blobDownloadUrl, uploadBlob } from '@/lib/blob-upload-api'
import { notify } from '@/lib/notifications'
import { cn } from '@/lib/utils'

const MAX_BYTES = 5 * 1024 * 1024
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif'

type PersonPhotoPickerProps = {
  value: string
  onChange: (blobId: string) => void
  className?: string
}

export function PersonPhotoPicker({
  value,
  onChange,
  className,
}: PersonPhotoPickerProps) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = React.useState(false)
  const blobId = value.trim()
  const previewUrl = blobId ? blobDownloadUrl(blobId) : null

  const onFile = async (file: File | null | undefined) => {
    if (!file) {
      return
    }
    if (!file.type.startsWith('image/')) {
      notify.error('Please choose an image file (JPEG, PNG, WebP, or GIF).')
      return
    }
    if (file.size > MAX_BYTES) {
      notify.error('Photo must be 5 MB or smaller.')
      return
    }

    setUploading(true)
    try {
      const response = await uploadBlob(file)
      onChange(response.blob.id)
      notify.success(
        response.created ? 'Photo uploaded' : 'Photo linked (already stored)',
      )
    } catch (error) {
      notify.error(
        error instanceof Error ? error.message : 'Failed to upload photo',
      )
    } finally {
      setUploading(false)
      if (inputRef.current) {
        inputRef.current.value = ''
      }
    }
  }

  return (
    <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-center', className)}>
      <div
        className={cn(
          'flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/60 bg-muted/40',
        )}
      >
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Profile preview"
            className="size-full object-cover"
          />
        ) : (
          <IconPhoto className="size-8 text-muted-foreground/60" stroke={1.5} />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-xs text-muted-foreground">
          Profile photo shown on cards and the person page. Photo takes priority
          over emoji and icon.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            disabled={uploading}
            onChange={(event) => {
              void onFile(event.target.files?.[0])
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            <IconUpload className="size-3.5" />
            {uploading ? 'Uploading…' : blobId ? 'Replace photo' : 'Upload photo'}
          </Button>
          {blobId ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 gap-1.5 text-muted-foreground"
              disabled={uploading}
              onClick={() => onChange('')}
            >
              <IconTrash className="size-3.5" />
              Remove
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
