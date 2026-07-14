import * as React from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  IconAlertTriangle,
  IconLoader2,
  IconTrash,
} from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ApiError } from '@/lib/api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { CloudflareBrandIcon } from '@/lib/cloudflare-brand'
import { LinodeBrandIcon } from '@/lib/linode-brand'
import { notify } from '@/lib/notifications'
import {
  deleteServerDnsRecords,
  fetchServerDeleteDnsPreview,
  formatDnsRecordLabel,
  type ServerDnsDeleteCandidate,
} from '@/lib/server-delete-dns-api'
import {
  deleteLinodeServer,
  deleteManualServer,
  type ServerDeleteResponse,
} from '@/lib/server-delete-api'
import { cn } from '@/lib/utils'

type ServerDeleteDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  serverId: string
  serverName: string
  hasLinodeInstance: boolean
  linodeInstanceId?: string | null
  onDeleted: (result: ServerDeleteResponse | { removed: true }) => void
}

const EMPTY_DNS_CANDIDATES: ServerDnsDeleteCandidate[] = []
const EMPTY_SELECTED_DNS_IDS: string[] = []

function defaultSelectedDnsIds(candidates: ServerDnsDeleteCandidate[]): string[] {
  return candidates.map((candidate) => candidate.dns_record_id)
}

function sameIdList(left: string[], right: string[]): boolean {
  return (
    left.length === right.length && left.every((id, index) => id === right[index])
  )
}

export function ServerDeleteDialog({
  open,
  onOpenChange,
  serverId,
  serverName,
  hasLinodeInstance,
  linodeInstanceId,
  onDeleted,
}: ServerDeleteDialogProps) {
  const [deleteDnsRecords, setDeleteDnsRecords] = React.useState(false)
  const [selectedDnsIds, setSelectedDnsIds] = React.useState(EMPTY_SELECTED_DNS_IDS)
  const wasOpenRef = React.useRef(open)

  const previewQuery = useQuery({
    queryKey: ['server-delete-dns-preview', serverId],
    queryFn: () => fetchServerDeleteDnsPreview(serverId),
    enabled: open,
    staleTime: 30_000,
  })

  const dnsCandidates = previewQuery.data ?? EMPTY_DNS_CANDIDATES
  const hasDnsRecords = dnsCandidates.length > 0
  const cloudflareCandidates = dnsCandidates.filter(
    (candidate) => candidate.can_delete_from_cloudflare,
  )

  const dnsPreviewData = previewQuery.data

  const toggleDnsRecord = React.useCallback((dnsRecordId: string, checked: boolean) => {
    setSelectedDnsIds((current) => {
      if (checked) {
        return current.includes(dnsRecordId)
          ? current
          : [...current, dnsRecordId]
      }
      return current.filter((id) => id !== dnsRecordId)
    })
  }, [])

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const dnsIdsToDelete =
        deleteDnsRecords && selectedDnsIds.length > 0 ? selectedDnsIds : []

      if (dnsIdsToDelete.length > 0) {
        const dnsResult = await deleteServerDnsRecords(serverId, dnsIdsToDelete)
        if (dnsResult.failures.length > 0) {
          const first = dnsResult.failures[0]
          throw new Error(
            first
              ? `DNS delete failed for ${first.dns_record_id}: ${first.message}`
              : 'Failed to delete one or more DNS records',
          )
        }
      }

      if (hasLinodeInstance && linodeInstanceId) {
        return deleteLinodeServer(serverId)
      }

      await deleteManualServer(serverId)
      return {
        server_id: serverId,
        action: 'removed' as const,
        status: 'deleted',
        still_deleting: false,
      }
    },
    onSuccess: (result) => {
      if (!result.still_deleting) {
        notify.success('Server deleted')
        onDeleted(result)
        onOpenChange(false)
        return
      }

      notify.success('Delete started — status set to Deleted')
      onDeleted(result)
      onOpenChange(false)
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 404 && hasLinodeInstance) {
        notify.error(
          'Linode delete API is unavailable. Restart the backend (make dev-stop-all && make dev), then try again.',
        )
        return
      }

      notify.error(formatApiErrorMessage(error) || 'Failed to delete server')
    },
  })

  React.useEffect(() => {
    if (open) {
      wasOpenRef.current = true
      return
    }

    if (!wasOpenRef.current) {
      return
    }

    wasOpenRef.current = false
    setDeleteDnsRecords((current) => (current ? false : current))
    setSelectedDnsIds((current) =>
      current.length === 0 ? current : EMPTY_SELECTED_DNS_IDS,
    )
    deleteMutation.reset()
  }, [open, deleteMutation.reset])

  React.useEffect(() => {
    if (!open || !dnsPreviewData?.length) {
      return
    }

    const nextIds = defaultSelectedDnsIds(dnsPreviewData)
    setSelectedDnsIds((current) =>
      sameIdList(current, nextIds) ? current : nextIds,
    )
  }, [open, dnsPreviewData])

  const deleteDisabled =
    deleteMutation.isPending ||
    (deleteDnsRecords &&
      (previewQuery.isLoading || selectedDnsIds.length === 0))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <IconAlertTriangle className="size-5 text-destructive" />
            Delete server
          </DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-3 pt-1 text-sm text-muted-foreground">
              <p>
                Delete <span className="font-medium text-foreground">{serverName}</span>?
                This cannot be undone.
              </p>
              {hasLinodeInstance && linodeInstanceId ? (
                <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-xs leading-relaxed">
                  <LinodeBrandIcon size="sm" className="mt-0.5 shrink-0" />
                  <p>
                    The Linode instance{' '}
                    <span className="font-medium text-foreground">
                      #{linodeInstanceId}
                    </span>{' '}
                    will be deleted in your Linode account. SelfOS status becomes{' '}
                    <span className="font-medium text-foreground">Deleted</span> while
                    Linode finishes removal, then this record is removed automatically.
                  </p>
                </div>
              ) : (
                <p className="text-xs">
                  This server record and its linked SelfOS data will be removed
                  immediately.
                </p>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>

        {hasDnsRecords ? (
          <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-3">
            <div className="flex items-start gap-3">
              <Checkbox
                id="delete-dns-records"
                checked={deleteDnsRecords}
                disabled={deleteMutation.isPending || previewQuery.isLoading}
                onCheckedChange={(checked) => setDeleteDnsRecords(checked === true)}
              />
              <div className="min-w-0 space-y-1">
                <Label
                  htmlFor="delete-dns-records"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground"
                >
                  <CloudflareBrandIcon size="sm" />
                  Also delete linked DNS records
                </Label>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Only the DNS records linked to this server — never the whole
                  domain.
                  {cloudflareCandidates.length > 0
                    ? ` ${cloudflareCandidates.length} record${cloudflareCandidates.length === 1 ? '' : 's'} can be removed from Cloudflare as well.`
                    : ' These records are linked in SelfOS only (not matched to Cloudflare).'}
                </p>
              </div>
            </div>

            {deleteDnsRecords ? (
              <ScrollArea className="max-h-44 rounded-md border border-border/60 bg-background/80">
                <div className="space-y-1 p-2">
                  {dnsCandidates.map((candidate) => {
                    const checked = selectedDnsIds.includes(candidate.dns_record_id)
                    const label = formatDnsRecordLabel(candidate)

                    return (
                      <label
                        key={candidate.dns_record_id}
                        className={cn(
                          'flex cursor-pointer items-start gap-2 rounded-md px-2 py-2 transition-colors hover:bg-muted/50',
                          checked && 'bg-muted/40',
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          disabled={deleteMutation.isPending}
                          onCheckedChange={(value) =>
                            toggleDnsRecord(candidate.dns_record_id, value === true)
                          }
                          className="mt-0.5"
                        />
                        <span className="min-w-0 space-y-0.5">
                          <span className="block text-sm font-medium text-foreground">
                            {label}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {candidate.value}
                          </span>
                          <span className="block text-[11px] text-muted-foreground">
                            {candidate.can_delete_from_cloudflare
                              ? 'Deletes this DNS record from Cloudflare and SelfOS'
                              : candidate.cloudflare_managed
                                ? 'SelfOS only — no matching Cloudflare record found'
                                : 'SelfOS only — domain is not Cloudflare-managed'}
                          </span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </ScrollArea>
            ) : null}

            {previewQuery.isLoading ? (
              <p className="text-xs text-muted-foreground">Loading linked DNS records…</p>
            ) : null}
            {previewQuery.isError ? (
              <p className="text-xs text-destructive">
                Could not load DNS records for this server. You can still delete the
                server without removing DNS.
              </p>
            ) : null}
          </div>
        ) : previewQuery.isLoading ? (
          <p className="text-xs text-muted-foreground">Checking linked DNS records…</p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={deleteMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="gap-1.5"
            disabled={deleteDisabled}
            onClick={() => deleteMutation.mutate()}
          >
            {deleteMutation.isPending ? (
              <IconLoader2 className="size-4 animate-spin" />
            ) : (
              <IconTrash className="size-4" />
            )}
            Delete server
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
