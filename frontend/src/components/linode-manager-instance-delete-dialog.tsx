import * as React from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { IconAlertTriangle, IconLoader2 } from '@tabler/icons-react'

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
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { CloudflareBrandIcon } from '@/lib/cloudflare-brand'
import { LinodeBrandIcon } from '@/lib/linode-brand'
import {
  deleteLinodeManagerInstance,
  deleteLinodeManagerInstanceDnsRecords,
  fetchLinodeManagerInstanceDnsPreview,
  type LinodeInstanceDeleteResponse,
} from '@/lib/linode-manager-api'
import { notify } from '@/lib/notifications'
import {
  formatDnsRecordLabel,
  type ServerDnsDeleteCandidate,
} from '@/lib/server-delete-dns-api'
import { cn } from '@/lib/utils'

type LinodeManagerInstanceDeleteDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string
  instanceId: string
  instanceLabel: string
  instanceIpv4?: string | null
  linkedServerName?: string | null
  onDeleted: (result: LinodeInstanceDeleteResponse) => void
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

export function LinodeManagerInstanceDeleteDialog({
  open,
  onOpenChange,
  accountId,
  instanceId,
  instanceLabel,
  instanceIpv4,
  linkedServerName,
  onDeleted,
}: LinodeManagerInstanceDeleteDialogProps) {
  const [deleteDnsRecords, setDeleteDnsRecords] = React.useState(false)
  const [selectedDnsIds, setSelectedDnsIds] = React.useState(EMPTY_SELECTED_DNS_IDS)
  const wasOpenRef = React.useRef(open)

  const previewQuery = useQuery({
    queryKey: [
      'linode-manager-instance-dns-preview',
      accountId,
      instanceId,
      instanceIpv4?.trim() ?? '',
      'delete-dialog',
    ],
    queryFn: () =>
      fetchLinodeManagerInstanceDnsPreview(accountId, instanceId, instanceIpv4),
    enabled: open,
    staleTime: 30_000,
  })

  const dnsCandidates = previewQuery.data ?? EMPTY_DNS_CANDIDATES
  const hasDnsRecords = dnsCandidates.length > 0
  const cloudflareCandidates = dnsCandidates.filter(
    (candidate) => candidate.can_delete_from_cloudflare,
  )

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
        const dnsResult = await deleteLinodeManagerInstanceDnsRecords(
          accountId,
          instanceId,
          dnsIdsToDelete,
          instanceIpv4,
        )
        if (dnsResult.failures.length > 0) {
          const first = dnsResult.failures[0]
          throw new Error(
            first
              ? `DNS delete failed for ${first.dns_record_id}: ${first.message}`
              : 'Failed to delete one or more DNS records',
          )
        }
      }

      return deleteLinodeManagerInstance(accountId, instanceId)
    },
    onSuccess: (result) => {
      onOpenChange(false)
      if (result.still_deleting) {
        notify.success(
          linkedServerName
            ? `${instanceLabel} is deleting — linked SelfOS server marked deleted`
            : `${instanceLabel} is deleting on Linode`,
        )
      } else {
        notify.success(
          linkedServerName
            ? `${instanceLabel} deleted — linked SelfOS server removed`
            : `${instanceLabel} deleted from Linode`,
        )
      }
      onDeleted(result)
    },
    onError: (error) => {
      notify.error(
        formatApiErrorMessage(error) || 'Failed to delete Linode instance',
      )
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
    if (!open || !previewQuery.data?.length) {
      return
    }

    const nextIds = defaultSelectedDnsIds(previewQuery.data)
    setSelectedDnsIds((current) =>
      sameIdList(current, nextIds) ? current : nextIds,
    )
  }, [open, previewQuery.data])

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
            Delete Linode instance
          </DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-3 pt-1 text-sm text-muted-foreground">
              <p>
                Delete{' '}
                <span className="font-medium text-foreground">{instanceLabel}</span>
                ? This cannot be undone.
              </p>
              <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-xs leading-relaxed">
                <LinodeBrandIcon size="sm" className="mt-0.5 shrink-0" />
                <p>
                  Linode instance{' '}
                  <span className="font-medium text-foreground">#{instanceId}</span>{' '}
                  will be permanently removed from your Linode account.
                  {linkedServerName ? (
                    <>
                      {' '}
                      The linked SelfOS server{' '}
                      <span className="font-medium text-foreground">
                        {linkedServerName}
                      </span>{' '}
                      is removed once Linode finishes deletion.
                    </>
                  ) : null}
                </p>
              </div>
            </div>
          </DialogDescription>
        </DialogHeader>

        {hasDnsRecords ? (
          <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-3">
            <div className="flex items-start gap-3">
              <Checkbox
                id="delete-linode-instance-dns-records"
                checked={deleteDnsRecords}
                disabled={deleteMutation.isPending || previewQuery.isLoading}
                onCheckedChange={(checked) => setDeleteDnsRecords(checked === true)}
              />
              <div className="min-w-0 space-y-1">
                <Label
                  htmlFor="delete-linode-instance-dns-records"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground"
                >
                  <CloudflareBrandIcon size="sm" />
                  Also delete linked DNS records
                </Label>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Only the DNS records linked to this instance — never the whole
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
            ) : (
              <div className="rounded-md border border-border/60 bg-background/80 px-3 py-2">
                <ul className="space-y-1 text-xs text-muted-foreground">
                  {dnsCandidates.map((candidate) => (
                    <li key={candidate.dns_record_id}>
                      <span className="font-medium text-foreground">
                        {formatDnsRecordLabel(candidate)}
                      </span>
                      <span className="text-muted-foreground">
                        {' '}
                        · {candidate.value}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {previewQuery.isLoading ? (
              <p className="text-xs text-muted-foreground">
                Loading linked DNS records…
              </p>
            ) : null}
            {previewQuery.isError ? (
              <p className="text-xs text-destructive">
                Could not load DNS records for this instance. You can still delete
                the instance without removing DNS.
              </p>
            ) : null}
          </div>
        ) : previewQuery.isLoading ? (
          <p className="text-xs text-muted-foreground">Checking linked DNS records…</p>
        ) : null}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            disabled={deleteMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={deleteDisabled}
            onClick={() => deleteMutation.mutate()}
          >
            {deleteMutation.isPending ? (
              <>
                <IconLoader2 className="size-4 animate-spin" />
                Deleting…
              </>
            ) : (
              'Delete instance'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
