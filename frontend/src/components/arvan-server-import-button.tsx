import * as React from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { IconCheck, IconLoader2, IconPlus } from '@tabler/icons-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ArvanBrandIcon } from '@/lib/arvan-brand'
import {
  fetchArvanWizardJob,
  importArvanServers,
  previewArvanServers,
  type ArvanWizardJob,
  type ServerPreview,
} from '@/lib/arvan-wizard-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'

type ArvanServerImportButtonProps = {
  accountId: string
  accountLabel?: string
  onImported?: () => void
  variant?: 'inline' | 'outline'
}

function isTerminalJobStatus(status: ArvanWizardJob['status']): boolean {
  return status === 'completed' || status === 'failed'
}

function ServerPreviewRow({ server }: { server: ServerPreview }) {
  return (
    <div className="rounded-lg border bg-card/50 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="truncate font-medium">{server.label}</span>
        <Badge variant="outline" className="text-[10px]">
          {server.status}
        </Badge>
        {server.will_create_server ? (
          <Badge className="bg-emerald-600/90 text-[10px] hover:bg-emerald-600/90">
            + server
          </Badge>
        ) : (
          <Badge variant="secondary" className="text-[10px]">
            exists
          </Badge>
        )}
      </div>
      <div className="mt-1 font-mono text-[10px] text-muted-foreground">
        {server.region} · {server.arvan_server_id}
        {server.ipv4 ? ` · ${server.ipv4}` : ''}
      </div>
    </div>
  )
}

export function ArvanServerImportButton({
  accountId,
  accountLabel,
  onImported,
  variant = 'inline',
}: ArvanServerImportButtonProps) {
  const [open, setOpen] = React.useState(false)
  const [previewId, setPreviewId] = React.useState<string | null>(null)
  const [jobId, setJobId] = React.useState<string | null>(null)
  const [servers, setServers] = React.useState<ServerPreview[]>([])

  const previewMutation = useMutation({
    mutationFn: () => previewArvanServers({ arvan_account_id: accountId }),
    onSuccess: (preview) => {
      setPreviewId(preview.preview_id)
      setServers(preview.servers)
    },
    onError: (error: Error) => {
      notify.error(formatApiErrorMessage(error))
    },
  })

  const importMutation = useMutation({
    mutationFn: (id: string) => importArvanServers(id),
    onSuccess: (response) => {
      setJobId(response.job_id)
    },
    onError: (error: Error) => {
      notify.error(formatApiErrorMessage(error))
    },
  })

  const jobQuery = useQuery({
    queryKey: ['arvan-wizard-job', jobId],
    queryFn: () => fetchArvanWizardJob(jobId!),
    enabled: jobId !== null,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (!status || isTerminalJobStatus(status)) {
        return false
      }
      return 1_000
    },
  })

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      setPreviewId(null)
      setJobId(null)
      setServers([])
      previewMutation.mutate()
    }
  }

  React.useEffect(() => {
    const job = jobQuery.data
    if (!job || !isTerminalJobStatus(job.status)) {
      return
    }

    if (job.status === 'completed') {
      notify.success(job.message ?? 'Servers imported from Arvan')
      onImported?.()
      setOpen(false)
    } else {
      notify.error(job.message ?? 'Arvan server import failed')
    }

    setJobId(null)
    setPreviewId(null)
  }, [jobQuery.data, onImported])

  const importing = importMutation.isPending || jobId !== null
  const loading = previewMutation.isPending || importing

  return (
    <>
      <Button
        type="button"
        variant={variant === 'inline' ? 'ghost' : 'outline'}
        size={variant === 'inline' ? 'icon' : 'sm'}
        className={
          variant === 'inline'
            ? 'size-6 shrink-0 text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            : 'gap-1.5'
        }
        onClick={() => setOpen(true)}
        aria-label="Import servers from Arvan"
        title="Import servers from Arvan"
      >
        <IconPlus className={variant === 'inline' ? 'size-3.5' : 'size-4'} />
        {variant === 'outline' ? 'Import existing' : null}
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArvanBrandIcon size="md" />
              Import Arvan servers
            </DialogTitle>
            <DialogDescription>
              {accountLabel
                ? `Import existing cloud servers for ${accountLabel} into SelfOS.`
                : 'Import existing cloud servers into SelfOS.'}
            </DialogDescription>
          </DialogHeader>

          {previewMutation.isPending ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <IconLoader2 className="size-4 animate-spin" />
              Loading servers from Arvan…
            </div>
          ) : servers.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No Arvan servers found in this account.
            </p>
          ) : (
            <ScrollArea className="max-h-72 pr-3">
              <div className="space-y-2">
                {servers.map((server) => (
                  <ServerPreviewRow
                    key={server.arvan_server_id}
                    server={server}
                  />
                ))}
              </div>
            </ScrollArea>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!previewId || loading || servers.length === 0}
              onClick={() => previewId && importMutation.mutate(previewId)}
            >
              {importing ? (
                <>
                  <IconLoader2 className="size-4 animate-spin" />
                  Importing…
                </>
              ) : (
                <>
                  <IconCheck className="size-4" />
                  Import servers
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}