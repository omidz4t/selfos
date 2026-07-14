import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconCheck, IconLoader2 } from '@tabler/icons-react'

import { ProviderTokenDocsLink } from '@/components/provider-token-docs-link'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ArvanBrandIcon, arvanBrandColor } from '@/lib/arvan-brand'
import {
  fetchArvanWizardJob,
  importArvanAccount,
  previewArvanAccount,
  type ArvanWizardJob,
  type ArvanWizardPreview,
  type ServerPreview,
} from '@/lib/arvan-wizard-api'
import { notify } from '@/lib/notifications'

type WizardStep = 'credentials' | 'fetching' | 'preview' | 'importing' | 'done'

type ArvanAccountWizardProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported?: () => void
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
        {server.ipv4 ?? 'no ipv4'} · {server.region ?? 'unknown region'} ·{' '}
        {server.server_type ?? server.arvan_server_id}
      </div>
    </div>
  )
}

export function ArvanAccountWizard({
  open,
  onOpenChange,
  onImported,
}: ArvanAccountWizardProps) {
  const queryClient = useQueryClient()
  const [step, setStep] = React.useState<WizardStep>('credentials')
  const [accountName, setAccountName] = React.useState('')
  const [accountEmail, setAccountEmail] = React.useState('')
  const [apiKey, setApiKey] = React.useState('')
  const [preview, setPreview] = React.useState<ArvanWizardPreview | null>(null)
  const [jobId, setJobId] = React.useState<string | null>(null)
  const [importing, setImporting] = React.useState(false)

  const reset = React.useCallback(() => {
    setStep('credentials')
    setAccountName('')
    setAccountEmail('')
    setApiKey('')
    setPreview(null)
    setJobId(null)
  }, [])

  React.useEffect(() => {
    if (!open) {
      reset()
    }
  }, [open, reset])

  const credentialsReady =
    accountName.trim().length > 0 &&
    accountEmail.trim().length > 0 &&
    apiKey.trim().length > 0

  const previewMutation = useMutation({
    mutationFn: () =>
      previewArvanAccount({
        account_name: accountName.trim(),
        account_email: accountEmail.trim(),
        api_key: apiKey.trim(),
      }),
    onSuccess: (data) => {
      setPreview(data)
      setStep('preview')
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to fetch from Arvan Cloud',
      )
      setStep('credentials')
    },
  })

  const jobQuery = useQuery({
    queryKey: ['arvan-wizard-job', jobId],
    queryFn: () => fetchArvanWizardJob(jobId!),
    enabled: jobId !== null && step === 'importing',
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (!status || isTerminalJobStatus(status)) {
        return false
      }
      return 1_000
    },
  })

  React.useEffect(() => {
    const job = jobQuery.data
    if (!job || !isTerminalJobStatus(job.status)) {
      return
    }

    if (job.status === 'completed') {
      setStep('done')
      void queryClient.invalidateQueries({ queryKey: ['section-list'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      onImported?.()
    } else if (job.status === 'failed' && job.message) {
      notify.error(job.message)
      setStep('preview')
      setJobId(null)
    }
  }, [jobQuery.data, onImported, queryClient])

  const locked = step === 'fetching' || step === 'importing'

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && locked) {
      return
    }
    onOpenChange(nextOpen)
  }

  const handleContinue = () => {
    if (!credentialsReady) {
      return
    }
    setStep('fetching')
    previewMutation.mutate()
  }

  const handleImport = async () => {
    if (!preview) {
      return
    }
    setImporting(true)
    try {
      const response = await importArvanAccount(preview.preview_id)
      setJobId(response.job_id)
      setStep('importing')
    } catch (error) {
      notify.error(
        error instanceof Error ? error.message : 'Failed to start import',
      )
    } finally {
      setImporting(false)
    }
  }

  const previewTitle =
    preview?.arvan_email ??
    preview?.account_name ??
    accountEmail ??
    accountName

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex max-h-[min(90vh,760px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
        showCloseButton={!locked}
        onInteractOutside={(event) => {
          if (locked) {
            event.preventDefault()
          }
        }}
        onEscapeKeyDown={(event) => {
          if (locked) {
            event.preventDefault()
          }
        }}
      >
        <DialogHeader className="space-y-3 border-b px-6 py-4">
          <div className="flex items-center gap-2">
            <div
              className="flex size-8 items-center justify-center rounded-md"
              style={{
                backgroundColor: `${arvanBrandColor}22`,
                color: arvanBrandColor,
              }}
            >
              <ArvanBrandIcon size="md" />
            </div>
            <div>
              <DialogTitle className="text-base">Add Arvan Cloud account</DialogTitle>
              <DialogDescription className="text-xs">
                Connect your API key, preview servers, then import the account.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-hidden px-6 py-4">
          {step === 'credentials' && (
            <div className="space-y-4">
              <div className="grid gap-1.5">
                <Label htmlFor="arvan-account-name">Account name</Label>
                <Input
                  id="arvan-account-name"
                  value={accountName}
                  onChange={(event) => setAccountName(event.target.value)}
                  placeholder="e.g. Production Arvan"
                  autoFocus
                />
                <p className="text-[11px] text-muted-foreground">
                  A label for this account in SelfOS.
                </p>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="arvan-account-email">Account email</Label>
                <Input
                  id="arvan-account-email"
                  type="email"
                  value={accountEmail}
                  onChange={(event) => setAccountEmail(event.target.value)}
                  placeholder="you@example.com"
                />
                <p className="text-[11px] text-muted-foreground">
                  Used to identify the account in SelfOS. Arvan may return a
                  different email on preview.
                </p>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="arvan-api-key">API key</Label>
                <Input
                  id="arvan-api-key"
                  type="password"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder="apikey …"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      handleContinue()
                    }
                  }}
                />
                <p className="text-[11px] text-muted-foreground">
                  Create a read-only key in the Arvan panel.{' '}
                  <ProviderTokenDocsLink docId="arvan" />
                </p>
              </div>
            </div>
          )}

          {step === 'fetching' && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <IconLoader2
                className="size-8 animate-spin"
                style={{ color: arvanBrandColor }}
              />
              <p className="text-sm font-medium">Fetching from Arvan Cloud…</p>
            </div>
          )}

          {step === 'preview' && preview && (
            <div className="flex min-h-0 flex-col gap-3">
              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="text-xs font-medium">{previewTitle}</div>
                {preview.arvan_email ? (
                  <div className="text-[11px] text-muted-foreground">
                    {preview.arvan_email}
                  </div>
                ) : null}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-md border px-2.5 py-1.5">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Servers
                  </div>
                  <div className="text-sm font-semibold tabular-nums">
                    {preview.summary.server_count}
                  </div>
                </div>
                <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5">
                  <div className="text-[10px] uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                    To import
                  </div>
                  <div className="text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {preview.summary.servers_to_create}
                  </div>
                </div>
                <div className="rounded-md border px-2.5 py-1.5">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Existing
                  </div>
                  <div className="text-sm font-semibold tabular-nums">
                    {preview.summary.servers_existing}
                  </div>
                </div>
              </div>

              <ScrollArea className="h-[min(42vh,360px)] pr-3">
                <div className="space-y-2">
                  {preview.servers.map((server) => (
                    <ServerPreviewRow
                      key={server.arvan_server_id}
                      server={server}
                    />
                  ))}
                </div>
              </ScrollArea>
            </div>
          )}

          {step === 'importing' && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <IconLoader2
                className="size-8 animate-spin"
                style={{ color: arvanBrandColor }}
              />
              <p className="text-sm font-medium">Importing in background…</p>
              <p className="text-xs text-muted-foreground">
                {jobQuery.data?.message ?? 'Creating account and server records.'}
              </p>
            </div>
          )}

          {step === 'done' && jobQuery.data?.summary && (
            <div className="flex flex-col items-center justify-center gap-4 py-12 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
                <IconCheck className="size-6" />
              </div>
              <div>
                <p className="text-sm font-medium">Import complete</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {jobQuery.data.message}
                </p>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t px-6 py-4">
          {step === 'credentials' && (
            <>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleContinue}
                disabled={!credentialsReady}
              >
                Continue
              </Button>
            </>
          )}

          {step === 'preview' && preview && (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setPreview(null)
                  setStep('credentials')
                }}
                disabled={importing}
              >
                Back
              </Button>
              <Button
                type="button"
                onClick={() => void handleImport()}
                disabled={importing}
              >
                Import & sync
              </Button>
            </>
          )}

          {step === 'done' && (
            <Button type="button" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}