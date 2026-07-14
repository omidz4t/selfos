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
import {
  deleteDeployment,
  fetchDeploymentDeleteDnsPreview,
} from '@/lib/deployment-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { CloudflareBrandIcon } from '@/lib/cloudflare-brand'
import { LinodeBrandIcon } from '@/lib/linode-brand'
import { notify } from '@/lib/notifications'
import {
  formatDnsRecordLabel,
  type ServerDnsDeleteCandidate,
} from '@/lib/server-delete-dns-api'
import { cn } from '@/lib/utils'

type DeploymentDeleteDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  jobId: string
  serviceLabel: string
  serverId: string
  serverName: string
  hasLinodeInstance: boolean
  linodeInstanceId?: string | null
  usesDomain?: boolean
  appDomain?: string | null
  onDeleted: () => void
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

export function DeploymentDeleteDialog({
  open,
  onOpenChange,
  jobId,
  serviceLabel,
  serverId,
  serverName,
  hasLinodeInstance,
  linodeInstanceId,
  usesDomain = false,
  appDomain,
  onDeleted,
}: DeploymentDeleteDialogProps) {
  const [deleteDnsRecords, setDeleteDnsRecords] = React.useState(false)
  const [selectedDnsIds, setSelectedDnsIds] = React.useState(EMPTY_SELECTED_DNS_IDS)
  const wasOpenRef = React.useRef(open)

  const previewQuery = useQuery({
    queryKey: ['deployment-delete-dns-preview', jobId],
    queryFn: () => fetchDeploymentDeleteDnsPreview(jobId),
    enabled: open,
    staleTime: 30_000,
  })

  const dnsCandidates = previewQuery.data ?? EMPTY_DNS_CANDIDATES
  const hasDnsRecords = dnsCandidates.length > 0
  const showDnsSection = usesDomain || hasDnsRecords || previewQuery.isLoading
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
    mutationFn: () =>
      deleteDeployment(jobId, deleteDnsRecords ? selectedDnsIds : []),
    onSuccess: (result) => {
      const dnsDeleted = result.dns.deleted_count > 0
      if (result.server.still_deleting) {
        notify.success(
          dnsDeleted
            ? `Deployment removed — ${result.dns.deleted_count} DNS record${result.dns.deleted_count === 1 ? '' : 's'} deleted; Linode instance is still deleting`
            : 'Deployment removed — Linode instance is still deleting',
        )
      } else {
        notify.success(
          dnsDeleted
            ? `Deployment removed — ${result.dns.deleted_count} DNS record${result.dns.deleted_count === 1 ? '' : 's'} deleted`
            : 'Deployment removed',
        )
      }
      onDeleted()
      onOpenChange(false)
    },
    onError: (error) => {
      notify.error(formatApiErrorMessage(error) || 'Failed to delete deployment')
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
    setDeleteDnsRecords(true)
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
            Delete deployment
          </DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-3 pt-1 text-sm text-muted-foreground">
              <p>
                Remove{' '}
                <span className="font-medium text-foreground">{serviceLabel}</span>?
                The deployment will disappear from Jobs and services. This cannot be
                undone.
              </p>
              <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-xs leading-relaxed">
                <LinodeBrandIcon size="sm" className="mt-0.5 shrink-0" />
                <p>
                  Server{' '}
                  <span className="font-medium text-foreground">{serverName}</span>{' '}
                  will be deleted
                  {hasLinodeInstance && linodeInstanceId ? (
                    <>
                      {' '}
                      including Linode instance{' '}
                      <span className="font-medium text-foreground">
                        #{linodeInstanceId}
                      </span>
                    </>
                  ) : null}
                  .
                </p>
              </div>
            </div>
          </DialogDescription>
        </DialogHeader>

        {showDnsSection ? (
          <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-3">
            <div className="flex items-start gap-3">
              <Checkbox
                id="delete-deployment-dns-records"
                checked={deleteDnsRecords}
                disabled={
                  deleteMutation.isPending ||
                  previewQuery.isLoading ||
                  !hasDnsRecords
                }
                onCheckedChange={(checked) => setDeleteDnsRecords(checked === true)}
              />
              <div className="min-w-0 space-y-1">
                <Label
                  htmlFor="delete-deployment-dns-records"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground"
                >
                  <CloudflareBrandIcon size="sm" />
                  Also delete linked DNS records
                </Label>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {previewQuery.isLoading ? (
                    'Loading DNS records for this deployment…'
                  ) : hasDnsRecords ? (
                    cloudflareCandidates.length > 0 ? (
                      `Only DNS records for this deployment — never the whole domain. ${cloudflareCandidates.length} record${cloudflareCandidates.length === 1 ? '' : 's'} can be removed from Cloudflare as well.`
                    ) : (
                      'Only DNS records for this deployment — never the whole domain. These are linked in SelfOS only (not matched to Cloudflare).'
                    )
                  ) : usesDomain ? (
                    <>
                      No DNS records were found for this deployment
                      {appDomain ? (
                        <>
                          {' '}
                          (<span className="font-mono">{appDomain}</span>)
                        </>
                      ) : null}
                      . You can still delete the deployment.
                    </>
                  ) : (
                    'No linked DNS records found for this deployment.'
                  )}
                </p>
              </div>
            </div>

            {deleteDnsRecords && hasDnsRecords ? (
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
                        </span>
                      </label>
                    )
                  })}
                </div>
              </ScrollArea>
            ) : null}

            {previewQuery.isError ? (
              <p className="text-xs text-destructive">
                Could not load DNS records. You can still delete the deployment without
                removing DNS.
              </p>
            ) : null}
          </div>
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
            Delete deployment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}