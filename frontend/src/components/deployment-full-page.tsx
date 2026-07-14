import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  IconEye,
  IconEyeOff,
  IconLoader2,
  IconRefresh,
  IconRocket,
} from '@tabler/icons-react'

import { BedrudVersionSelect } from '@/components/bedrud-version-select'
import { CloudflareAccountPickList } from '@/components/cloudflare-account-pick-card'
import { LinodeAccountPickList } from '@/components/linode-account-pick-card'
import { LinodeRegionSelect } from '@/components/linode-region-select'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useJobs } from '@/hooks/use-jobs'
import { useCloudflareDnsDomains } from '@/hooks/use-cloudflare-dns'
import { useLinodeInstanceLabels } from '@/hooks/use-linode-instance-labels'
import { buildDeployDefaults } from '@/lib/bedrud-deploy-defaults'
import { apiGet } from '@/lib/api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { findDeployApp } from '@/lib/deploy-apps'
import {
  appDomainPlaceholder,
  buildAppDomain,
  dnsHostPlaceholder,
  isApexDnsHost,
  resolveDeployDnsHost,
} from '@/lib/deploy-dns-host'
import {
  deployedAppServerLabels,
  formatTakenLabelsHint,
  isLinodeLabelTaken,
  suggestDeployLabelFromHost,
} from '@/lib/deploy-label'
import {
  fetchDeployedServices,
  startDeployment,
  type DeployAppId,
  type StartDeploymentInput,
} from '@/lib/deployment-api'
import { RelayDeployConfigForm } from '@/components/relay-deploy-config-form'
import { generateSecurePassword } from '@/lib/generate-password'
import {
  defaultRelayDeployConfig,
  relayEffectiveMailDomain,
  type RelayDeployConfig,
} from '@/lib/relay-deploy-config'
import {
  fetchLinodeCreateImages,
  fetchLinodeCreateRegions,
  fetchLinodeCreateSshKeys,
  fetchLinodeCreateTypes,
  LINODE_CREATE_CATALOG_STALE_MS,
  shouldRetryLinodeCreateCatalogQuery,
  formatPlanMonthly,
  formatPlanRam,
} from '@/lib/linode-create-api'
import { notify } from '@/lib/notifications'
import { OsBrandIcon } from '@/lib/os-brand-icon'
import { cn } from '@/lib/utils'

function FormSection({
  title,
  description,
  children,
  className,
}: {
  title: string
  description?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'space-y-4 rounded-xl border bg-card p-4 lg:p-5',
        className,
      )}
    >
      <div className="space-y-1">
        <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
        {description ? (
          <p className="text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  )
}

type DeploymentFullPageProps = {
  appId: DeployAppId
}

export function DeploymentFullPage({ appId }: DeploymentFullPageProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { refreshJobs } = useJobs()

  const selectedApp = findDeployApp(appId)!
  const selectedAppId = selectedApp.id

  const [linodeAccountId, setLinodeAccountId] = React.useState('')
  const [linodeAccountLabel, setLinodeAccountLabel] = React.useState('')
  const [cloudflareAccountId, setCloudflareAccountId] = React.useState('')
  const [region, setRegion] = React.useState('')
  const [image, setImage] = React.useState('')
  const [instanceType, setInstanceType] = React.useState('')
  const [label, setLabel] = React.useState(selectedApp.defaultLabel)
  const [rootPass, setRootPass] = React.useState('')
  const [rootPassVisible, setRootPassVisible] = React.useState(false)
  const [authorizedSshKeyIds, setAuthorizedSshKeyIds] = React.useState<number[]>(
    [],
  )
  const [useDomain, setUseDomain] = React.useState(false)
  const [domainId, setDomainId] = React.useState('')
  const [dnsHost, setDnsHost] = React.useState(selectedApp.defaultDnsHost)
  const [appDomain, setAppDomain] = React.useState('')
  const [acmeEmail, setAcmeEmail] = React.useState('')
  const [lang, setLang] = React.useState('en')
  const [relayConfig, setRelayConfig] = React.useState<RelayDeployConfig>(
    defaultRelayDeployConfig,
  )
  const [bedrudVersion, setBedrudVersion] = React.useState('')
  const [labelTouched, setLabelTouched] = React.useState(false)
  const [regionTouched, setRegionTouched] = React.useState(false)
  const [imageTouched, setImageTouched] = React.useState(false)
  const [planTouched, setPlanTouched] = React.useState(false)

  const isBedrud = selectedAppId === 'bedrud'
  const isRelay = selectedAppId === 'relay'

  const linodeAccountsQuery = useQuery({
    queryKey: ['section-list', 'linode-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/linode-accounts'),
    staleTime: 30_000,
  })

  const cloudflareAccountsQuery = useQuery({
    queryKey: ['section-list', 'cloudflare-accounts'],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>('/api/v1/cloudflare-accounts'),
    enabled: isBedrud || isRelay || useDomain,
    staleTime: 30_000,
  })

  const regionsQuery = useQuery({
    queryKey: ['linode-create-regions', linodeAccountId],
    queryFn: () => fetchLinodeCreateRegions(linodeAccountId),
    enabled: linodeAccountId.length > 0,
    staleTime: LINODE_CREATE_CATALOG_STALE_MS,
    retry: shouldRetryLinodeCreateCatalogQuery,
  })

  const imagesQuery = useQuery({
    queryKey: ['linode-create-images', linodeAccountId],
    queryFn: () => fetchLinodeCreateImages(linodeAccountId),
    enabled: linodeAccountId.length > 0,
    staleTime: 60_000,
  })

  const typesQuery = useQuery({
    queryKey: ['linode-create-types', linodeAccountId, region],
    queryFn: () => fetchLinodeCreateTypes(linodeAccountId, region),
    enabled: linodeAccountId.length > 0 && region.length > 0,
    staleTime: LINODE_CREATE_CATALOG_STALE_MS,
    retry: shouldRetryLinodeCreateCatalogQuery,
  })

  const sshKeysQuery = useQuery({
    queryKey: ['linode-create-ssh-keys', linodeAccountId],
    queryFn: () => fetchLinodeCreateSshKeys(linodeAccountId),
    enabled: linodeAccountId.length > 0,
    staleTime: 60_000,
  })

  const domainsQuery = useCloudflareDnsDomains()

  const linodeLabelsQuery = useLinodeInstanceLabels(
    linodeAccountId,
    linodeAccountId.length > 0,
  )

  const deployedServicesQuery = useQuery({
    queryKey: ['deployed-services'],
    queryFn: () => fetchDeployedServices(),
    staleTime: 30_000,
  })

  const takenLinodeLabels = linodeLabelsQuery.labels
  const deployedAppLabels = React.useMemo(
    () =>
      deployedAppServerLabels(deployedServicesQuery.data ?? [], selectedAppId),
    [deployedServicesQuery.data, selectedAppId],
  )
  const labelConflict = label.trim()
    ? isLinodeLabelTaken(label, takenLinodeLabels)
    : false
  const takenLabelsHint = formatTakenLabelsHint(takenLinodeLabels)

  const bedrudDomains = React.useMemo(() => {
    if (!cloudflareAccountId) {
      return []
    }
    return (domainsQuery.data ?? []).filter(
      (domain) => domain.cloudflare_account_id === cloudflareAccountId,
    )
  }, [cloudflareAccountId, domainsQuery.data])

  const madmailDomains = domainsQuery.data ?? []

  const availableDomains = isBedrud ? bedrudDomains : madmailDomains

  const selectedDomain = availableDomains.find((domain) => domain.id === domainId)

  React.useEffect(() => {
    setLabel(selectedApp.defaultLabel)
    setLabelTouched(false)
    setDnsHost(selectedApp.defaultDnsHost)
    setUseDomain(isBedrud)
    setDomainId('')
    setAppDomain('')
    setCloudflareAccountId('')
    setRelayConfig(defaultRelayDeployConfig())
    setBedrudVersion('')
  }, [
    appId,
    isBedrud,
    selectedApp.defaultDnsHost,
    selectedApp.defaultLabel,
  ])

  React.useEffect(() => {
    if (!linodeAccountId || labelTouched || linodeLabelsQuery.isLoading) {
      return
    }
    const suggested = suggestDeployLabelFromHost(
      selectedApp.defaultLabel,
      dnsHost,
      takenLinodeLabels,
    )
    setLabel(suggested)
  }, [
    dnsHost,
    labelTouched,
    linodeAccountId,
    linodeLabelsQuery.isLoading,
    selectedApp.defaultLabel,
    takenLinodeLabels,
  ])

  React.useEffect(() => {
    if (!selectedDomain) {
      return
    }
    setAppDomain(buildAppDomain(selectedDomain.name, dnsHost))
  }, [selectedDomain, dnsHost])

  const applyDefaultsMutation = useMutation({
    mutationFn: async ({
      accountId,
      accountLabel,
    }: {
      accountId: string
      accountLabel: string
    }) =>
      buildDeployDefaults(
        accountId,
        accountLabel,
        selectedApp.defaultLabel,
        takenLinodeLabels,
        selectedAppId,
      ),
    onSuccess: (config) => {
      if (!regionTouched) {
        setRegion(config.region)
      }
      if (!imageTouched) {
        setImage(config.image)
      }
      if (!planTouched) {
        setInstanceType(config.instanceType)
      }
      if (!labelTouched) {
        setLabel(config.label)
      }
      setRootPass(config.rootPass)
      setAuthorizedSshKeyIds(config.authorizedSshKeyIds)
    },
    onError: (error) => {
      notify.error(
        formatApiErrorMessage(error) ||
          'Failed to load Linode defaults for deployment.',
      )
    },
  })

  const handleLinodeAccountSelect = (
    accountId: string,
    account: Record<string, unknown>,
  ) => {
    const accountLabel = String(account.account_email ?? accountId)
    setLinodeAccountId(accountId)
    setLinodeAccountLabel(accountLabel)
    setLabelTouched(false)
    setRegionTouched(false)
    setImageTouched(false)
    setPlanTouched(false)
    setRegion('')
    setImage('')
    setInstanceType('')
    setRootPass('')
    setAuthorizedSshKeyIds([])
    applyDefaultsMutation.mutate({ accountId, accountLabel })
  }

  const handleCloudflareAccountSelect = (
    accountId: string,
    _account: Record<string, unknown>,
  ) => {
    setCloudflareAccountId(accountId)
    setDomainId('')
    setAppDomain('')
  }

  const handleGenerateRootPass = () => {
    setRootPass(generateSecurePassword())
  }

  const startMutation = useMutation({
    mutationFn: (input: StartDeploymentInput) => startDeployment(input),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ['section-list'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      void queryClient.invalidateQueries({ queryKey: ['deployment-jobs'] })
      void queryClient.invalidateQueries({ queryKey: ['deployed-services'] })
      refreshJobs()
      void navigate({
        to: '/deploy/jobs/$jobId',
        params: { jobId: response.job_id },
      })
    },
    onError: (error) => {
      notify.error(formatApiErrorMessage(error) || 'Failed to start deployment')
    },
  })

  const validateServerStep = () => {
    if (!linodeAccountId) {
      notify.error('Select a Linode account.')
      return false
    }
    if (!region || !image || !instanceType || !label.trim()) {
      notify.error('Complete all server fields.')
      return false
    }
    if (labelConflict) {
      notify.error(
        `Server label "${label.trim()}" is already used on this Linode account. Choose a unique label.`,
      )
      return false
    }
    if (!rootPass.trim() && authorizedSshKeyIds.length === 0) {
      notify.error('Set a root password or ensure SSH keys are available.')
      return false
    }
    return true
  }

  const validateDomainStep = () => {
    const needsAcme = !isRelay || (useDomain && !relayConfig.self_signed_tls)
    if (needsAcme && !acmeEmail.trim()) {
      notify.error('ACME / contact email is required.')
      return false
    }
    if (isBedrud && !cloudflareAccountId) {
      notify.error('Select a Cloudflare account for Bedrud.')
      return false
    }
    if (isBedrud && !bedrudVersion.trim()) {
      notify.error('Select a Bedrud version from GitHub releases.')
      return false
    }
    if (useDomain) {
      if (!domainId) {
        notify.error('Select a domain.')
        return false
      }
      if (!appDomain.trim()) {
        notify.error('Application hostname is required.')
        return false
      }
    }
    return true
  }

  const handleDeploy = () => {
    if (!validateServerStep() || !validateDomainStep()) {
      return
    }

    startMutation.mutate({
      app: selectedAppId,
      linode_account_id: linodeAccountId,
      region,
      instance_type: instanceType,
      label: label.trim(),
      image,
      root_pass: rootPass,
      authorized_ssh_key_ids: authorizedSshKeyIds,
      tags: [],
      use_domain: useDomain,
      domain_id: useDomain ? domainId : undefined,
      dns_host: useDomain
        ? resolveDeployDnsHost({
            dnsHost,
            appDomain,
            zoneName: selectedDomain?.name,
          })
        : undefined,
      app_domain: useDomain ? appDomain.trim() : undefined,
      acme_email: acmeEmail.trim() || 'admin@example.com',
      lang: selectedAppId === 'madmail' ? lang : undefined,
      bedrud_version: isBedrud ? bedrudVersion.trim() : undefined,
      relay_config: isRelay ? relayConfig : undefined,
    })
  }

  const relayMailDomain =
    isRelay && useDomain && appDomain.trim()
      ? relayEffectiveMailDomain(appDomain, relayConfig.self_signed_tls)
      : null

  const plans = (typesQuery.data ?? []).filter((plan) => !plan.deprecated)
  const images = (imagesQuery.data ?? []).filter((item) => !item.deprecated)
  const defaultsLoading = applyDefaultsMutation.isPending

  const handleRegionChange = (nextRegion: string) => {
    setRegionTouched(true)
    setRegion(nextRegion)
    if (!planTouched) {
      setInstanceType('')
    }
  }

  React.useEffect(() => {
    if (!region || planTouched || typesQuery.isLoading) {
      return
    }
    if (instanceType && plans.some((plan) => plan.id === instanceType)) {
      return
    }
    if (plans[0]) {
      setInstanceType(plans[0].id)
    }
  }, [instanceType, planTouched, plans, region, typesQuery.isLoading])

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <div className="shrink-0 border-b px-4 py-4 lg:px-6">
        <div className="space-y-1">
          <Link
            to="/deploy"
            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            ← Back to Deploy
          </Link>
          <h2 className="text-lg font-semibold tracking-tight">
            Deploy {selectedApp.label}
          </h2>
          <p className="text-sm text-muted-foreground">
            {selectedApp.description}
          </p>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-4 lg:px-6">
        <div className="grid gap-4 xl:grid-cols-2">
          <FormSection
            title="Server"
            description={`Linode account, region, plan, and credentials for ${selectedApp.label}.`}
          >
            <div className="space-y-2">
              <Label>Linode account</Label>
              <LinodeAccountPickList
                accounts={linodeAccountsQuery.data ?? []}
                selectedId={linodeAccountId}
                isLoading={linodeAccountsQuery.isLoading}
                emptyMessage="No Linode accounts yet. Add one from the Linode Accounts section first."
                onSelect={handleLinodeAccountSelect}
                className="max-h-[min(28vh,12rem)]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="deploy-region">Region</Label>
                <LinodeRegionSelect
                  id="deploy-region"
                  value={region}
                  onValueChange={handleRegionChange}
                  regions={regionsQuery.data ?? []}
                  disabled={!linodeAccountId || regionsQuery.isLoading}
                  placeholder={
                    regionsQuery.isLoading
                      ? 'Loading regions…'
                      : defaultsLoading
                        ? 'Applying defaults…'
                        : 'Select region'
                  }
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="deploy-image">OS</Label>
                <Select
                  value={image || undefined}
                  onValueChange={(value) => {
                    setImageTouched(true)
                    setImage(value)
                  }}
                  disabled={!linodeAccountId || imagesQuery.isLoading}
                >
                  <SelectTrigger id="deploy-image">
                    <SelectValue placeholder="Select distribution" />
                  </SelectTrigger>
                  <SelectContent>
                    {images.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        <OsBrandIcon
                          osName={item.label}
                          linodeImageId={item.id}
                          vendor={item.vendor}
                        />
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="deploy-plan">Plan</Label>
                <Select
                  value={instanceType || undefined}
                  onValueChange={(value) => {
                    setPlanTouched(true)
                    setInstanceType(value)
                  }}
                  disabled={!region || typesQuery.isLoading}
                >
                  <SelectTrigger id="deploy-plan">
                    <SelectValue placeholder="Select plan" />
                  </SelectTrigger>
                  <SelectContent>
                    {plans.map((plan) => (
                      <SelectItem key={plan.id} value={plan.id}>
                        {plan.label} · {formatPlanRam(plan.memory)} ·{' '}
                        {formatPlanMonthly(plan.price.monthly)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="deploy-label">Server label</Label>
                <Input
                  id="deploy-label"
                  value={label}
                  onChange={(event) => {
                    setLabelTouched(true)
                    setLabel(event.target.value)
                  }}
                  placeholder={selectedApp.defaultLabel}
                  aria-invalid={labelConflict}
                  className={labelConflict ? 'border-destructive' : undefined}
                />
                {labelConflict ? (
                  <p className="text-xs text-destructive">
                    This label is already used on your Linode account. Pick a
                    different name.
                  </p>
                ) : takenLabelsHint ? (
                  <p className="text-xs text-muted-foreground">
                    {takenLabelsHint}
                  </p>
                ) : null}
                {deployedAppLabels.length > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Deployed {selectedApp.label} instances:{' '}
                    {deployedAppLabels.join(', ')}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="deploy-root-pass">Root password</Label>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <Input
                    id="deploy-root-pass"
                    type={rootPassVisible ? 'text' : 'password'}
                    value={rootPass}
                    onChange={(event) => setRootPass(event.target.value)}
                    placeholder="Required unless SSH keys are configured"
                    autoComplete="new-password"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-0 right-0 size-9"
                    onClick={() => setRootPassVisible((current) => !current)}
                  >
                    {rootPassVisible ? (
                      <IconEyeOff className="size-4" />
                    ) : (
                      <IconEye className="size-4" />
                    )}
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0 gap-1.5"
                  onClick={handleGenerateRootPass}
                >
                  <IconRefresh className="size-4" />
                  Generate
                </Button>
              </div>
              {sshKeysQuery.data && authorizedSshKeyIds.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Your identity SSH key
                  {sshKeysQuery.data.default_key_label
                    ? ` (${sshKeysQuery.data.default_key_label})`
                    : ''}{' '}
                  will be authorized on the new Linode.
                </p>
              ) : null}
            </div>
          </FormSection>

          <FormSection
            title="Domain & TLS"
            description={
              isBedrud
                ? 'Bedrud requires a Cloudflare-managed domain.'
                : isRelay
                  ? 'Attach a domain for Let\'s Encrypt, or deploy IP-only (self-signed). Relay also needs www and mta-sts CNAME records.'
                  : 'Optionally attach a Cloudflare domain, or deploy with IP-only TLS.'
            }
          >
            {!isBedrud ? (
              <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
                <div>
                  <p className="text-sm font-medium">Attach Cloudflare domain</p>
                  <p className="text-xs text-muted-foreground">
                    Create an A record pointing to the new server.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={useDomain ? 'default' : 'outline'}
                  onClick={() => setUseDomain((current) => !current)}
                  style={
                    useDomain ? { backgroundColor: selectedApp.color } : undefined
                  }
                  className={useDomain ? 'hover:opacity-90' : undefined}
                >
                  {useDomain ? 'Yes' : 'No'}
                </Button>
              </div>
            ) : null}

            {isBedrud ? (
              <BedrudVersionSelect
                id="deploy-page-bedrud-version"
                value={bedrudVersion}
                onValueChange={setBedrudVersion}
              />
            ) : null}

            {isBedrud || useDomain ? (
              <>
                {isBedrud ? (
                  <div className="space-y-2">
                    <Label>Cloudflare account</Label>
                    <CloudflareAccountPickList
                      accounts={cloudflareAccountsQuery.data ?? []}
                      selectedId={cloudflareAccountId}
                      isLoading={cloudflareAccountsQuery.isLoading}
                      emptyMessage="No Cloudflare accounts yet. Add one from the Cloudflare Accounts section first."
                      onSelect={handleCloudflareAccountSelect}
                      className="max-h-[min(24vh,10rem)]"
                    />
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5 sm:col-span-2">
                    <Label>Domain</Label>
                    <Select
                      value={domainId || undefined}
                      onValueChange={setDomainId}
                      disabled={isBedrud && !cloudflareAccountId}
                    >
                      <SelectTrigger>
                        <SelectValue
                          placeholder={
                            isBedrud && !cloudflareAccountId
                              ? 'Select a Cloudflare account first'
                              : 'Select domain'
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {availableDomains.map((domain) => (
                          <SelectItem key={domain.id} value={domain.id}>
                            {domain.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="deploy-page-dns-host">DNS host</Label>
                    <Input
                      id="deploy-page-dns-host"
                      value={dnsHost}
                      onChange={(event) => setDnsHost(event.target.value)}
                      placeholder={dnsHostPlaceholder(selectedApp.defaultDnsHost)}
                      autoComplete="off"
                    />
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      {isApexDnsHost(dnsHost)
                        ? selectedDomain
                          ? `Root domain — installs on ${selectedDomain.name} (not a subdomain).`
                          : 'Root domain — leave empty (or @) to install on the zone apex, not a subdomain.'
                        : 'Subdomain label only (e.g. meet). Clear the field for the root domain.'}
                    </p>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="deploy-page-app-domain">App hostname</Label>
                    <Input
                      id="deploy-page-app-domain"
                      value={appDomain}
                      onChange={(event) => setAppDomain(event.target.value)}
                      placeholder={appDomainPlaceholder(
                        selectedDomain?.name || 'example.com',
                        selectedApp.defaultDnsHost,
                      )}
                    />
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs leading-relaxed text-muted-foreground">
                Without a domain, {selectedApp.label} installs with your
                server&apos;s public IP
                {isRelay
                  ? ' and self-signed TLS (addresses like user@[IP]).'
                  : " and a Let's Encrypt IP certificate."}
              </p>
            )}

            {isRelay && relayMailDomain ? (
              <p className="text-xs text-muted-foreground">
                DNS A record target:{' '}
                <span className="font-mono text-foreground">{relayMailDomain}</span>
              </p>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              {(!isRelay || !useDomain || !relayConfig.self_signed_tls) && (
                <div className="grid gap-1.5">
                  <Label htmlFor="deploy-page-acme-email">ACME / contact email</Label>
                  <Input
                    id="deploy-page-acme-email"
                    type="email"
                    value={acmeEmail}
                    onChange={(event) => setAcmeEmail(event.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
              )}

              {selectedAppId === 'madmail' ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="deploy-page-lang">Language</Label>
                  <Select value={lang} onValueChange={setLang}>
                    <SelectTrigger id="deploy-page-lang">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en">English</SelectItem>
                      <SelectItem value="de">German</SelectItem>
                      <SelectItem value="fr">French</SelectItem>
                      <SelectItem value="es">Spanish</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>
          </FormSection>

          {isRelay ? (
            <FormSection
              title="Relay configuration"
              description="chatmail.ini settings applied before cmdeploy run on the server."
              className="xl:col-span-2"
            >
              <RelayDeployConfigForm
                config={relayConfig}
                onChange={setRelayConfig}
                useDomain={useDomain}
                appDomain={appDomain}
                accentColor={selectedApp.color}
                idPrefix="deploy-page-relay"
              />
            </FormSection>
          ) : null}
        </div>
      </div>

      <div className="shrink-0 border-t bg-background px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge
              variant="outline"
              style={{
                borderColor: `${selectedApp.color}44`,
                backgroundColor: `${selectedApp.color}14`,
                color: selectedApp.color,
              }}
            >
              {selectedApp.label}
            </Badge>
            {linodeAccountLabel ? <span>{linodeAccountLabel}</span> : null}
            {useDomain && (relayMailDomain ?? appDomain) ? (
              <>
                <span>·</span>
                <span>{relayMailDomain ?? appDomain}</span>
              </>
            ) : null}
          </div>

          <Button
            type="button"
            onClick={handleDeploy}
            disabled={startMutation.isPending || defaultsLoading}
            className="ml-auto gap-1.5 hover:opacity-90"
            style={{ backgroundColor: selectedApp.color }}
          >
            {startMutation.isPending ? (
              <IconLoader2 className="size-4 animate-spin" />
            ) : (
              <IconRocket className="size-4" />
            )}
            Deploy {selectedApp.label}
          </Button>
        </div>
      </div>
    </div>
  )
}