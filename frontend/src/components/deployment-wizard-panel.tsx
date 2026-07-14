import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconBolt,
  IconLoader2,
  IconMail,
  IconMailForward,
  IconRocket,
  IconSettings,
  IconVideo,
  type Icon,
} from '@tabler/icons-react'

import {
  BedrudVersionSelect,
  formatBedrudReleaseLabel,
  useBedrudReleases,
} from '@/components/bedrud-version-select'
import { CloudflareAccountPickList } from '@/components/cloudflare-account-pick-card'
import { LinodeAccountPickList } from '@/components/linode-account-pick-card'
import {
  LinodeCreateServerPanel,
  type LinodeDeployConfig,
} from '@/components/linode-create-server-panel'
import { QuickCreateDialogHeader } from '@/components/quick-create-dialog-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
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
import { RelayDeployConfigForm } from '@/components/relay-deploy-config-form'
import { buildDeployDefaults } from '@/lib/bedrud-deploy-defaults'
import {
  defaultRelayDeployConfig,
  relayConfigReviewLabel,
  relayEffectiveMailDomain,
  type RelayDeployConfig,
} from '@/lib/relay-deploy-config'
import {
  appDomainPlaceholder,
  buildAppDomain,
  dnsHostPlaceholder,
  isApexDnsHost,
  resolveDeployDnsHost,
} from '@/lib/deploy-dns-host'
import { isLinodeLabelTaken, suggestUniqueDeployLabel } from '@/lib/deploy-label'
import { apiGet } from '@/lib/api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import {
  startDeployment,
  type DeployAppId,
  type StartDeploymentInput,
} from '@/lib/deployment-api'
import { entityIdFrom } from '@/lib/entity-id'
import {
  linodeCreateDialogClassName,
  type LinodeCreateFormStepId,
} from '@/lib/linode-create-dialog-size'
import { linodeBrandColor } from '@/lib/linode-brand'
import { notify } from '@/lib/notifications'
import { cn } from '@/lib/utils'

export type DeploymentView =
  | 'picker'
  | 'app-mode'
  | 'accounts'
  | 'linode-account'
  | 'domain-setup'
  | 'server-config'
  | 'domain-settings'
  | 'review'

type DeployMode = 'fast' | 'manual'

type DeployAppOption = {
  id: DeployAppId
  label: string
  description: string
  icon: Icon
  accentClass: string
  color: string
  defaultLabel: string
  defaultDnsHost: string
}

const deployApps: DeployAppOption[] = [
  {
    id: 'madmail',
    label: 'Madmail',
    description: 'Chatmail server for Delta Chat — native binary install.',
    icon: IconMail,
    accentClass: 'group-hover:text-violet-500/20',
    color: '#7c3aed',
    defaultLabel: 'madmail',
    defaultDnsHost: 'mail',
  },
  {
    id: 'bedrud',
    label: 'Bedrud',
    description: 'Self-hosted video meetings — native binary, no Docker.',
    icon: IconVideo,
    accentClass: 'group-hover:text-blue-500/20',
    color: '#2563eb',
    defaultLabel: 'bedrud',
    defaultDnsHost: 'meet',
  },
  {
    id: 'relay',
    label: 'Chatmail Relay',
    description:
      'Official chatmail relay — cmdeploy on Debian 12 with Postfix, Dovecot, and Nginx.',
    icon: IconMailForward,
    accentClass: 'group-hover:text-emerald-500/20',
    color: '#059669',
    defaultLabel: 'relay',
    defaultDnsHost: 'chat',
  },
]

const PICK_CARD_WIDTH = 225
const PICK_CARD_HEIGHT = 180

export type DeploymentWizardVariant = 'dialog' | 'page'

export type DeploymentWizardPanelProps = {
  active: boolean
  onBackToParent?: () => void
  parentBackLabel?: string
  onDeployed?: () => void
  onViewChange?: (
    view: DeploymentView,
    linodeCreateStepId?: LinodeCreateFormStepId,
  ) => void
  variant?: DeploymentWizardVariant
}

function wrapDeploymentWizardContent(
  variant: DeploymentWizardVariant,
  view: DeploymentView,
  content: React.ReactNode,
  options?: { wide?: boolean },
): React.ReactNode {
  if (variant === 'dialog' || view === 'picker') {
    return content
  }

  return (
    <div
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-xl border bg-card',
        options?.wide ? 'max-w-4xl' : 'max-w-2xl',
      )}
    >
      {content}
    </div>
  )
}

export function deploymentWizardDialogClassName(
  view: DeploymentView,
  linodeCreateStepId?: LinodeCreateFormStepId,
): string {
  const isWizardPanel = view === 'server-config'
  const dialogWide =
    view === 'picker' ||
    view === 'app-mode' ||
    view === 'accounts' ||
    view === 'linode-account' ||
    view === 'domain-setup' ||
    view === 'domain-settings'

  if (view === 'server-config') {
    return linodeCreateDialogClassName(linodeCreateStepId)
  }
  if (isWizardPanel) {
    return 'max-h-[min(90vh,45em)] flex-col sm:max-w-[min(92vw,52em)]'
  }
  if (view === 'linode-account' || view === 'accounts') {
    return 'flex max-h-[min(90vh,48em)] flex-col sm:max-w-[34em]'
  }
  if (view === 'review' || view === 'domain-settings' || view === 'domain-setup') {
    return 'flex max-h-[min(90vh,48em)] flex-col sm:max-w-[min(92vw,36em)]'
  }
  if (dialogWide) {
    return 'flex flex-col sm:max-w-[34em]'
  }
  return 'flex flex-col sm:max-w-[34em]'
}

function BedrudModeCard({
  label,
  description,
  icon: Icon,
  accentClass,
  color,
  onSelect,
}: {
  label: string
  description: string
  icon: Icon
  accentClass: string
  color: string
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'group relative flex min-h-[8.4em] w-full flex-none flex-col justify-end overflow-hidden rounded-[1.25em] border bg-card px-[1.25em] pb-[1.25em] text-left shadow-xs transition-all',
        'hover:border-primary/30 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
      />
      <Icon
        aria-hidden
        className={cn(
          'pointer-events-none absolute -right-[1.1em] -bottom-[1.1em] h-[8.25em] w-[8.25em] text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]',
          accentClass,
        )}
        stroke={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 space-y-1">
        <span className="font-medium tracking-tight" style={{ color }}>
          {label}
        </span>
        <p className="text-[0.72em] leading-snug text-muted-foreground">
          {description}
        </p>
      </div>
    </button>
  )
}

function DeployAppCard({
  label,
  description,
  icon: Icon,
  accentClass,
  color,
  onSelect,
}: {
  label: string
  description: string
  icon: Icon
  accentClass: string
  color: string
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      style={{
        width: PICK_CARD_WIDTH,
        height: PICK_CARD_HEIGHT,
        maxWidth: '100%',
        flex: 'none',
      }}
      className={cn(
        'group relative flex h-[180px] w-[225px] max-w-full flex-none flex-col justify-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 text-left shadow-xs transition-all',
        'hover:border-primary/30 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
      />
      <Icon
        aria-hidden
        className={cn(
          'pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]',
          accentClass,
        )}
        stroke={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 space-y-1">
        <span className="text-base font-medium tracking-tight" style={{ color }}>
          {label}
        </span>
        <p className="text-[0.72em] leading-snug text-muted-foreground">
          {description}
        </p>
      </div>
    </button>
  )
}

function SummaryRow({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-1 border-b border-border/50 py-2.5 text-sm last:border-b-0 sm:grid-cols-[7.5rem_1fr] sm:gap-3">
      <span className="text-muted-foreground">{label}</span>
      <div className="min-w-0 font-medium">{children}</div>
    </div>
  )
}

export function DeploymentWizardPanel({
  active,
  onBackToParent,
  parentBackLabel,
  onDeployed,
  onViewChange,
  variant = 'dialog',
}: DeploymentWizardPanelProps) {
  const queryClient = useQueryClient()
  const [view, setView] = React.useState<DeploymentView>('picker')
  const [selectedApp, setSelectedApp] = React.useState<DeployAppOption | null>(
    null,
  )
  const [linodeAccountId, setLinodeAccountId] = React.useState('')
  const [linodeAccountLabel, setLinodeAccountLabel] = React.useState('')
  const [cloudflareAccountId, setCloudflareAccountId] = React.useState('')
  const [cloudflareAccountLabel, setCloudflareAccountLabel] = React.useState('')
  const [serverConfig, setServerConfig] = React.useState<LinodeDeployConfig | null>(
    null,
  )
  const [linodeCreateStepId, setLinodeCreateStepId] = React.useState<
    LinodeCreateFormStepId | undefined
  >(undefined)
  const [useDomain, setUseDomain] = React.useState(false)
  const [domainId, setDomainId] = React.useState('')
  const [dnsHost, setDnsHost] = React.useState('')
  const [appDomain, setAppDomain] = React.useState('')
  const [acmeEmail, setAcmeEmail] = React.useState('')
  const [lang, setLang] = React.useState('en')
  const [relayConfig, setRelayConfig] = React.useState<RelayDeployConfig>(
    defaultRelayDeployConfig,
  )
  const [bedrudVersion, setBedrudVersion] = React.useState('')
  const [deployMode, setDeployMode] = React.useState<DeployMode | null>(null)

  const { setSheetOpen: setJobsSheetOpen, refreshJobs } = useJobs()
  const domainsQuery = useCloudflareDnsDomains()
  const linodeLabelsQuery = useLinodeInstanceLabels(
    linodeAccountId,
    linodeAccountId.length > 0,
  )
  const takenLinodeLabels = linodeLabelsQuery.labels
  const selectedDomain = (domainsQuery.data ?? []).find(
    (domain) => domain.id === domainId,
  )

  const reset = React.useCallback(() => {
    setView('picker')
    setSelectedApp(null)
    setLinodeAccountId('')
    setLinodeAccountLabel('')
    setCloudflareAccountId('')
    setCloudflareAccountLabel('')
    setServerConfig(null)
    setLinodeCreateStepId(undefined)
    setUseDomain(false)
    setDomainId('')
    setDnsHost('')
    setAppDomain('')
    setAcmeEmail('')
    setLang('en')
    setRelayConfig(defaultRelayDeployConfig())
    setBedrudVersion('')
    setDeployMode(null)
  }, [])

  React.useEffect(() => {
    if (!active) {
      reset()
    }
  }, [active, reset])

  React.useEffect(() => {
    onViewChange?.(view, linodeCreateStepId)
  }, [view, linodeCreateStepId, onViewChange])

  React.useEffect(() => {
    if (!selectedDomain) {
      return
    }
    setAppDomain(buildAppDomain(selectedDomain.name, dnsHost))
  }, [selectedDomain, dnsHost])

  const isBedrud = selectedApp?.id === 'bedrud'
  const isMadmail = selectedApp?.id === 'madmail'
  const isRelay = selectedApp?.id === 'relay'
  const isChatmailDeploy = isMadmail || isRelay
  const isFastDeploy = deployMode === 'fast'
  const isManualDeploy = deployMode === 'manual'
  const usesGuidedDeploy = isBedrud || isChatmailDeploy

  const bedrudReleasesQuery = useBedrudReleases(
    Boolean(active && isBedrud && (view === 'domain-setup' || view === 'review')),
  )
  const selectedBedrudRelease = (bedrudReleasesQuery.data?.releases ?? []).find(
    (release) => release.tag === bedrudVersion,
  )

  const linodeAccountsQuery = useQuery({
    queryKey: ['section-list', 'linode-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/linode-accounts'),
    enabled:
      active && (view === 'linode-account' || view === 'accounts'),
    staleTime: 30_000,
  })

  const cloudflareAccountsQuery = useQuery({
    queryKey: ['section-list', 'cloudflare-accounts'],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>('/api/v1/cloudflare-accounts'),
    enabled:
      active &&
      usesGuidedDeploy &&
      view === 'accounts' &&
      (isBedrud || isFastDeploy),
    staleTime: 30_000,
  })

  const deployDefaultsMutation = useMutation({
    mutationFn: () => {
      if (!selectedApp) {
        throw new Error('No application selected.')
      }
      return buildDeployDefaults(
        linodeAccountId,
        linodeAccountLabel,
        selectedApp.defaultLabel,
        takenLinodeLabels,
        selectedApp.id,
      )
    },
    onSuccess: (config) => {
      setServerConfig(config)
      setUseDomain(true)
      setView('domain-setup')
    },
    onError: (error) => {
      notify.error(
        formatApiErrorMessage(error) ||
          'Failed to load Linode defaults for deployment.',
      )
    },
  })

  const accountDomains = React.useMemo(() => {
    if (!cloudflareAccountId) {
      return []
    }
    return (domainsQuery.data ?? []).filter(
      (domain) => domain.cloudflare_account_id === cloudflareAccountId,
    )
  }, [cloudflareAccountId, domainsQuery.data])

  const startMutation = useMutation({
    mutationFn: (input: StartDeploymentInput) => startDeployment(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['section-list'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      refreshJobs()
      reset()
      onDeployed?.()
      setJobsSheetOpen(true)
      notify.info('Deployment started — track progress in Jobs')
    },
    onError: (error) => {
      notify.error(formatApiErrorMessage(error) || 'Failed to start deployment')
    },
  })

  const handleAppSelect = (app: DeployAppOption) => {
    setSelectedApp(app)
    setDnsHost(app.defaultDnsHost)
    setDeployMode(null)
    setView('app-mode')
  }

  const handleDeployModeSelect = (mode: DeployMode) => {
    setDeployMode(mode)
    if (mode === 'fast' || isBedrud) {
      setView('accounts')
      return
    }
    setView('linode-account')
  }

  const handleAccountsContinue = () => {
    if (!linodeAccountId || !cloudflareAccountId) {
      notify.error('Select both Linode and Cloudflare accounts.')
      return
    }
    if (isFastDeploy) {
      deployDefaultsMutation.mutate()
      return
    }
    setUseDomain(true)
    setView('server-config')
  }

  const selectLinodeAccount = (account: Record<string, unknown>) => {
    const id = entityIdFrom(account.id)
    if (!id) {
      return
    }
    setLinodeAccountId(id)
    setLinodeAccountLabel(String(account.account_email ?? id))
  }

  const selectCloudflareAccount = (account: Record<string, unknown>) => {
    const id = entityIdFrom(account.id)
    if (!id) {
      return
    }
    setCloudflareAccountId(id)
    setCloudflareAccountLabel(String(account.account_email ?? id))
    setDomainId('')
    setAppDomain('')
  }

  const handleLinodeAccountContinue = () => {
    if (!linodeAccountId) {
      return
    }
    setView('server-config')
  }

  const handleServerConfigured = (config: LinodeDeployConfig) => {
    setServerConfig(config)
    if (isManualDeploy && isBedrud) {
      setUseDomain(true)
      setView('domain-setup')
      return
    }
    setView('domain-settings')
  }

  const relayNeedsAcme =
    !isRelay || (useDomain && !relayConfig.self_signed_tls)

  const handleDomainSetupContinue = () => {
    if (!cloudflareAccountId) {
      notify.error('Select a Cloudflare account to manage DNS.')
      return
    }
    if (!domainId) {
      notify.error('Select a domain from your Cloudflare account.')
      return
    }
    if (!appDomain.trim()) {
      notify.error('Application hostname is required.')
      return
    }
    if (isBedrud && !bedrudVersion.trim()) {
      notify.error('Select a Bedrud version from GitHub releases.')
      return
    }
    if (relayNeedsAcme && !acmeEmail.trim()) {
      notify.error('ACME contact email is required.')
      return
    }
    setView('review')
  }

  const handleDomainContinue = () => {
    if (relayNeedsAcme && !acmeEmail.trim()) {
      notify.error('ACME contact email is required.')
      return
    }
    if (useDomain) {
      if (!domainId) {
        notify.error('Select a Cloudflare domain.')
        return
      }
      if (!appDomain.trim()) {
        notify.error('Application hostname is required.')
        return
      }
    }
    setView('review')
  }

  const handleDeploy = () => {
    if (!selectedApp || !serverConfig) {
      return
    }
    if (isLinodeLabelTaken(serverConfig.label, takenLinodeLabels)) {
      notify.error(
        `Server label "${serverConfig.label}" is already used on this Linode account. Choose a unique label.`,
      )
      return
    }

    if (isBedrud && !bedrudVersion.trim()) {
      notify.error('Select a Bedrud version from GitHub releases.')
      return
    }

    startMutation.mutate({
      app: selectedApp.id,
      linode_account_id: serverConfig.accountId,
      region: serverConfig.region,
      instance_type: serverConfig.instanceType,
      label: serverConfig.label,
      image: serverConfig.image,
      root_pass: serverConfig.rootPass,
      authorized_ssh_key_ids: serverConfig.authorizedSshKeyIds,
      tags: serverConfig.tags,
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
      lang: isMadmail ? lang : undefined,
      bedrud_version: isBedrud ? bedrudVersion.trim() : undefined,
      relay_config: isRelay ? relayConfig : undefined,
    })
  }

  const selectedAppColor = selectedApp?.color ?? '#6366f1'

  if (view === 'server-config' && selectedApp && isManualDeploy) {
    return wrapDeploymentWizardContent(
      variant,
      view,
      <LinodeCreateServerPanel
        active={active && view === 'server-config'}
        accountId={linodeAccountId}
        initialAccountLabel={linodeAccountLabel}
        initialLabel={suggestUniqueDeployLabel(
          selectedApp.defaultLabel,
          takenLinodeLabels,
        )}
        takenLabels={takenLinodeLabels}
        deploymentMode
        onBack={() =>
          setView(isBedrud ? 'accounts' : 'linode-account')
        }
        onConfigured={handleServerConfigured}
        onStepChange={setLinodeCreateStepId}
      />,
      { wide: true },
    )
  }

  if (view === 'app-mode' && selectedApp) {
    return wrapDeploymentWizardContent(
      variant,
      view,
      <>
        <QuickCreateDialogHeader
          title={selectedApp.label}
          description="Fast deploy with defaults or manual step-by-step setup."
          onBack={() => setView('picker')}
          backLabel="Deploy"
          icon={
            <div
              className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
              style={{
                backgroundColor: `${selectedApp.color}22`,
                color: selectedApp.color,
              }}
            >
              <selectedApp.icon className="size-[1.1em]" />
            </div>
          }
        />
        <div className="px-[1.5em] py-[1.25em]">
          <div className="grid gap-[1em] sm:grid-cols-2">
            <BedrudModeCard
              label="Fast"
              description="Select Linode and Cloudflare accounts, then pick your domain."
              icon={IconBolt}
              accentClass="group-hover:text-blue-500/20"
              color={selectedApp.color}
              onSelect={() => handleDeployModeSelect('fast')}
            />
            <BedrudModeCard
              label="Manual"
              description={
                isChatmailDeploy
                  ? 'Pick a Linode account, configure the server, then set up DNS step by step.'
                  : 'Choose accounts, configure the Linode, then set up DNS step by step.'
              }
              icon={IconSettings}
              accentClass="group-hover:text-blue-500/12"
              color={selectedApp.color}
              onSelect={() => handleDeployModeSelect('manual')}
            />
          </div>
        </div>
      </>,
    )
  }

  if (
    view === 'accounts' &&
    selectedApp &&
    usesGuidedDeploy &&
    (isBedrud || isFastDeploy)
  ) {
    const accountsReady = Boolean(linodeAccountId && cloudflareAccountId)

    return wrapDeploymentWizardContent(
      variant,
      view,
      <>
        <QuickCreateDialogHeader
          title="Accounts"
          description="Choose your Linode server account and Cloudflare domain manager."
          onBack={() => setView('app-mode')}
          backLabel={selectedApp.label}
          icon={
            <div
              className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
              style={{
                backgroundColor: `${selectedApp.color}22`,
                color: selectedApp.color,
              }}
            >
              <selectedApp.icon className="size-[1.1em]" />
            </div>
          }
        />
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-[1.5em] py-[1.25em]">
          <div className="space-y-2">
            <div>
              <p className="text-sm font-medium">Server account</p>
              <p className="text-xs text-muted-foreground">
                Linode account used to provision the new server.
              </p>
            </div>
            <LinodeAccountPickList
              accounts={linodeAccountsQuery.data ?? []}
              selectedId={linodeAccountId}
              isLoading={linodeAccountsQuery.isLoading}
              emptyMessage="No Linode accounts yet. Add one from the Linode Accounts section first."
              onSelect={(_id, account) => selectLinodeAccount(account)}
            />
          </div>
          <div className="space-y-2">
            <div>
              <p className="text-sm font-medium">Domain manager</p>
              <p className="text-xs text-muted-foreground">
                Cloudflare account that manages DNS for {selectedApp.label}.
              </p>
            </div>
            <CloudflareAccountPickList
              accounts={cloudflareAccountsQuery.data ?? []}
              selectedId={cloudflareAccountId}
              isLoading={cloudflareAccountsQuery.isLoading}
              emptyMessage="No Cloudflare accounts yet. Add one from the Cloudflare Accounts section first."
              onSelect={(_id, account) => selectCloudflareAccount(account)}
            />
          </div>
        </div>
        <DialogFooter className="border-t border-border/60 px-[1.5em] py-[1em]">
          <Button type="button" variant="ghost" onClick={() => setView('app-mode')}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!accountsReady || deployDefaultsMutation.isPending}
            onClick={handleAccountsContinue}
            style={{ backgroundColor: selectedAppColor }}
            className="gap-1.5 hover:opacity-90"
          >
            {isFastDeploy && deployDefaultsMutation.isPending ? (
              <IconLoader2 className="size-4 animate-spin" />
            ) : null}
            Continue
          </Button>
        </DialogFooter>
      </>,
    )
  }

  if (view === 'linode-account') {
    const linodeAccountBackView = usesGuidedDeploy ? 'app-mode' : 'picker'
    const linodeAccountBackLabel = usesGuidedDeploy
      ? (selectedApp?.label ?? 'Deploy')
      : 'Deploy'

    return wrapDeploymentWizardContent(
      variant,
      view,
      <>
        <QuickCreateDialogHeader
          title="Linode account"
          description="Choose which account to deploy on."
          onBack={() => setView(linodeAccountBackView)}
          backLabel={linodeAccountBackLabel}
          icon={
            selectedApp ? (
              <div
                className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
                style={{
                  backgroundColor: `${selectedApp.color}22`,
                  color: selectedApp.color,
                }}
              >
                <selectedApp.icon className="size-[1.1em]" />
              </div>
            ) : undefined
          }
        />
        <div className="min-h-0 flex-1 overflow-y-auto px-[1.5em] py-[1.25em]">
          <LinodeAccountPickList
            accounts={linodeAccountsQuery.data ?? []}
            selectedId={linodeAccountId}
            isLoading={linodeAccountsQuery.isLoading}
            emptyMessage="No Linode accounts yet. Add one from the Linode Accounts section first."
            onSelect={(_id, account) => selectLinodeAccount(account)}
          />
        </div>
        <DialogFooter className="border-t border-border/60 px-[1.5em] py-[1em]">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setView(linodeAccountBackView)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!linodeAccountId}
            onClick={handleLinodeAccountContinue}
            style={{ backgroundColor: linodeBrandColor }}
            className="hover:opacity-90"
          >
            Continue
          </Button>
        </DialogFooter>
      </>,
    )
  }

  if (
    view === 'domain-setup' &&
    selectedApp &&
    (isBedrud || (isChatmailDeploy && isFastDeploy))
  ) {
    const needsAcme = !isRelay || !relayConfig.self_signed_tls
    const domainReady =
      Boolean(cloudflareAccountId && domainId && appDomain.trim()) &&
      (!needsAcme || Boolean(acmeEmail.trim())) &&
      (!isBedrud || Boolean(bedrudVersion.trim()))

    return wrapDeploymentWizardContent(
      variant,
      view,
      <>
        <QuickCreateDialogHeader
          title={isRelay ? 'Domain & relay' : isBedrud ? 'Domain & version' : 'Domain'}
          description={
            isRelay
              ? `DNS and chatmail.ini settings for ${cloudflareAccountLabel || 'your Cloudflare account'}.`
              : isBedrud
                ? `Pick a Bedrud release and configure DNS for ${cloudflareAccountLabel || 'your Cloudflare account'}.`
                : `Configure DNS for ${cloudflareAccountLabel || 'your Cloudflare account'}.`
          }
          onBack={() =>
            setView(isManualDeploy && isBedrud ? 'server-config' : 'accounts')
          }
          backLabel={isManualDeploy && isBedrud ? 'Server' : 'Accounts'}
          icon={
            <div
              className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
              style={{
                backgroundColor: `${selectedApp.color}22`,
                color: selectedApp.color,
              }}
            >
              <selectedApp.icon className="size-[1.1em]" />
            </div>
          }
        />
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-[1.5em] py-[1.25em]">
          <div className="rounded-lg border bg-muted/10 px-3 py-2.5 text-xs text-muted-foreground">
            DNS records will be created in{' '}
            <span className="font-medium text-foreground">
              {cloudflareAccountLabel}
            </span>
            .
          </div>

          {isBedrud ? (
            <div className="space-y-3 rounded-lg border bg-muted/10 p-3">
              <BedrudVersionSelect
                id="deploy-wizard-bedrud-version"
                value={bedrudVersion}
                onValueChange={setBedrudVersion}
                contentClassName="z-[250]"
              />
            </div>
          ) : null}

          <div className="space-y-3 rounded-lg border bg-muted/10 p-3">
            <div className="grid gap-1.5">
              <Label>Domain</Label>
              <Select
                value={domainId}
                onValueChange={setDomainId}
                disabled={!cloudflareAccountId}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      cloudflareAccountId
                        ? 'Select domain'
                        : 'Select a Cloudflare account first'
                    }
                  />
                </SelectTrigger>
                <SelectContent className="z-[250]">
                  {accountDomains.map((domain) => (
                    <SelectItem key={domain.id} value={domain.id}>
                      {domain.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {cloudflareAccountId && accountDomains.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No domains linked to this Cloudflare account yet. Add one from
                  Domains first.
                </p>
              ) : null}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="deploy-dns-host">DNS host</Label>
              <Input
                id="deploy-dns-host"
                value={dnsHost}
                onChange={(event) => setDnsHost(event.target.value)}
                placeholder={dnsHostPlaceholder(selectedApp.defaultDnsHost)}
                autoComplete="off"
              />
              <p className="text-[11px] leading-snug text-muted-foreground">
                {isApexDnsHost(dnsHost)
                  ? selectedDomain
                    ? `Root domain — installs on ${selectedDomain.name} (not a subdomain).`
                    : 'Root domain — leave empty (or @) for the zone apex, not a subdomain.'
                  : 'Subdomain label only (e.g. meet). Clear the field for the root domain.'}
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="deploy-app-domain">Application hostname</Label>
              <Input
                id="deploy-app-domain"
                value={appDomain}
                onChange={(event) => setAppDomain(event.target.value)}
                placeholder={appDomainPlaceholder(
                  selectedDomain?.name || 'example.com',
                  selectedApp.defaultDnsHost,
                )}
              />
            </div>
            {(!isRelay || !relayConfig.self_signed_tls) && (
              <div className="grid gap-1.5">
                <Label htmlFor="deploy-acme-email">ACME / contact email</Label>
                <Input
                  id="deploy-acme-email"
                  type="email"
                  value={acmeEmail}
                  onChange={(event) => setAcmeEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            )}
            {isMadmail ? (
              <div className="grid gap-1.5">
                <Label htmlFor="deploy-lang">Language</Label>
                <Select value={lang} onValueChange={setLang}>
                  <SelectTrigger id="deploy-lang">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[250]">
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="de">German</SelectItem>
                    <SelectItem value="fr">French</SelectItem>
                    <SelectItem value="es">Spanish</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {isRelay ? (
              <RelayDeployConfigForm
                config={relayConfig}
                onChange={setRelayConfig}
                useDomain
                appDomain={appDomain}
                accentColor={selectedApp.color}
                idPrefix="wizard-relay-fast"
                variant="embedded"
              />
            ) : null}
          </div>
        </div>
        <DialogFooter className="border-t px-[1.5em] py-[1em]">
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              setView(isManualDeploy && isBedrud ? 'server-config' : 'accounts')
            }
          >
            Back
          </Button>
          <Button
            type="button"
            disabled={!domainReady}
            onClick={handleDomainSetupContinue}
            style={{ backgroundColor: selectedAppColor }}
            className="hover:opacity-90"
          >
            Continue
          </Button>
        </DialogFooter>
      </>,
    )
  }

  if (view === 'domain-settings' && selectedApp && isChatmailDeploy && isManualDeploy) {
    return wrapDeploymentWizardContent(
      variant,
      view,
      <>
        <QuickCreateDialogHeader
          title={isRelay ? 'Domain & relay' : 'Domain & TLS'}
          description={
            isRelay
              ? 'Optionally attach a Cloudflare domain, then configure chatmail.ini.'
              : 'Optionally attach a Cloudflare domain before installing.'
          }
          onBack={() => setView('server-config')}
          backLabel="Server"
          icon={
            <div
              className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
              style={{
                backgroundColor: `${selectedApp.color}22`,
                color: selectedApp.color,
              }}
            >
              <selectedApp.icon className="size-[1.1em]" />
            </div>
          }
        />
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-[1.5em] py-[1.25em]">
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
              style={useDomain ? { backgroundColor: selectedAppColor } : undefined}
              className={useDomain ? 'hover:opacity-90' : undefined}
            >
              {useDomain ? 'Yes' : 'No'}
            </Button>
          </div>

          {useDomain ? (
            <div className="space-y-3 rounded-lg border bg-muted/10 p-3">
              <div className="grid gap-1.5">
                <Label>Cloudflare domain</Label>
                <Select value={domainId} onValueChange={setDomainId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select domain" />
                  </SelectTrigger>
                  <SelectContent className="z-[250]">
                    {(domainsQuery.data ?? []).map((domain) => (
                      <SelectItem key={domain.id} value={domain.id}>
                        {domain.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(domainsQuery.data ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No Cloudflare-linked domains yet. Add one from Domains first.
                  </p>
                ) : null}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="deploy-dns-host">DNS host</Label>
                <Input
                  id="deploy-dns-host"
                  value={dnsHost}
                  onChange={(event) => setDnsHost(event.target.value)}
                  placeholder={dnsHostPlaceholder(selectedApp.defaultDnsHost)}
                  autoComplete="off"
                />
                <p className="text-[11px] leading-snug text-muted-foreground">
                  {isApexDnsHost(dnsHost)
                    ? selectedDomain
                      ? `Root domain — installs on ${selectedDomain.name} (not a subdomain).`
                      : 'Root domain — leave empty (or @) for the zone apex, not a subdomain.'
                    : 'Subdomain label only (e.g. meet). Clear the field for the root domain.'}
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="deploy-app-domain">Application hostname</Label>
                <Input
                  id="deploy-app-domain"
                  value={appDomain}
                  onChange={(event) => setAppDomain(event.target.value)}
                  placeholder={appDomainPlaceholder(
                    selectedDomain?.name || 'example.com',
                    selectedApp.defaultDnsHost,
                  )}
                />
              </div>
              {isRelay && !relayConfig.self_signed_tls ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="deploy-acme-email">ACME / contact email</Label>
                  <Input
                    id="deploy-acme-email"
                    type="email"
                    value={acmeEmail}
                    onChange={(event) => setAcmeEmail(event.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
              ) : null}
              {isRelay ? (
                <RelayDeployConfigForm
                  config={relayConfig}
                  onChange={setRelayConfig}
                  useDomain
                  appDomain={appDomain}
                  accentColor={selectedApp.color}
                  idPrefix="wizard-relay-manual"
                  variant="embedded"
                />
              ) : null}
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Without a domain, {selectedApp.label} installs with your server&apos;s
              public IP
              {isRelay
                ? ' and self-signed TLS.'
                : " and a Let's Encrypt IP certificate."}
            </p>
          )}

          {!isRelay && (
            <div className="grid gap-1.5">
              <Label htmlFor="deploy-acme-email">ACME / contact email</Label>
              <Input
                id="deploy-acme-email"
                type="email"
                value={acmeEmail}
                onChange={(event) => setAcmeEmail(event.target.value)}
                placeholder="you@example.com"
              />
            </div>
          )}

          {isMadmail ? (
            <div className="grid gap-1.5">
              <Label htmlFor="deploy-lang">Language</Label>
              <Select value={lang} onValueChange={setLang}>
                <SelectTrigger id="deploy-lang">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="z-[250]">
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="de">German</SelectItem>
                  <SelectItem value="fr">French</SelectItem>
                  <SelectItem value="es">Spanish</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {isRelay && !useDomain ? (
            <div className="space-y-3 rounded-lg border bg-muted/10 p-3">
              <RelayDeployConfigForm
                config={relayConfig}
                onChange={setRelayConfig}
                useDomain={false}
                appDomain={appDomain}
                accentColor={selectedApp.color}
                idPrefix="wizard-relay-manual-ip"
                variant="embedded"
              />
            </div>
          ) : null}
        </div>
        <DialogFooter className="border-t px-[1.5em] py-[1em]">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setView('server-config')}
          >
            Back
          </Button>
          <Button
            type="button"
            onClick={handleDomainContinue}
            style={{ backgroundColor: selectedAppColor }}
            className="hover:opacity-90"
          >
            Continue
          </Button>
        </DialogFooter>
      </>,
    )
  }

  if (view === 'review' && selectedApp && serverConfig) {
    return wrapDeploymentWizardContent(
      variant,
      view,
      <>
        <QuickCreateDialogHeader
          title="Review deployment"
          description="Confirm everything before provisioning and installing."
          onBack={() =>
            setView(
              isBedrud || (isChatmailDeploy && isFastDeploy)
                ? 'domain-setup'
                : 'domain-settings',
            )
          }
          backLabel="Domain"
          icon={
            <div
              className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
              style={{
                backgroundColor: `${selectedApp.color}22`,
                color: selectedApp.color,
              }}
            >
              <selectedApp.icon className="size-[1.1em]" />
            </div>
          }
        />
        <div className="min-h-0 flex-1 overflow-y-auto px-[1.5em] py-[1.25em]">
          <div className="overflow-hidden rounded-lg border bg-muted/10 px-3">
            <SummaryRow label="Application">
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
            </SummaryRow>
            <SummaryRow label="Linode">{serverConfig.accountLabel}</SummaryRow>
            {isBedrud || (isChatmailDeploy && isFastDeploy) ? (
              <SummaryRow label="Cloudflare">{cloudflareAccountLabel}</SummaryRow>
            ) : null}
            <SummaryRow label="Region">{serverConfig.regionLabel}</SummaryRow>
            <SummaryRow label="Plan">{serverConfig.planLabel}</SummaryRow>
            <SummaryRow label="OS">{serverConfig.imageLabel}</SummaryRow>
            <SummaryRow label="Label">{serverConfig.label}</SummaryRow>
            <SummaryRow label="Domain">
              {isBedrud || (isChatmailDeploy && isFastDeploy) || useDomain
                ? isRelay && appDomain.trim()
                  ? relayEffectiveMailDomain(appDomain, relayConfig.self_signed_tls)
                  : appDomain
                : 'IP only (no Cloudflare DNS)'}
            </SummaryRow>
            {isRelay ? (
              <SummaryRow label="Relay config">
                <span className="font-normal text-muted-foreground">
                  {relayConfigReviewLabel(relayConfig)}
                </span>
              </SummaryRow>
            ) : null}
            {isMadmail ? (
              <SummaryRow label="Language">
                {lang === 'de'
                  ? 'German'
                  : lang === 'fr'
                    ? 'French'
                    : lang === 'es'
                      ? 'Spanish'
                      : 'English'}
              </SummaryRow>
            ) : null}
            {isBedrud ? (
              <SummaryRow label="Version">
                {selectedBedrudRelease
                  ? formatBedrudReleaseLabel(selectedBedrudRelease)
                  : bedrudVersion || '—'}
              </SummaryRow>
            ) : null}
            <SummaryRow label="Install">
              <span className="font-normal text-muted-foreground">
                {isBedrud || (isChatmailDeploy && isFastDeploy)
                  ? 'Linode create → Cloudflare DNS → SSH cmdeploy install'
                  : useDomain
                    ? 'Linode create → optional DNS → SSH cmdeploy install'
                    : 'Linode create → SSH cmdeploy install (IP only)'}
              </span>
            </SummaryRow>
          </div>
        </div>
        <DialogFooter className="border-t px-[1.5em] py-[1em]">
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              setView(
                isBedrud || (isChatmailDeploy && isFastDeploy)
                  ? 'domain-setup'
                  : 'domain-settings',
              )
            }
            disabled={startMutation.isPending}
          >
            Back
          </Button>
          <Button
            type="button"
            onClick={handleDeploy}
            disabled={startMutation.isPending}
            className="gap-1.5 hover:opacity-90"
            style={{ backgroundColor: selectedAppColor }}
          >
            {startMutation.isPending ? (
              <IconLoader2 className="size-4 animate-spin" />
            ) : (
              <IconRocket className="size-4" />
            )}
            Deploy {selectedApp.label}
          </Button>
        </DialogFooter>
      </>,
    )
  }

  if (variant === 'page') {
    return (
      <div className="flex min-w-0 flex-wrap gap-4">
        {deployApps.map((app) => (
          <DeployAppCard
            key={app.id}
            label={app.label}
            description={app.description}
            icon={app.icon}
            accentClass={app.accentClass}
            color={app.color}
            onSelect={() => handleAppSelect(app)}
          />
        ))}
      </div>
    )
  }

  return (
    <>
      <QuickCreateDialogHeader
        title="Quick Deploy"
        description="One-click Linode server + native app install."
        onBack={onBackToParent}
        backLabel={parentBackLabel}
        icon={
          <div className="flex size-[2em] shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <IconRocket className="size-[1.1em]" />
          </div>
        }
      />
      <div className="px-[1.5em] py-[1.25em]">
        <div className="flex min-w-0 flex-wrap gap-4">
          {deployApps.map((app) => (
            <DeployAppCard
              key={app.id}
              label={app.label}
              description={app.description}
              icon={app.icon}
              accentClass={app.accentClass}
              color={app.color}
              onSelect={() => handleAppSelect(app)}
            />
          ))}
        </div>
      </div>
    </>
  )
}