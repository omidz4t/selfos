import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconCheck, IconChevronLeft, IconLoader2 } from '@tabler/icons-react'

import { AzureAccountPickList } from '@/components/azure-account-pick-card'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { apiGet } from '@/lib/api'
import { AzureBrandIcon, azureBrandColor } from '@/lib/azure-brand'
import {
  AZURE_OAUTH_MESSAGE_TYPE,
  fetchAzureOAuthAuthorize,
  fetchAzureOAuthStatus,
  fetchAzureWizardJob,
  importAzureAccount,
  importAzureServers,
  previewAzureAccount,
  previewAzureAccountOAuth,
  previewAzureServers,
  type AzureOAuthExchangeResult,
  type AzureSubscriptionOption,
  type AzureWizardJob,
  type AzureWizardPreview,
  type ServerPreview,
} from '@/lib/azure-wizard-api'
import { notify } from '@/lib/notifications'

type WizardStep = 'credentials' | 'fetching' | 'preview' | 'importing' | 'done'
type AuthMode = 'saved' | 'new'
type ConnectMode = 'microsoft' | 'service_principal'

export type AzureWizardPanelProps = {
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

type AzureAccountWizardProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  variant?: 'account' | 'servers'
  initialAccountId?: string
  initialAccountLabel?: string
  onBack?: () => void
  onImported?: () => void
}

function isTerminalJobStatus(status: AzureWizardJob['status']): boolean {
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
        {server.server_type ?? server.vm_name}
      </div>
    </div>
  )
}

export function AzureWizardPanel({
  active,
  variant = 'account',
  initialAccountId,
  initialAccountLabel,
  onBack,
  onDone,
  onCancel,
  onImported,
  onBusyChange,
}: AzureWizardPanelProps) {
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
  const [tenantId, setTenantId] = React.useState('')
  const [clientId, setClientId] = React.useState('')
  const [clientSecret, setClientSecret] = React.useState('')
  const [subscriptionId, setSubscriptionId] = React.useState('')
  const [connectMode, setConnectMode] =
    React.useState<ConnectMode>('microsoft')
  const [oauthSession, setOauthSession] =
    React.useState<AzureOAuthExchangeResult | null>(null)
  const [selectedSubscriptionId, setSelectedSubscriptionId] =
    React.useState('')
  const [signingIn, setSigningIn] = React.useState(false)
  const [preview, setPreview] = React.useState<AzureWizardPreview | null>(null)
  const [jobId, setJobId] = React.useState<string | null>(null)
  const [importing, setImporting] = React.useState(false)

  const { data: oauthStatus } = useQuery({
    queryKey: ['azure-oauth-status'],
    queryFn: fetchAzureOAuthStatus,
    enabled: active && !isServerImport,
    staleTime: 60_000,
  })

  const { data: accounts = [] } = useQuery({
    queryKey: ['section-list', 'azure-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/azure-accounts'),
    enabled: active && isServerImport,
    staleTime: 30_000,
  })

  const reset = React.useCallback(() => {
    setStep('credentials')
    setAuthMode(hasLockedAccount || isServerImport ? 'saved' : 'new')
    setSelectedAccountId(lockedAccountId)
    setAccountName('')
    setTenantId('')
    setClientId('')
    setClientSecret('')
    setSubscriptionId('')
    setConnectMode('microsoft')
    setOauthSession(null)
    setSelectedSubscriptionId('')
    setSigningIn(false)
    setPreview(null)
    setJobId(null)
  }, [hasLockedAccount, isServerImport, lockedAccountId])

  React.useEffect(() => {
    if (!active) {
      reset()
    }
  }, [active, reset])

  const microsoftReady =
    accountName.trim().length > 0 &&
    oauthSession !== null &&
    selectedSubscriptionId.trim().length > 0

  const servicePrincipalReady =
    accountName.trim().length > 0 &&
    tenantId.trim().length > 0 &&
    clientId.trim().length > 0 &&
    clientSecret.trim().length > 0 &&
    subscriptionId.trim().length > 0

  const credentialsReady =
    authMode === 'saved'
      ? selectedAccountId.trim().length > 0
      : connectMode === 'microsoft'
        ? microsoftReady
        : servicePrincipalReady

  const previewMutation = useMutation({
    mutationFn: () => {
      if (authMode === 'saved') {
        return previewAzureServers({
          azure_account_id: selectedAccountId.trim(),
        })
      }

      if (connectMode === 'microsoft') {
        if (!oauthSession) {
          throw new Error('Sign in with Microsoft first')
        }
        return previewAzureAccountOAuth({
          oauth_session_id: oauthSession.oauth_session_id,
          account_name: accountName.trim(),
          subscription_id: selectedSubscriptionId.trim(),
        })
      }

      return previewAzureAccount({
        account_name: accountName.trim(),
        tenant_id: tenantId.trim(),
        client_id: clientId.trim(),
        client_secret: clientSecret.trim(),
        subscription_id: subscriptionId.trim(),
      })
    },
    onSuccess: (data) => {
      setPreview(data)
      setStep('preview')
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to fetch from Azure',
      )
      setStep('credentials')
    },
  })

  const jobQuery = useQuery({
    queryKey: ['azure-wizard-job', jobId],
    queryFn: () => fetchAzureWizardJob(jobId!),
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

  React.useEffect(() => {
    if (!active || authMode !== 'new' || connectMode !== 'microsoft') {
      return
    }

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) {
        return
      }
      const data = event.data as {
        type?: string
        ok?: boolean
        result?: AzureOAuthExchangeResult
        error?: string
      }
      if (data.type !== AZURE_OAUTH_MESSAGE_TYPE) {
        return
      }

      setSigningIn(false)

      if (!data.ok || !data.result) {
        notify.error(data.error ?? 'Microsoft sign-in failed')
        return
      }

      setOauthSession(data.result)
      const subscriptions = data.result.subscriptions
      if (subscriptions.length === 1) {
        setSelectedSubscriptionId(subscriptions[0].subscription_id)
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [active, authMode, connectMode])

  const handleMicrosoftSignIn = async () => {
    if (!oauthStatus?.enabled) {
      notify.error(
        'Microsoft sign-in is not configured — set AZURE_OAUTH_CLIENT_ID on the backend',
      )
      return
    }

    setSigningIn(true)
    try {
      const { authorize_url: authorizeUrl } = await fetchAzureOAuthAuthorize()
      const popup = window.open(
        authorizeUrl,
        'azure-oauth',
        'width=520,height=720,menubar=no,toolbar=no,status=no',
      )
      if (!popup) {
        throw new Error('Popup blocked — allow popups for this site')
      }
    } catch (error) {
      setSigningIn(false)
      notify.error(
        error instanceof Error ? error.message : 'Failed to start Microsoft sign-in',
      )
    }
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
      const response =
        authMode === 'saved'
          ? await importAzureServers(preview.preview_id)
          : await importAzureAccount(preview.preview_id)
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
      ? (preview?.azure_account_label ??
        preview?.azure_subscription_name ??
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
                backgroundColor: `${azureBrandColor}22`,
                color: azureBrandColor,
              }}
            >
              <AzureBrandIcon size="md" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-[0.95em] font-semibold tracking-tight">
                {isServerImport ? 'Add servers from Azure' : 'Add Azure account'}
              </DialogTitle>
              <DialogDescription className="text-[0.75em]">
                {isServerImport
                  ? 'Import virtual machines from a saved Azure account.'
                  : 'Sign in with Microsoft or use a Service Principal, preview VMs, then import.'}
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
                      preview?.azure_account_label ??
                      preview?.azure_subscription_name ??
                      lockedAccountId}
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Fetch Azure VMs linked to this account and import new records.
                  </p>
                </div>
              ) : (
                <AzureAccountPickList
                  accounts={accounts}
                  selectedId={selectedAccountId}
                  emptyMessage="No Azure accounts yet. Switch to New account to connect one."
                  onSelect={(id) => setSelectedAccountId(id)}
                />
              )
            ) : (
              <>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      connectMode === 'microsoft' ? 'default' : 'outline'
                    }
                    onClick={() => {
                      setConnectMode('microsoft')
                      setOauthSession(null)
                      setSelectedSubscriptionId('')
                    }}
                  >
                    Microsoft sign-in
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      connectMode === 'service_principal' ? 'default' : 'outline'
                    }
                    onClick={() => setConnectMode('service_principal')}
                  >
                    Service Principal
                  </Button>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="azure-account-name">Account name</Label>
                  <Input
                    id="azure-account-name"
                    value={accountName}
                    onChange={(event) => setAccountName(event.target.value)}
                    placeholder="e.g. Production Azure"
                    autoFocus
                  />
                </div>

                {connectMode === 'microsoft' ? (
                  <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
                    {oauthSession ? (
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        Signed in · tenant {oauthSession.tenant_id.slice(0, 8)}…
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        Sign in with your Microsoft work or personal account.
                        SelfOS stores a refresh token for sync — no client secret
                        required when using a public app registration.
                      </p>
                    )}

                    <Button
                      type="button"
                      variant={oauthSession ? 'outline' : 'default'}
                      className="w-full"
                      disabled={signingIn || !oauthStatus?.enabled}
                      onClick={() => void handleMicrosoftSignIn()}
                    >
                      {signingIn ? (
                        <>
                          <IconLoader2 className="mr-2 size-4 animate-spin" />
                          Waiting for Microsoft…
                        </>
                      ) : oauthSession ? (
                        'Sign in again'
                      ) : (
                        'Sign in with Microsoft'
                      )}
                    </Button>

                    {!oauthStatus?.enabled ? (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">
                        Backend OAuth is not configured. Set{' '}
                        <span className="font-mono">AZURE_OAUTH_CLIENT_ID</span>{' '}
                        (and redirect URI{' '}
                        <span className="font-mono">
                          http://localhost:5173/azure/oauth/callback
                        </span>
                        ) on the server, or use Service Principal instead.
                      </p>
                    ) : null}

                    {oauthSession && oauthSession.subscriptions.length > 0 ? (
                      <div className="grid gap-1.5">
                        <Label htmlFor="azure-subscription-select">
                          Subscription
                        </Label>
                        <Select
                          value={selectedSubscriptionId}
                          onValueChange={setSelectedSubscriptionId}
                        >
                          <SelectTrigger id="azure-subscription-select">
                            <SelectValue placeholder="Choose a subscription" />
                          </SelectTrigger>
                          <SelectContent>
                            {oauthSession.subscriptions.map(
                              (subscription: AzureSubscriptionOption) => (
                                <SelectItem
                                  key={subscription.subscription_id}
                                  value={subscription.subscription_id}
                                >
                                  {subscription.display_name}
                                  {subscription.state
                                    ? ` (${subscription.state})`
                                    : ''}
                                </SelectItem>
                              ),
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : null}

                    {oauthSession &&
                    oauthSession.subscriptions.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        No Azure subscriptions visible for this account. Grant
                        access in Azure Portal or pick another directory.
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <>
                    <div className="grid gap-1.5">
                      <Label htmlFor="azure-tenant-id">Tenant ID</Label>
                      <Input
                        id="azure-tenant-id"
                        value={tenantId}
                        onChange={(event) => setTenantId(event.target.value)}
                        placeholder="Directory (tenant) ID"
                      />
                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="azure-client-id">Client ID</Label>
                      <Input
                        id="azure-client-id"
                        value={clientId}
                        onChange={(event) => setClientId(event.target.value)}
                        placeholder="Application (client) ID"
                      />
                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="azure-client-secret">Client secret</Label>
                      <Input
                        id="azure-client-secret"
                        type="password"
                        value={clientSecret}
                        onChange={(event) =>
                          setClientSecret(event.target.value)
                        }
                        placeholder="Client secret value"
                      />
                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="azure-subscription-id">
                        Subscription ID
                      </Label>
                      <Input
                        id="azure-subscription-id"
                        value={subscriptionId}
                        onChange={(event) =>
                          setSubscriptionId(event.target.value)
                        }
                        placeholder="Azure subscription ID"
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            handleContinue()
                          }
                        }}
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Create a Service Principal with Reader access on your
                        subscription.{' '}
                        <ProviderTokenDocsLink
                          docId="azure"
                          label="How to create credentials"
                        />
                      </p>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {step === 'fetching' && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <IconLoader2
              className="size-8 animate-spin"
              style={{ color: azureBrandColor }}
            />
            <p className="text-sm font-medium">Fetching from Azure…</p>
          </div>
        )}

        {step === 'preview' && preview && (
          <div className="flex min-h-0 flex-col gap-3">
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="text-xs font-medium">{previewTitle}</div>
              {preview.azure_subscription_name || preview.azure_subscription_id ? (
                <div className="text-[11px] text-muted-foreground">
                  {preview.azure_subscription_name ?? 'Subscription'}
                  {preview.azure_subscription_id
                    ? ` · ${preview.azure_subscription_id}`
                    : ''}
                  {preview.azure_tenant_id
                    ? ` · tenant ${preview.azure_tenant_id.slice(0, 8)}…`
                    : ''}
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  VMs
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
                  <ServerPreviewRow key={server.azure_vm_id} server={server} />
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        {step === 'importing' && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <IconLoader2
              className="size-8 animate-spin"
              style={{ color: azureBrandColor }}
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

export function AzureAccountWizard({
  open,
  onOpenChange,
  variant = 'account',
  initialAccountId,
  initialAccountLabel,
  onBack,
  onImported,
}: AzureAccountWizardProps) {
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
        <AzureWizardPanel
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