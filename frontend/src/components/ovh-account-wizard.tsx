import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconCheck, IconChevronLeft, IconLoader2 } from '@tabler/icons-react'

import { OvhAccountPickList } from '@/components/ovh-account-pick-card'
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
import { DateInput } from '@/components/date-input'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { apiGet } from '@/lib/api'
import { OvhBrandIcon, ovhBrandColor } from '@/lib/ovh-brand'
import {
  fetchOvhWizardJob,
  importOvhAccount,
  importOvhServers,
  previewOvhAccount,
  previewOvhServers,
  type OvhWizardJob,
  type OvhWizardPreview,
  type ServerPreview,
} from '@/lib/ovh-wizard-api'
import {
  formatOvhKeyExpiryLabel,
  ovhKeyExpiryStatus,
} from '@/lib/ovh-key-expiry'
import { notify } from '@/lib/notifications'

type WizardStep = 'credentials' | 'fetching' | 'preview' | 'importing' | 'done'
type AuthMode = 'saved' | 'new'

export type OvhWizardPanelProps = {
  active: boolean
  variant?: 'account' | 'servers'
  initialAccountId?: string
  initialAccountLabel?: string
  onBack?: () => void
  onDone: () => void
  onCancel?: () => void
  onImported?: () => void
  onBusyChange?: (busy: boolean) => void
}

type OvhAccountWizardProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  variant?: 'account' | 'servers'
  initialAccountId?: string
  initialAccountLabel?: string
  onBack?: () => void
  onImported?: () => void
}

function isTerminalJobStatus(status: OvhWizardJob['status']): boolean {
  return status === 'completed' || status === 'failed'
}

function OvhKeyExpiryBadge({
  expiresAt,
  className,
}: {
  expiresAt: string
  className?: string
}) {
  const status = ovhKeyExpiryStatus(expiresAt)
  return (
    <div className={className}>
      <Badge
        variant={
          status === 'expired'
            ? 'destructive'
            : status === 'soon'
              ? 'secondary'
              : 'outline'
        }
        className="text-[10px]"
      >
        Key expires {formatOvhKeyExpiryLabel(expiresAt)}
      </Badge>
    </div>
  )
}

function ServerPreviewRow({ server }: { server: ServerPreview }) {
  return (
    <div className="rounded-lg border bg-card/50 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="truncate font-medium">{server.label}</span>
        <Badge variant="outline" className="text-[10px]">
          {server.kind}
        </Badge>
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
        {server.server_type ?? server.service_name}
      </div>
    </div>
  )
}

export function OvhWizardPanel({
  active,
  variant = 'account',
  initialAccountId,
  initialAccountLabel,
  onBack,
  onDone,
  onCancel,
  onImported,
  onBusyChange,
}: OvhWizardPanelProps) {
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
  const [applicationKey, setApplicationKey] = React.useState('')
  const [applicationSecret, setApplicationSecret] = React.useState('')
  const [consumerKey, setConsumerKey] = React.useState('')
  const [endpoint, setEndpoint] = React.useState('ovh-ca')
  const [consumerKeyExpiresAt, setConsumerKeyExpiresAt] = React.useState('')
  const [preview, setPreview] = React.useState<OvhWizardPreview | null>(null)
  const [jobId, setJobId] = React.useState<string | null>(null)
  const [importing, setImporting] = React.useState(false)

  const { data: accounts = [] } = useQuery({
    queryKey: ['section-list', 'ovh-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/ovh-accounts'),
    enabled: active && isServerImport,
    staleTime: 30_000,
  })

  const reset = React.useCallback(() => {
    setStep('credentials')
    setAuthMode(hasLockedAccount || isServerImport ? 'saved' : 'new')
    setSelectedAccountId(lockedAccountId)
    setAccountName('')
    setApplicationKey('')
    setApplicationSecret('')
    setConsumerKey('')
    setEndpoint('ovh-ca')
    setConsumerKeyExpiresAt('')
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
      : accountName.trim().length > 0 &&
        applicationKey.trim().length > 0 &&
        applicationSecret.trim().length > 0 &&
        consumerKey.trim().length > 0

  const previewMutation = useMutation({
    mutationFn: () => {
      if (authMode === 'saved') {
        return previewOvhServers({
          ovh_account_id: selectedAccountId.trim(),
        })
      }

      return previewOvhAccount({
        account_name: accountName.trim(),
        application_key: applicationKey.trim(),
        application_secret: applicationSecret.trim(),
        consumer_key: consumerKey.trim(),
        endpoint,
        consumer_key_expires_at: consumerKeyExpiresAt.trim() || undefined,
      })
    },
    onSuccess: (data) => {
      setPreview(data)
      setStep('preview')
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to fetch from OVH',
      )
      setStep('credentials')
    },
  })

  const jobQuery = useQuery({
    queryKey: ['ovh-wizard-job', jobId],
    queryFn: () => fetchOvhWizardJob(jobId!),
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
          ? await importOvhServers(preview.preview_id)
          : await importOvhAccount(preview.preview_id)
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
      ? (preview?.ovh_account_label ??
        preview?.ovh_email ??
        initialAccountLabel ??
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
                backgroundColor: `${ovhBrandColor}22`,
                color: ovhBrandColor,
              }}
            >
              <OvhBrandIcon size="md" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-[0.95em] font-semibold tracking-tight">
                {isServerImport ? 'Add servers from OVH' : 'Add OVH account'}
              </DialogTitle>
              <DialogDescription className="text-[0.75em]">
                {isServerImport
                  ? 'Import VPS and dedicated servers from a saved OVH account.'
                  : 'Connect your OVH API keys, preview servers, then import the account.'}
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
                      preview?.ovh_account_label ??
                      preview?.ovh_email ??
                      lockedAccountId}
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Fetch OVH servers linked to this account and import new records.
                  </p>
                </div>
              ) : (
                <OvhAccountPickList
                  accounts={accounts}
                  selectedId={selectedAccountId}
                  emptyMessage="No OVH accounts yet. Switch to New account to connect one."
                  onSelect={(id) => setSelectedAccountId(id)}
                />
              )
            ) : (
              <>
                <div className="grid gap-1.5">
                  <Label htmlFor="ovh-account-name">Account name</Label>
                  <Input
                    id="ovh-account-name"
                    value={accountName}
                    onChange={(event) => setAccountName(event.target.value)}
                    placeholder="e.g. Production OVH CA"
                    autoFocus
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="ovh-endpoint">API endpoint</Label>
                  <Select value={endpoint} onValueChange={setEndpoint}>
                    <SelectTrigger id="ovh-endpoint">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ovh-ca">Canada (ovh-ca)</SelectItem>
                      <SelectItem value="ovh-eu">Europe (ovh-eu)</SelectItem>
                      <SelectItem value="ovh-us">United States (ovh-us)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="ovh-application-key">Application key</Label>
                  <Input
                    id="ovh-application-key"
                    value={applicationKey}
                    onChange={(event) => setApplicationKey(event.target.value)}
                    placeholder="Application key (AK)"
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="ovh-application-secret">Application secret</Label>
                  <Input
                    id="ovh-application-secret"
                    type="password"
                    value={applicationSecret}
                    onChange={(event) => setApplicationSecret(event.target.value)}
                    placeholder="Application secret (AS)"
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="ovh-consumer-key">Consumer key</Label>
                  <Input
                    id="ovh-consumer-key"
                    type="password"
                    value={consumerKey}
                    onChange={(event) => setConsumerKey(event.target.value)}
                    placeholder="Consumer key (CK)"
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        handleContinue()
                      }
                    }}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Create at your region&apos;s OVH token page with GET rights for
                    /me, /vps/*, and /dedicated/server/*.{' '}
                    <ProviderTokenDocsLink
                      docId="ovh"
                      label="How to create API credentials"
                    />
                  </p>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="ovh-consumer-key-expires">
                    Consumer key expires (optional)
                  </Label>
                  <DateInput
                    id="ovh-consumer-key-expires"
                    value={consumerKeyExpiresAt}
                    onChange={setConsumerKeyExpiresAt}
                    placeholder="Auto-detected from OVH on preview"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Leave empty to read the expiry from OVH when you continue.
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
              style={{ color: ovhBrandColor }}
            />
            <p className="text-sm font-medium">Fetching from OVH…</p>
          </div>
        )}

        {step === 'preview' && preview && (
          <div className="flex min-h-0 flex-col gap-3">
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="text-xs font-medium">{previewTitle}</div>
              {preview.ovh_email ? (
                <div className="text-[11px] text-muted-foreground">
                  {preview.ovh_email}
                  {preview.ovh_nichandle
                    ? ` · ${preview.ovh_nichandle}`
                    : ''}
                  {preview.ovh_endpoint ? ` · ${preview.ovh_endpoint}` : ''}
                </div>
              ) : null}
              {preview.consumer_key_expires_at ? (
                <OvhKeyExpiryBadge
                  expiresAt={preview.consumer_key_expires_at}
                  className="mt-1.5"
                />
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
                  To create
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
                  <ServerPreviewRow key={server.ovh_server_id} server={server} />
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        {step === 'importing' && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <IconLoader2
              className="size-8 animate-spin"
              style={{ color: ovhBrandColor }}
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

export function OvhAccountWizard({
  open,
  onOpenChange,
  variant = 'account',
  initialAccountId,
  initialAccountLabel,
  onBack,
  onImported,
}: OvhAccountWizardProps) {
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
        <OvhWizardPanel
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