import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconAlertTriangle,
  IconBrandCloudflare,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconLoader2,
} from '@tabler/icons-react'

import { ProviderTokenDocsLink } from '@/components/provider-token-docs-link'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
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
import { Separator } from '@/components/ui/separator'
import { notify } from '@/lib/notifications'
import {
  fetchCloudflareWizardJob,
  importCloudflareAccount,
  previewCloudflareAccount,
  type CloudflareWizardJob,
  type WizardPreview,
  type ZonePreview,
} from '@/lib/cloudflare-wizard-api'

type WizardStep = 'credentials' | 'fetching' | 'preview' | 'importing' | 'done'
type AuthMode = 'token' | 'global_key'

type CloudflareAccountWizardProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function isTerminalJobStatus(status: CloudflareWizardJob['status']): boolean {
  return status === 'completed' || status === 'failed'
}

function isPreviewNotFoundMessage(message: string): boolean {
  return message.toLowerCase().includes('not found')
}

function StepIndicator({ step }: { step: WizardStep }) {
  const steps: { id: WizardStep; label: string }[] = [
    { id: 'credentials', label: 'Credentials' },
    { id: 'preview', label: 'Preview' },
    { id: 'importing', label: 'Import' },
    { id: 'done', label: 'Done' },
  ]

  const activeIndex =
    step === 'fetching'
      ? 0
      : steps.findIndex((item) => item.id === step)

  return (
    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
      {steps.map((item, index) => {
        const active = index <= activeIndex
        return (
          <React.Fragment key={item.id}>
            {index > 0 && (
              <div
                className={`h-px w-6 ${active ? 'bg-[#f38020]/60' : 'bg-border'}`}
              />
            )}
            <span
              className={
                active
                  ? 'font-medium text-[#f38020]'
                  : 'text-muted-foreground'
              }
            >
              {item.label}
            </span>
          </React.Fragment>
        )
      })}
    </div>
  )
}

function SummaryPill({
  label,
  value,
  tone = 'default',
}: {
  label: string
  value: number
  tone?: 'default' | 'create' | 'existing' | 'warn'
}) {
  const toneClass =
    tone === 'create'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : tone === 'existing'
        ? 'border-border bg-muted/50 text-muted-foreground'
        : tone === 'warn'
          ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
          : 'border-border bg-background'

  return (
    <div className={`rounded-md border px-2.5 py-1.5 ${toneClass}`}>
      <div className="text-[10px] uppercase tracking-wide opacity-80">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
    </div>
  )
}

function ZonePreviewCard({ zone }: { zone: ZonePreview }) {
  const [expanded, setExpanded] = React.useState(false)

  return (
    <div className="rounded-lg border bg-card/50">
      <button
        type="button"
        className="flex w-full items-start gap-2 px-3 py-2.5 text-left"
        onClick={() => setExpanded((value) => !value)}
      >
        {expanded ? (
          <IconChevronDown className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <IconChevronRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium">{zone.name}</span>
            <Badge variant="outline" className="text-[10px]">
              {zone.status}
            </Badge>
            {zone.source === 'registrar' && (
              <Badge variant="secondary" className="text-[10px]">
                Registrar
              </Badge>
            )}
            {zone.will_create_domain ? (
              <Badge className="bg-emerald-600/90 text-[10px] hover:bg-emerald-600/90">
                + domain
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-[10px]">
                domain exists
              </Badge>
            )}
            {zone.dns_to_create.length > 0 && (
              <Badge className="bg-[#f38020]/90 text-[10px] hover:bg-[#f38020]/90">
                +{zone.dns_to_create.length} DNS
              </Badge>
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            {zone.source === 'registrar' ? (
              <>
                Purchased from Cloudflare Registrar
                {zone.registrar_expiry_date
                  ? ` · expires ${zone.registrar_expiry_date}`
                  : ''}
              </>
            ) : (
              <>
                Fetched {zone.fetched_dns_count} record
                {zone.fetched_dns_count === 1 ? '' : 's'}
                {zone.dns_existing_count > 0 &&
                  ` · ${zone.dns_existing_count} already in SelfOS`}
              </>
            )}
          </div>
          {zone.dns_fetch_error && (
            <div className="mt-1 flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
              <IconAlertTriangle className="size-3 shrink-0" />
              DNS fetch failed: {zone.dns_fetch_error}
            </div>
          )}
        </div>
      </button>

      {expanded && (
        <div className="space-y-3 border-t px-3 py-2.5">
          {zone.dns_to_create.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                Will create ({zone.dns_to_create.length})
              </div>
              <div className="space-y-1">
                {zone.dns_to_create.slice(0, 12).map((record) => (
                  <div
                    key={`${record.cloudflare_record_id}-create`}
                    className="rounded border border-emerald-500/20 bg-emerald-500/5 px-2 py-1 font-mono text-[10px]"
                  >
                    <span className="font-semibold text-foreground">
                      {record.record_type}
                    </span>{' '}
                    <span className="text-muted-foreground">
                      {record.host === '@' ? zone.name : record.full_hostname}
                    </span>{' '}
                    → <span>{record.value}</span>
                    {record.proxied && (
                      <span className="ml-1 text-[#f38020]">proxied</span>
                    )}
                  </div>
                ))}
                {zone.dns_to_create.length > 12 && (
                  <div className="text-[10px] text-muted-foreground">
                    +{zone.dns_to_create.length - 12} more records
                  </div>
                )}
              </div>
            </div>
          )}

          {zone.fetched_dns_records.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                Fetched from Cloudflare ({zone.fetched_dns_records.length})
              </div>
              <div className="space-y-1">
                {zone.fetched_dns_records.slice(0, 8).map((record) => (
                  <div
                    key={record.cloudflare_record_id}
                    className="rounded border bg-muted/20 px-2 py-1 font-mono text-[10px]"
                  >
                    <span className="font-semibold">{record.record_type}</span>{' '}
                    {record.host === '@' ? zone.name : record.full_hostname} →{' '}
                    {record.value}
                  </div>
                ))}
                {zone.fetched_dns_records.length > 8 && (
                  <div className="text-[10px] text-muted-foreground">
                    +{zone.fetched_dns_records.length - 8} more fetched records
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function CloudflareAccountWizard({
  open,
  onOpenChange,
}: CloudflareAccountWizardProps) {
  const queryClient = useQueryClient()
  const [step, setStep] = React.useState<WizardStep>('credentials')
  const [accountName, setAccountName] = React.useState('')
  const [authMode, setAuthMode] = React.useState<AuthMode>('token')
  const [apiToken, setApiToken] = React.useState('')
  const [cloudflareEmail, setCloudflareEmail] = React.useState('')
  const [globalApiKey, setGlobalApiKey] = React.useState('')
  const [preview, setPreview] = React.useState<WizardPreview | null>(null)
  const [jobId, setJobId] = React.useState<string | null>(null)
  const [importing, setImporting] = React.useState(false)

  const reset = React.useCallback(() => {
    setStep('credentials')
    setAccountName('')
    setAuthMode('token')
    setApiToken('')
    setCloudflareEmail('')
    setGlobalApiKey('')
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
    (authMode === 'token'
      ? apiToken.trim().length > 0
      : cloudflareEmail.trim().length > 0 && globalApiKey.trim().length > 0)

  const previewMutation = useMutation({
    mutationFn: () =>
      previewCloudflareAccount(
        authMode === 'token'
          ? {
              account_name: accountName.trim(),
              api_token: apiToken.trim(),
            }
          : {
              account_name: accountName.trim(),
              cloudflare_email: cloudflareEmail.trim(),
              global_api_key: globalApiKey.trim(),
            },
      ),
    onSuccess: (data) => {
      setPreview(data)
      setStep('preview')
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : 'Failed to fetch from Cloudflare'
      notify.error(message)
      setStep('credentials')
    },
  })

  const refreshPreview = React.useCallback(() => {
    if (!credentialsReady) {
      return Promise.reject(new Error('Credentials are missing'))
    }
    return previewCloudflareAccount(
      authMode === 'token'
        ? {
            account_name: accountName.trim(),
            api_token: apiToken.trim(),
          }
        : {
            account_name: accountName.trim(),
            cloudflare_email: cloudflareEmail.trim(),
            global_api_key: globalApiKey.trim(),
          },
    )
  }, [
    accountName,
    apiToken,
    authMode,
    cloudflareEmail,
    credentialsReady,
    globalApiKey,
  ])

  const handleExpiredPreview = React.useCallback(async () => {
    notify.error('Preview expired — refreshing from Cloudflare…')
    setStep('fetching')
    setJobId(null)
    const refreshed = await refreshPreview()
    setPreview(refreshed)
    const response = await importCloudflareAccount(refreshed.preview_id)
    setJobId(response.job_id)
    setStep('importing')
  }, [refreshPreview])

  const startImport = React.useCallback(
    async (previewId: string, allowRefresh = true) => {
      setImporting(true)
      try {
        const response = await importCloudflareAccount(previewId)
        setJobId(response.job_id)
        setStep('importing')
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to start import'

        if (allowRefresh && isPreviewNotFoundMessage(message) && credentialsReady) {
          try {
            await handleExpiredPreview()
            return
          } catch (refreshError) {
            const refreshMessage =
              refreshError instanceof Error
                ? refreshError.message
                : 'Failed to refresh preview'
            notify.error(refreshMessage)
            setStep('credentials')
            return
          }
        }

        notify.error(message)
      } finally {
        setImporting(false)
      }
    },
    [credentialsReady, handleExpiredPreview],
  )

  const jobQuery = useQuery({
    queryKey: ['cloudflare-wizard-job', jobId],
    queryFn: () => fetchCloudflareWizardJob(jobId!),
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
      void queryClient.invalidateQueries({
        queryKey: ['section-list', 'cloudflare-accounts'],
      })
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'domains'] })
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'dns-records'] })
      void queryClient.invalidateQueries({ queryKey: ['cloudflare-dns-domains'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
    } else if (job.status === 'failed' && job.message) {
      if (credentialsReady && isPreviewNotFoundMessage(job.message)) {
        void handleExpiredPreview().catch((error) => {
          const message =
            error instanceof Error ? error.message : 'Failed to refresh preview'
          notify.error(message)
          setStep('credentials')
          setJobId(null)
        })
        return
      }

      notify.error(job.message)
      setStep('preview')
      setJobId(null)
    }
  }, [credentialsReady, handleExpiredPreview, jobQuery.data, queryClient])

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

  const handleImport = () => {
    if (!preview) {
      return
    }
    void startImport(preview.preview_id)
  }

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
            <div className="flex size-8 items-center justify-center rounded-md bg-[#f38020]/15 text-[#f38020]">
              <IconBrandCloudflare className="size-4" />
            </div>
            <div>
              <DialogTitle className="text-base">Add Cloudflare account</DialogTitle>
              <DialogDescription className="text-xs">
                Connect your API token, preview zones, registrar domains, and DNS,
                then import in the background.
              </DialogDescription>
            </div>
          </div>
          <StepIndicator step={step} />
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-hidden px-6 py-4">
          {step === 'credentials' && (
            <div className="space-y-4">
              <div className="grid gap-1.5">
                <Label htmlFor="cf-account-name">Account name</Label>
                <Input
                  id="cf-account-name"
                  value={accountName}
                  onChange={(event) => setAccountName(event.target.value)}
                  placeholder="e.g. Production Cloudflare"
                  autoFocus
                />
                <p className="text-[11px] text-muted-foreground">
                  A label for this account in SelfOS.
                </p>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={authMode === 'token' ? 'default' : 'outline'}
                  onClick={() => setAuthMode('token')}
                >
                  User API token
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={authMode === 'global_key' ? 'default' : 'outline'}
                  onClick={() => setAuthMode('global_key')}
                >
                  Global API key
                </Button>
              </div>

              {authMode === 'token' ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="cf-api-token">User API token</Label>
                  <Input
                    id="cf-api-token"
                    type="password"
                    value={apiToken}
                    onChange={(event) => setApiToken(event.target.value)}
                    placeholder="cfut_… (from My Profile → API Tokens)"
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        handleContinue()
                      }
                    }}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Create this under <strong>My Profile → API Tokens</strong>,
                    not Manage Account → Account API Tokens.{' '}
                    <ProviderTokenDocsLink docId="cloudflare-token" />
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="cf-cloudflare-email">Cloudflare login email</Label>
                    <Input
                      id="cf-cloudflare-email"
                      type="email"
                      value={cloudflareEmail}
                      onChange={(event) => setCloudflareEmail(event.target.value)}
                      placeholder="you@example.com"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="cf-global-api-key">Global API key</Label>
                    <Input
                      id="cf-global-api-key"
                      type="password"
                      value={globalApiKey}
                      onChange={(event) => setGlobalApiKey(event.target.value)}
                      placeholder="From My Profile → API Tokens → Global API Key"
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          handleContinue()
                        }
                      }}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Legacy full-access key. Use only if API tokens cannot read
                      DNS.{' '}
                      <ProviderTokenDocsLink
                        docId="cloudflare-global-key"
                        label="How to get the global key"
                      />
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 'fetching' && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <IconLoader2 className="size-8 animate-spin text-[#f38020]" />
              <div>
                <p className="text-sm font-medium">Fetching from Cloudflare…</p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Loading zones, registrar domains, and DNS records. This may take
                  a moment for accounts with many domains.
                </p>
              </div>
            </div>
          )}

          {step === 'preview' && preview && (
            <div className="flex min-h-0 flex-col gap-3">
              {preview.dns_auth_hint && (
                <Alert variant="destructive" className="border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100">
                  <IconAlertTriangle className="size-4 text-amber-600" />
                  <AlertTitle className="text-sm">DNS could not be fetched</AlertTitle>
                  <AlertDescription className="text-xs">
                    {preview.dns_auth_hint}
                  </AlertDescription>
                </Alert>
              )}
              {preview.registrar_auth_hint && (
                <Alert variant="destructive" className="border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100">
                  <IconAlertTriangle className="size-4 text-amber-600" />
                  <AlertTitle className="text-sm">Registrar domains could not be fetched</AlertTitle>
                  <AlertDescription className="text-xs">
                    {preview.registrar_auth_hint}
                  </AlertDescription>
                </Alert>
              )}

              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="text-xs font-medium">{preview.account_name}</div>
                {preview.cloudflare_account_label && (
                  <div className="text-[11px] text-muted-foreground">
                    Cloudflare: {preview.cloudflare_account_label}
                    {preview.cloudflare_account_id &&
                      ` · ${preview.cloudflare_account_id}`}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                <SummaryPill
                  label="Zones"
                  value={preview.summary.zone_count}
                />
                <SummaryPill
                  label="Registrar"
                  value={preview.summary.registrar_domain_count}
                />
                <SummaryPill
                  label="Domains to create"
                  value={preview.summary.domains_to_create}
                  tone="create"
                />
                <SummaryPill
                  label="DNS to create"
                  value={preview.summary.dns_to_create}
                  tone="create"
                />
                <SummaryPill
                  label="DNS errors"
                  value={preview.summary.zones_with_dns_errors}
                  tone={
                    preview.summary.zones_with_dns_errors > 0
                      ? 'warn'
                      : 'default'
                  }
                />
              </div>

              <Separator />

              <ScrollArea className="h-[min(42vh,360px)] pr-3">
                <div className="space-y-2">
                  {preview.zones.map((zone) => (
                    <ZonePreviewCard
                      key={zone.zone_id || `registrar:${zone.name}`}
                      zone={zone}
                    />
                  ))}
                </div>
              </ScrollArea>
            </div>
          )}

          {step === 'importing' && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <IconLoader2 className="size-8 animate-spin text-[#f38020]" />
              <div>
                <p className="text-sm font-medium">Importing in background…</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {jobQuery.data?.message ?? 'Creating account, domains, and DNS records.'}
                </p>
              </div>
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
              <div className="grid w-full max-w-sm grid-cols-2 gap-2 text-left">
                <SummaryPill
                  label="Domains created"
                  value={jobQuery.data.summary.domains_created}
                  tone="create"
                />
                <SummaryPill
                  label="DNS created"
                  value={jobQuery.data.summary.dns_created}
                  tone="create"
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t px-6 py-4">
          {step === 'credentials' && (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
              >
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

          {step === 'fetching' && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                previewMutation.reset()
                setStep('credentials')
              }}
            >
              Cancel
            </Button>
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
                onClick={handleImport}
                disabled={importing}
              >
                Import{' '}
                {preview.summary.domains_to_create > 0 ||
                preview.summary.dns_to_create > 0
                  ? `(${preview.summary.domains_to_create} domains, ${preview.summary.dns_to_create} DNS)`
                  : ''}
              </Button>
            </>
          )}

          {step === 'importing' && (
            <Button type="button" variant="ghost" disabled>
              Importing…
            </Button>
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