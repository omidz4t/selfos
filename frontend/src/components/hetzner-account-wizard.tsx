import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconCheck, IconChevronLeft, IconLoader2 } from '@tabler/icons-react'

import { HetznerAccountPickList } from '@/components/hetzner-account-pick-card'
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
import { apiGet } from '@/lib/api'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import {
  fetchHetznerWizardJob,
  importHetznerAccount,
  importHetznerServers,
  previewHetznerAccount,
  previewHetznerServers,
  type InstancePreview,
  type HetznerWizardJob,
  type HetznerWizardPreview,
} from '@/lib/hetzner-wizard-api'
import { notify } from '@/lib/notifications'

type WizardStep = 'credentials' | 'fetching' | 'preview' | 'importing' | 'done'
type AuthMode = 'saved' | 'new'

export type HetznerWizardPanelProps = {
  active: boolean
  /** Account-only flow (hetzner-accounts section) or server import flow (servers section). */
  variant?: 'account' | 'servers'
  /** Pre-select a saved Hetzner account and lock the credentials step to it. */
  initialAccountId?: string
  initialAccountLabel?: string
  onBack?: () => void
  onDone: () => void
  onCancel?: () => void
  onImported?: () => void
  onBusyChange?: (busy: boolean) => void
}

type HetznerAccountWizardProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  variant?: 'account' | 'servers'
  initialAccountId?: string
  initialAccountLabel?: string
  onBack?: () => void
  onImported?: () => void
}

function isTerminalJobStatus(status: HetznerWizardJob['status']): boolean {
  return status === 'completed' || status === 'failed'
}

function InstancePreviewRow({ instance }: { instance: InstancePreview }) {
  return (
    <div className="rounded-lg border bg-card/50 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="truncate font-medium">{instance.label}</span>
        <Badge variant="outline" className="text-[10px]">
          {instance.status}
        </Badge>
        {instance.will_create_server ? (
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
        {instance.ipv4 ?? 'no ipv4'} · {instance.region} · {instance.instance_type}
      </div>
    </div>
  )
}

export function HetznerWizardPanel({
  active,
  variant = 'account',
  initialAccountId,
  initialAccountLabel,
  onBack,
  onDone,
  onCancel,
  onImported,
  onBusyChange,
}: HetznerWizardPanelProps) {
  const isServerImport = variant === 'servers'
  const lockedAccountId = initialAccountId?.trim() ?? ''
  const hasLockedAccount = lockedAccountId.length > 0
  const queryClient = useQueryClient()
  const [step, setStep] = React.useState<WizardStep>('credentials')
  const [authMode, setAuthMode] = React.useState<AuthMode>(
    hasLockedAccount || isServerImport ? 'saved' : 'new',
  )
  const [selectedAccountId, setSelectedAccountId] = React.useState(lockedAccountId)
  const [accountName, setAccountName] = React.useState('')
  const [apiToken, setApiToken] = React.useState('')
  const [preview, setPreview] = React.useState<HetznerWizardPreview | null>(null)
  const [jobId, setJobId] = React.useState<string | null>(null)
  const [importing, setImporting] = React.useState(false)

  const { data: accounts = [] } = useQuery({
    queryKey: ['section-list', 'hetzner-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/hetzner-accounts'),
    enabled: active && isServerImport,
    staleTime: 30_000,
  })

  const reset = React.useCallback(() => {
    setStep('credentials')
    setAuthMode(hasLockedAccount || isServerImport ? 'saved' : 'new')
    setSelectedAccountId(lockedAccountId)
    setAccountName('')
    setApiToken('')
    setPreview(null)
    setJobId(null)
  }, [hasLockedAccount, isServerImport, lockedAccountId])

  React.useEffect(() => {
    if (!active) {
      reset()
    }
  }, [active, reset])

  const credentialsReady =
    authMode === 'saved'
      ? selectedAccountId.trim().length > 0
      : accountName.trim().length > 0 && apiToken.trim().length > 0

  const previewMutation = useMutation({
    mutationFn: () => {
      if (authMode === 'saved') {
        return previewHetznerServers({
          hetzner_account_id: selectedAccountId.trim(),
        })
      }

      return previewHetznerAccount({
        account_name: accountName.trim(),
        api_token: apiToken.trim(),
      })
    },
    onSuccess: (data) => {
      setPreview(data)
      setStep('preview')
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to fetch from Hetzner',
      )
      setStep('credentials')
    },
  })

  const jobQuery = useQuery({
    queryKey: ['hetzner-wizard-job', jobId],
    queryFn: () => fetchHetznerWizardJob(jobId!),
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
      void queryClient.invalidateQueries({
        queryKey: ['hetzner-account-stats-servers'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['hetzner-account-stats-invoices'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['hetzner-account-stats-plans'],
      })
      onImported?.()
    } else if (job.status === 'failed' && job.message) {
      notify.error(job.message)
      setStep('preview')
      setJobId(null)
    }
  }, [jobQuery.data, onImported, queryClient])

  const locked = step === 'fetching' || step === 'importing'

  React.useEffect(() => {
    onBusyChange?.(locked)
  }, [locked, onBusyChange])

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
      const response =
        authMode === 'saved'
          ? await importHetznerServers(preview.preview_id)
          : await importHetznerAccount(preview.preview_id)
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

  const importDisabled =
    importing ||
    (isServerImport &&
      authMode === 'saved' &&
      preview?.summary.servers_to_create === 0)

  const previewTitle =
    authMode === 'saved'
      ? (preview?.hetzner_account_label ??
        preview?.hetzner_email ??
        selectedAccountId)
      : (preview?.account_name ?? accountName)

  const handleCancel = onCancel ?? onDone

  const handleHeaderBack = () => {
    if (locked || step === 'done') {
      return
    }
    if (step === 'preview') {
      setPreview(null)
      setStep('credentials')
      return
    }
    onBack?.()
  }

  const showHeaderBack =
    !locked && step !== 'done' && (step === 'preview' || Boolean(onBack))

  return (
    <>
      <DialogHeader className="space-y-[0.75em] border-b border-border/60 px-[1.5em] py-[1em] pr-[3em]">
        <div className="flex items-center gap-[0.5em]">
          {showHeaderBack ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-[2em] shrink-0"
              onClick={handleHeaderBack}
              aria-label="Back"
            >
              <IconChevronLeft className="size-[1.1em]" />
            </Button>
          ) : null}
          <div className="flex min-w-0 flex-1 items-center gap-[0.5em]">
            <div
              className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
              style={{
                backgroundColor: `${hetznerBrandColor}22`,
                color: hetznerBrandColor,
              }}
            >
              <HetznerBrandIcon size="md" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-[0.95em] font-semibold tracking-tight">
                {isServerImport ? 'Add servers from Hetzner' : 'Add Hetzner account'}
              </DialogTitle>
              <DialogDescription className="text-[0.75em]">
                {isServerImport
                  ? 'Import instances from a saved Hetzner account or connect a new one.'
                  : 'Connect your personal access token, preview instances, then import the account and servers.'}
              </DialogDescription>
            </div>
          </div>
        </div>
      </DialogHeader>

      <div className="min-h-0 flex-1 overflow-hidden px-6 py-4">
        {step === 'credentials' && (
          <div className="space-y-4">
              {isServerImport && !hasLockedAccount ? (
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={authMode === 'saved' ? 'default' : 'outline'}
                    onClick={() => setAuthMode('saved')}
                  >
                    Saved account
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={authMode === 'new' ? 'default' : 'outline'}
                    onClick={() => setAuthMode('new')}
                  >
                    New account
                  </Button>
                </div>
              ) : null}

              {authMode === 'saved' ? (
                hasLockedAccount ? (
                  <div className="rounded-lg border bg-muted/20 p-3">
                    <div className="text-xs font-medium">
                      {initialAccountLabel ??
                        preview?.hetzner_account_label ??
                        preview?.hetzner_email ??
                        lockedAccountId}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Fetch Hetzner instances linked to this account and import new
                      server records.
                    </p>
                  </div>
                ) : (
                  <HetznerAccountPickList
                    accounts={accounts}
                    selectedId={selectedAccountId}
                    emptyMessage="No Hetzner accounts yet. Switch to New account to connect one, or add from Hetzner Accounts."
                    onSelect={(id) => setSelectedAccountId(id)}
                  />
                )
              ) : (
              <>
                <div className="grid gap-1.5">
                  <Label htmlFor="hetzner-account-name">Account name</Label>
                  <Input
                    id="hetzner-account-name"
                    value={accountName}
                    onChange={(event) => setAccountName(event.target.value)}
                    placeholder="e.g. Production Hetzner"
                    autoFocus
                  />
                  <p className="text-[11px] text-muted-foreground">
                    A label for this account in SelfOS.
                  </p>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="hetzner-api-token">Personal access token</Label>
                  <Input
                    id="hetzner-api-token"
                    type="password"
                    value={apiToken}
                    onChange={(event) => setApiToken(event.target.value)}
                    placeholder="Hetzner PAT"
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        handleContinue()
                      }
                    }}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Create under Hetzner → Account → API Tokens with read access to
                    Hetzners and account profile.{' '}
                    <ProviderTokenDocsLink docId="hetzner" />
                  </p>
                </div>
              </>
            )}
          </div>
        )}

        {step === 'fetching' && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <IconLoader2
              className="size-8 animate-spin"
              style={{ color: hetznerBrandColor }}
            />
            <p className="text-sm font-medium">Fetching from Hetzner…</p>
          </div>
        )}

        {step === 'preview' && preview && (
          <div className="flex min-h-0 flex-col gap-3">
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="text-xs font-medium">{previewTitle}</div>
              {preview.hetzner_email ? (
                <div className="text-[11px] text-muted-foreground">
                  {preview.hetzner_email}
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-md border px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Instances
                </div>
                <div className="text-sm font-semibold tabular-nums">
                  {preview.summary.instance_count}
                </div>
              </div>
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                  {isServerImport && authMode === 'saved'
                    ? 'To create'
                    : 'Servers to create'}
                </div>
                <div className="text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {preview.summary.servers_to_create}
                </div>
              </div>
              <div className="rounded-md border px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  {isServerImport && authMode === 'saved'
                    ? 'Existing'
                    : 'Already linked'}
                </div>
                <div className="text-sm font-semibold tabular-nums">
                  {preview.summary.servers_existing}
                </div>
              </div>
              <div className="rounded-md border px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Invoices
                </div>
                <div className="text-sm font-semibold tabular-nums">
                  {preview.summary.invoice_count}
                </div>
              </div>
            </div>

            <ScrollArea className="h-[min(42vh,360px)] pr-3">
              <div className="space-y-2">
                {preview.instances.map((instance) => (
                  <InstancePreviewRow
                    key={instance.hetzner_server_id}
                    instance={instance}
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
              style={{ color: hetznerBrandColor }}
            />
            <p className="text-sm font-medium">Importing in background…</p>
            <p className="text-xs text-muted-foreground">
              {jobQuery.data?.message ??
                (authMode === 'saved'
                  ? 'Creating server records.'
                  : 'Creating account and server records.')}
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
            <Button type="button" variant="ghost" onClick={handleCancel}>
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
              disabled={importDisabled}
            >
              Import & sync
            </Button>
          </>
        )}

        {step === 'done' && (
          <Button type="button" onClick={onDone}>
            Done
          </Button>
        )}
      </DialogFooter>
    </>
  )
}

export function HetznerAccountWizard({
  open,
  onOpenChange,
  variant = 'account',
  initialAccountId,
  initialAccountLabel,
  onBack,
  onImported,
}: HetznerAccountWizardProps) {
  const [busy, setBusy] = React.useState(false)

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && busy) {
      return
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex max-h-[min(90vh,760px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
        showCloseButton={!busy}
        onInteractOutside={(event) => {
          if (busy) {
            event.preventDefault()
          }
        }}
        onEscapeKeyDown={(event) => {
          if (busy) {
            event.preventDefault()
          }
        }}
      >
        <HetznerWizardPanel
          active={open}
          variant={variant}
          initialAccountId={initialAccountId}
          initialAccountLabel={initialAccountLabel}
          onBack={onBack}
          onDone={() => onOpenChange(false)}
          onCancel={() => onOpenChange(false)}
          onImported={onImported}
          onBusyChange={setBusy}
        />
      </DialogContent>
    </Dialog>
  )
}