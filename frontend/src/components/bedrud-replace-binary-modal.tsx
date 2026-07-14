import * as React from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  IconLoader2,
  IconPackage,
  IconUpload,
} from '@tabler/icons-react'

import { ServerAccessActionDialog } from '@/components/server-access-action-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  replaceBedrudBinary,
  type BedrudSshCredentials,
} from '@/lib/bedrud-admin-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'

function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size < 0) {
    return '0 B'
  }
  if (size < 1024) {
    return `${size} B`
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`
  }
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

type BedrudReplaceBinaryModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  jobId: string
  serverId: string
  serverRecord: Record<string, unknown>
  serverLabel: string
  appColor?: string
  serverUnavailable?: boolean
}

export function BedrudReplaceBinaryModal({
  open,
  onOpenChange,
  jobId,
  serverId,
  serverRecord,
  serverLabel,
  appColor,
  serverUnavailable = false,
}: BedrudReplaceBinaryModalProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [file, setFile] = React.useState<File | null>(null)
  const [credentials, setCredentials] =
    React.useState<BedrudSshCredentials | null>(null)
  const [accessDialogOpen, setAccessDialogOpen] = React.useState(false)
  const [lastResult, setLastResult] = React.useState<string | null>(null)
  const wasUploadingRef = React.useRef(false)

  React.useEffect(() => {
    if (!open) {
      setAccessDialogOpen(false)
      setFile(null)
      setLastResult(null)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }, [open])

  const uploadMutation = useMutation({
    mutationFn: ({
      file: uploadFile,
      creds,
    }: {
      file: File
      creds: BedrudSshCredentials
    }) => replaceBedrudBinary(jobId, uploadFile, creds),
    onSuccess: (data, variables) => {
      setCredentials(variables.creds)
      setLastResult(data.message)
      notify.success(data.message)
    },
    onError: (error) => {
      notify.error(
        formatApiErrorMessage(error) || 'Failed to replace Bedrud binary',
      )
    },
  })

  React.useEffect(() => {
    if (uploadMutation.isPending) {
      wasUploadingRef.current = true
      return
    }
    if (
      wasUploadingRef.current &&
      !uploadMutation.isError &&
      accessDialogOpen
    ) {
      setAccessDialogOpen(false)
      wasUploadingRef.current = false
    }
  }, [accessDialogOpen, uploadMutation.isError, uploadMutation.isPending])

  const busy = uploadMutation.isPending
  const uploadError = uploadMutation.isError
    ? formatApiErrorMessage(uploadMutation.error) || 'Upload failed'
    : null

  const startUpload = (creds: BedrudSshCredentials) => {
    if (!file) {
      notify.error('Choose a bedrud binary or release archive first')
      return
    }
    setCredentials(creds)
    uploadMutation.mutate({ file, creds })
  }

  const handleReplaceClick = () => {
    if (!file) {
      notify.error('Choose a bedrud binary or .tar.xz archive first')
      return
    }
    if (credentials) {
      uploadMutation.mutate({ file, creds: credentials })
      return
    }
    setAccessDialogOpen(true)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[min(90vh,36rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="space-y-1 border-b border-border/60 px-5 py-4 pr-12 text-left">
            <DialogTitle className="flex items-center gap-2">
              <IconPackage
                className="size-4 shrink-0"
                style={appColor ? { color: appColor } : undefined}
              />
              Replace Bedrud binary
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Upload a local binary (or GitHub{' '}
              <code className="rounded bg-muted px-1 font-mono text-[11px]">
                .tar.xz
              </code>{' '}
              release). SelfOS SCPs it to the server, installs to{' '}
              <code className="rounded bg-muted px-1 font-mono text-[11px]">
                /usr/local/bin/bedrud
              </code>
              , and restarts the service.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {uploadError ? (
              <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {uploadError}
              </div>
            ) : null}

            {lastResult ? (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">
                {lastResult}
              </div>
            ) : null}

            <div className="grid gap-1.5">
              <Label htmlFor="bedrud-binary-file">Binary or archive</Label>
              <Input
                ref={fileInputRef}
                id="bedrud-binary-file"
                type="file"
                disabled={busy || serverUnavailable}
                accept=".xz,.gz,.tar,application/octet-stream,*/*"
                onChange={(event) => {
                  const next = event.target.files?.[0] ?? null
                  setFile(next)
                  setLastResult(null)
                }}
              />
              {file ? (
                <p className="text-[11px] text-muted-foreground">
                  {file.name} · {formatBytes(file.size)}
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Accepts a raw <span className="font-mono">bedrud</span> binary
                  or <span className="font-mono">bedrud_linux_*.tar.xz</span>.
                </p>
              )}
            </div>

            <div className="rounded-lg border border-border/70 bg-muted/15 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
              <ol className="list-decimal space-y-1 pl-4">
                <li>Upload file over SSH (streamed like SCP)</li>
                <li>
                  Extract if archive, install to{' '}
                  <span className="font-mono text-foreground">
                    /usr/local/bin/bedrud
                  </span>
                </li>
                <li>
                  Restart <span className="font-mono">bedrud</span> systemd unit
                </li>
              </ol>
            </div>
          </div>

          <DialogFooter className="border-t border-border/60 px-5 py-3 sm:justify-between">
            <p className="max-w-[12rem] truncate text-[11px] text-muted-foreground">
              {serverLabel}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={busy}
              >
                Close
              </Button>
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                style={appColor ? { backgroundColor: appColor } : undefined}
                disabled={busy || serverUnavailable || !file}
                onClick={handleReplaceClick}
              >
                {busy ? (
                  <IconLoader2 className="size-4 animate-spin" />
                ) : (
                  <IconUpload className="size-4" />
                )}
                {busy
                  ? 'Uploading…'
                  : credentials
                    ? 'Upload & replace'
                    : 'Choose SSH & replace'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ServerAccessActionDialog
        open={accessDialogOpen}
        onOpenChange={setAccessDialogOpen}
        mode="bedrud-replace-binary"
        serverId={serverId}
        serverRecord={serverRecord}
        serverLabel={serverLabel}
        onSshConnect={() => {}}
        onIntrospectStart={(creds) => {
          startUpload(creds)
        }}
        running={uploadMutation.isPending}
        externalError={uploadError}
      />
    </>
  )
}
