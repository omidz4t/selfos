import * as React from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  IconLoader2,
  IconRocket,
  IconDownload,
} from '@tabler/icons-react'

import {
  BedrudVersionSelect,
  formatBedrudReleaseLabel,
} from '@/components/bedrud-version-select'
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
import {
  updateBedrudFromRelease,
  type BedrudSshCredentials,
} from '@/lib/bedrud-admin-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'
import { useBedrudReleases } from '@/components/bedrud-version-select'

type BedrudUpdateReleaseModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  jobId: string
  serverId: string
  serverRecord: Record<string, unknown>
  serverLabel: string
  appColor?: string
  serverUnavailable?: boolean
  /** Deployed release tag from the original job, if known. */
  currentReleaseTag?: string | null
}

export function BedrudUpdateReleaseModal({
  open,
  onOpenChange,
  jobId,
  serverId,
  serverRecord,
  serverLabel,
  appColor,
  serverUnavailable = false,
  currentReleaseTag = null,
}: BedrudUpdateReleaseModalProps) {
  const [version, setVersion] = React.useState('')
  const [credentials, setCredentials] =
    React.useState<BedrudSshCredentials | null>(null)
  const [accessDialogOpen, setAccessDialogOpen] = React.useState(false)
  const [lastResult, setLastResult] = React.useState<string | null>(null)
  const wasUpdatingRef = React.useRef(false)

  const releasesQuery = useBedrudReleases(open)

  React.useEffect(() => {
    if (!open) {
      setAccessDialogOpen(false)
      setLastResult(null)
      return
    }
    // Prefill with current deploy tag when reopening; otherwise leave empty so
    // BedrudVersionSelect auto-picks the newest release.
    if (currentReleaseTag?.trim()) {
      setVersion(currentReleaseTag.trim())
    } else {
      setVersion('')
    }
  }, [currentReleaseTag, open])

  const updateMutation = useMutation({
    mutationFn: ({
      tag,
      creds,
    }: {
      tag: string
      creds: BedrudSshCredentials
    }) => updateBedrudFromRelease(jobId, tag, creds),
    onSuccess: (data, variables) => {
      setCredentials(variables.creds)
      setLastResult(data.message)
      notify.success(data.message)
    },
    onError: (error) => {
      notify.error(
        formatApiErrorMessage(error) || 'Failed to update Bedrud from release',
      )
    },
  })

  React.useEffect(() => {
    if (updateMutation.isPending) {
      wasUpdatingRef.current = true
      return
    }
    if (
      wasUpdatingRef.current &&
      !updateMutation.isError &&
      accessDialogOpen
    ) {
      setAccessDialogOpen(false)
      wasUpdatingRef.current = false
    }
  }, [accessDialogOpen, updateMutation.isError, updateMutation.isPending])

  const busy = updateMutation.isPending
  const updateError = updateMutation.isError
    ? formatApiErrorMessage(updateMutation.error) || 'Update failed'
    : null

  const selectedRelease = (releasesQuery.data?.releases ?? []).find(
    (release) => release.tag === version,
  )

  const startUpdate = (creds: BedrudSshCredentials) => {
    if (!version.trim()) {
      notify.error('Choose a Bedrud release version first')
      return
    }
    setCredentials(creds)
    updateMutation.mutate({ tag: version.trim(), creds })
  }

  const handleUpdateClick = () => {
    if (!version.trim()) {
      notify.error('Choose a Bedrud release version first')
      return
    }
    if (credentials) {
      updateMutation.mutate({ tag: version.trim(), creds: credentials })
      return
    }
    setAccessDialogOpen(true)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[min(90vh,40rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="space-y-1 border-b border-border/60 px-5 py-4 pr-12 text-left">
            <DialogTitle className="flex items-center gap-2">
              <IconRocket
                className="size-4 shrink-0"
                style={appColor ? { color: appColor } : undefined}
              />
              Update Bedrud version
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Pick a GitHub release from{' '}
              <span className="font-mono text-[11px]">themadorg/bedrud</span>.
              SelfOS downloads the server tarball, installs it to{' '}
              <code className="rounded bg-muted px-1 font-mono text-[11px]">
                /usr/local/bin/bedrud
              </code>
              , and restarts the service.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {updateError ? (
              <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {updateError}
              </div>
            ) : null}

            {lastResult ? (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">
                {lastResult}
              </div>
            ) : null}

            {currentReleaseTag ? (
              <p className="text-xs text-muted-foreground">
                Deployed with release{' '}
                <span className="font-mono text-foreground">
                  {currentReleaseTag}
                </span>
                . Choose the same or a newer tag to reinstall.
              </p>
            ) : null}

            <div className="grid gap-1.5">
              <BedrudVersionSelect
                id="bedrud-update-release-version"
                value={version}
                onValueChange={(tag) => {
                  setVersion(tag)
                  setLastResult(null)
                }}
                autoSelectLatest={!currentReleaseTag}
                disabled={busy || serverUnavailable}
                contentClassName="z-[80]"
              />
              {selectedRelease ? (
                <p className="text-[11px] text-muted-foreground">
                  {formatBedrudReleaseLabel(selectedRelease)}
                  {selectedRelease.has_amd64 || selectedRelease.has_arm64
                    ? ` · ${[
                        selectedRelease.has_amd64 ? 'amd64' : null,
                        selectedRelease.has_arm64 ? 'arm64' : null,
                      ]
                        .filter(Boolean)
                        .join(' + ')}`
                    : null}
                </p>
              ) : null}
            </div>

            <div className="rounded-lg border border-border/70 bg-muted/15 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
              <ol className="list-decimal space-y-1 pl-4">
                <li>Detect server architecture over SSH</li>
                <li>
                  Download{' '}
                  <span className="font-mono text-foreground">
                    bedrud_linux_*.tar.xz
                  </span>{' '}
                  from GitHub
                </li>
                <li>
                  Replace{' '}
                  <span className="font-mono text-foreground">
                    /usr/local/bin/bedrud
                  </span>{' '}
                  and restart systemd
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
                disabled={busy || serverUnavailable || !version.trim()}
                onClick={handleUpdateClick}
              >
                {busy ? (
                  <IconLoader2 className="size-4 animate-spin" />
                ) : (
                  <IconDownload className="size-4" />
                )}
                {busy
                  ? 'Updating…'
                  : credentials
                    ? 'Download & update'
                    : 'Choose SSH & update'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ServerAccessActionDialog
        open={accessDialogOpen}
        onOpenChange={setAccessDialogOpen}
        mode="bedrud-update-release"
        serverId={serverId}
        serverRecord={serverRecord}
        serverLabel={serverLabel}
        onSshConnect={() => {}}
        onIntrospectStart={(creds) => {
          startUpdate(creds)
        }}
        running={updateMutation.isPending}
        externalError={updateError}
      />
    </>
  )
}
