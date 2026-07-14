import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Icon } from '@tabler/icons-react'
import {
  IconBrandCloudflare,
  IconPencil,
  IconRocket,
  IconServer,
} from '@tabler/icons-react'

import { AddModal } from '@/components/add-modal'
import {
  DeploymentWizardPanel,
  deploymentWizardDialogClassName,
  type DeploymentView,
} from '@/components/deployment-wizard-panel'
import { DomainWizardPanel } from '@/components/domain-wizard'
import { HetznerCreateServerPanel } from '@/components/hetzner-create-server-panel'
import { HetznerAccountPickList } from '@/components/hetzner-account-pick-card'
import { LinodeCreateServerPanel } from '@/components/linode-create-server-panel'
import { LinodeAccountPickList } from '@/components/linode-account-pick-card'
import { ArvanAccountPickList } from '@/components/arvan-account-pick-card'
import { ArvanAccountWizard } from '@/components/arvan-account-wizard'
import { OvhAccountPickList } from '@/components/ovh-account-pick-card'
import { OvhAccountWizard } from '@/components/ovh-account-wizard'
import { QuickCreateDialogHeader } from '@/components/quick-create-dialog-header'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import {
  hetznerCreateDialogClassName,
  type HetznerCreateFormStepId,
} from '@/lib/hetzner-create-dialog-size'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import {
  linodeCreateDialogClassName,
  type LinodeCreateFormStepId,
} from '@/lib/linode-create-dialog-size'
import { LinodeBrandIcon, linodeBrandColor } from '@/lib/linode-brand'
import { ArvanBrandIcon, arvanBrandColor } from '@/lib/arvan-brand'
import { OvhBrandIcon, ovhBrandColor } from '@/lib/ovh-brand'
import { cn } from '@/lib/utils'
import { findSection } from '@/sections'

type QuickCreateView =
  | 'picker'
  | 'deploy-wizard'
  | 'domain-wizard'
  | 'server-picker'
  | 'linode-account-select'
  | 'linode-create'
  | 'hetzner-account-select'
  | 'hetzner-create'
  | 'ovh-account-select'
  | 'ovh-create'
  | 'ovh-account-connect'
  | 'arvan-account-connect'
  | 'arvan-account-select'
  | 'arvan-create'
  | 'server-manual'

type QuickCreateModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const PICK_CARD_WIDTH = 225
const PICK_CARD_HEIGHT = 180

function QuickCreateOptionCard({
  label,
  icon: IconComponent,
  iconNode,
  iconAccentClass,
  onSelect,
}: {
  label: string
  icon?: Icon
  iconNode?: React.ReactNode
  iconAccentClass?: string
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
        'group relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 text-left shadow-xs transition-all',
        'hover:border-primary/30 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
      />
      {iconNode ? (
        <div
          aria-hidden
          className={cn(
            'pointer-events-none absolute -right-5 -bottom-5 opacity-[0.12] transition-opacity group-hover:opacity-[0.2]',
            iconAccentClass,
          )}
        >
          <div className="scale-[5.5]">{iconNode}</div>
        </div>
      ) : IconComponent ? (
        <IconComponent
          aria-hidden
          className={cn(
            'pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]',
            iconAccentClass,
          )}
          stroke={1}
        />
      ) : null}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <span className="relative z-10 text-base font-medium tracking-tight">
        {label}
      </span>
    </button>
  )
}

function ProviderOptionCard({
  label,
  description,
  icon: IconComponent,
  iconNode,
  accentClass,
  onSelect,
}: {
  label: string
  description: string
  icon?: Icon
  iconNode?: React.ReactNode
  accentClass?: string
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
      {iconNode ? (
        <div
          aria-hidden
          className={cn(
            'pointer-events-none absolute -right-[1.1em] -bottom-[1.1em] opacity-[0.14] transition-opacity group-hover:opacity-[0.22]',
            accentClass,
          )}
        >
          <div className="scale-[5.5]">{iconNode}</div>
        </div>
      ) : IconComponent ? (
        <IconComponent
          aria-hidden
          className={cn(
            'pointer-events-none absolute -right-[1.1em] -bottom-[1.1em] h-[8.25em] w-[8.25em] text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]',
            accentClass,
          )}
          stroke={1}
        />
      ) : null}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 space-y-1">
        <span className="font-medium tracking-tight">{label}</span>
        <p className="text-[0.72em] leading-snug text-muted-foreground">
          {description}
        </p>
      </div>
    </button>
  )
}

export function QuickCreateModal({
  open,
  onOpenChange,
}: QuickCreateModalProps) {
  const serversSection = findSection('servers')!
  const [view, setView] = React.useState<QuickCreateView>('picker')
  const [linodeAccountId, setLinodeAccountId] = React.useState('')
  const [linodeAccountLabel, setLinodeAccountLabel] = React.useState('')
  const [linodeCreateStepId, setLinodeCreateStepId] = React.useState<
    LinodeCreateFormStepId | undefined
  >(undefined)
  const [hetznerAccountId, setHetznerAccountId] = React.useState('')
  const [hetznerAccountLabel, setHetznerAccountLabel] = React.useState('')
  const [hetznerCreateStepId, setHetznerCreateStepId] = React.useState<
    HetznerCreateFormStepId | undefined
  >(undefined)
  const [deployView, setDeployView] = React.useState<DeploymentView>('picker')
  const [deployLinodeCreateStepId, setDeployLinodeCreateStepId] = React.useState<
    LinodeCreateFormStepId | undefined
  >(undefined)
  const [ovhAccountId, setOvhAccountId] = React.useState('')
  const [arvanAccountId, setArvanAccountId] = React.useState('')
  const [arvanFlowOrigin, setArvanFlowOrigin] = React.useState<
    'picker' | 'servers' | null
  >(null)
  const reset = React.useCallback(() => {
    setView('picker')
    setLinodeAccountId('')
    setLinodeAccountLabel('')
    setLinodeCreateStepId(undefined)
    setHetznerAccountId('')
    setHetznerAccountLabel('')
    setHetznerCreateStepId(undefined)
    setDeployView('picker')
    setDeployLinodeCreateStepId(undefined)
    setOvhAccountId('')
    setArvanAccountId('')
    setArvanFlowOrigin(null)
  }, [])

  const handleDeployViewChange = React.useCallback(
    (nextView: DeploymentView, nextLinodeCreateStepId?: LinodeCreateFormStepId) => {
      setDeployView(nextView)
      setDeployLinodeCreateStepId(nextLinodeCreateStepId)
    },
    [],
  )

  React.useEffect(() => {
    if (!open) {
      reset()
    }
  }, [open, reset])

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen)
  }

  const handleOptionSelect = (optionId: string) => {
    if (optionId === 'domains') {
      setView('domain-wizard')
      return
    }

    if (optionId === 'servers') {
      setView('server-picker')
      return
    }

    if (optionId === 'deploy') {
      setView('deploy-wizard')
      return
    }

    if (optionId === 'arvan') {
      setArvanFlowOrigin('picker')
      setView('arvan-account-connect')
    }
  }

  const closeAfterSuccess = () => {
    reset()
    onOpenChange(false)
  }

  const returnToView =
    (fallbackView: QuickCreateView) => (nextOpen: boolean) => {
      if (!nextOpen) {
        setView(fallbackView)
      }
    }

  const linodeAccountsQuery = useQuery({
    queryKey: ['section-list', 'linode-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/linode-accounts'),
    enabled:
      open &&
      (view === 'server-picker' || view === 'linode-account-select'),
    staleTime: 30_000,
  })

  const selectLinodeAccount = (account: Record<string, unknown>) => {
    const id = entityIdFrom(account.id)
    if (!id) {
      return
    }
    setLinodeAccountId(id)
    setLinodeAccountLabel(String(account.account_email ?? id))
  }

  const handleLinodeDeploySelect = () => {
    setLinodeAccountId('')
    setLinodeAccountLabel('')
    setView('linode-account-select')
  }

  const handleLinodeAccountContinue = () => {
    if (!linodeAccountId) {
      return
    }
    setView('linode-create')
  }

  const hetznerAccountsQuery = useQuery({
    queryKey: ['section-list', 'hetzner-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/hetzner-accounts'),
    enabled:
      open &&
      (view === 'server-picker' || view === 'hetzner-account-select'),
    staleTime: 30_000,
  })

  const selectHetznerAccount = (account: Record<string, unknown>) => {
    const id = entityIdFrom(account.id)
    if (!id) {
      return
    }
    setHetznerAccountId(id)
    setHetznerAccountLabel(String(account.account_email ?? id))
  }

  const handleHetznerDeploySelect = () => {
    setHetznerAccountId('')
    setHetznerAccountLabel('')
    setView('hetzner-account-select')
  }

  const handleHetznerAccountContinue = () => {
    if (!hetznerAccountId) {
      return
    }
    setView('hetzner-create')
  }

  const ovhAccountsQuery = useQuery({
    queryKey: ['section-list', 'ovh-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/ovh-accounts'),
    enabled:
      open &&
      (view === 'server-picker' || view === 'ovh-account-select'),
    staleTime: 30_000,
  })

  const hasOvhAccounts = (ovhAccountsQuery.data?.length ?? 0) > 0

  const selectOvhAccount = (account: Record<string, unknown>) => {
    const id = entityIdFrom(account.id)
    if (!id) {
      return
    }
    setOvhAccountId(id)
  }

  const handleOvhSelect = () => {
    if (ovhAccountsQuery.isLoading || hasOvhAccounts) {
      setOvhAccountId('')
      setView('ovh-account-select')
      return
    }
    setView('ovh-account-connect')
  }

  const handleOvhAccountContinue = () => {
    if (!ovhAccountId) {
      return
    }
    setView('ovh-create')
  }

  const handleOvhAccountConnected = () => {
    setOvhAccountId('')
    setView('ovh-account-select')
  }

  const arvanAccountsQuery = useQuery({
    queryKey: ['section-list', 'arvan-accounts'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/arvan-accounts'),
    enabled:
      open &&
      (view === 'server-picker' ||
        view === 'arvan-account-select' ||
        view === 'arvan-account-connect'),
    staleTime: 30_000,
  })

  const hasArvanAccounts = (arvanAccountsQuery.data?.length ?? 0) > 0

  const selectArvanAccount = (account: Record<string, unknown>) => {
    const id = entityIdFrom(account.id)
    if (!id) {
      return
    }
    setArvanAccountId(id)
  }

  const handleArvanSelect = () => {
    setArvanFlowOrigin('servers')
    if (arvanAccountsQuery.isLoading || hasArvanAccounts) {
      setArvanAccountId('')
      setView('arvan-account-select')
      return
    }
    setView('arvan-account-connect')
  }

  const handleArvanAccountContinue = () => {
    if (!arvanAccountId) {
      return
    }
    setView('arvan-create')
  }

  const handleArvanAccountConnected = () => {
    setArvanAccountId('')
    if (arvanFlowOrigin === 'picker') {
      closeAfterSuccess()
      return
    }
    setView('arvan-account-select')
  }

  const isWizardPanel =
    view === 'domain-wizard' ||
    view === 'linode-create' ||
    view === 'hetzner-create' ||
    view === 'deploy-wizard'

  const inMainDialog =
    view === 'picker' ||
    isWizardPanel ||
    view === 'server-picker' ||
    view === 'linode-account-select' ||
    view === 'hetzner-account-select' ||
    view === 'ovh-account-select' ||
    view === 'arvan-account-select'

  const dialogWide =
    view === 'server-picker' ||
    view === 'linode-account-select' ||
    view === 'hetzner-account-select' ||
    view === 'ovh-account-select' ||
    view === 'arvan-account-select'

  return (
    <>
      <Dialog open={open && inMainDialog} onOpenChange={handleOpenChange}>
        <DialogContent
          className={cn(
            'flex min-h-0 flex-col gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]',
            view === 'deploy-wizard'
              ? deploymentWizardDialogClassName(
                  deployView,
                  deployLinodeCreateStepId,
                )
              : view === 'linode-create'
                ? linodeCreateDialogClassName(linodeCreateStepId)
                : view === 'hetzner-create'
                  ? hetznerCreateDialogClassName(hetznerCreateStepId)
                  : isWizardPanel
                  ? 'max-h-[min(90vh,45em)] flex-col sm:max-w-[min(92vw,52em)]'
                  : view === 'picker'
                    ? 'flex flex-col sm:max-w-[min(92vw,48em)]'
                    : dialogWide
                      ? view === 'server-picker'
                        ? 'flex flex-col sm:max-w-[38em]'
                        : 'flex flex-col sm:max-w-[26em]'
                      : 'sm:max-w-[26em]',
          )}
          showCloseButton
        >
          {view === 'deploy-wizard' ? (
            <DeploymentWizardPanel
              active={open && view === 'deploy-wizard'}
              onBackToParent={() => setView('picker')}
              parentBackLabel="Quick Create"
              onDeployed={closeAfterSuccess}
              onViewChange={handleDeployViewChange}
            />
          ) : view === 'domain-wizard' ? (
            <DomainWizardPanel
              active={open && view === 'domain-wizard'}
              onBackToPicker={() => setView('picker')}
              onCreated={closeAfterSuccess}
            />
          ) : view === 'linode-create' ? (
            <LinodeCreateServerPanel
              active={open && view === 'linode-create'}
              accountId={linodeAccountId}
              initialAccountLabel={linodeAccountLabel}
              onBack={() => setView('linode-account-select')}
              onCancel={() => setView('linode-account-select')}
              onCreated={closeAfterSuccess}
              onStepChange={setLinodeCreateStepId}
            />
          ) : view === 'hetzner-create' ? (
            <HetznerCreateServerPanel
              active={open && view === 'hetzner-create'}
              accountId={hetznerAccountId}
              initialAccountLabel={hetznerAccountLabel}
              onBack={() => setView('hetzner-account-select')}
              onCancel={() => setView('hetzner-account-select')}
              onCreated={closeAfterSuccess}
              onStepChange={setHetznerCreateStepId}
            />
          ) : view === 'server-picker' ? (
            <>
              <QuickCreateDialogHeader
                title="Add server"
                description={
                  hasOvhAccounts && hasArvanAccounts
                    ? 'Deploy on Linode or Hetzner, create on Arvan or OVH, or enter details yourself.'
                    : hasOvhAccounts
                      ? 'Deploy on Linode or Hetzner, create on OVH, connect Arvan, or enter details yourself.'
                      : hasArvanAccounts
                        ? 'Deploy on Linode or Hetzner, create on Arvan, connect OVH, or enter details yourself.'
                        : 'Deploy on Linode or Hetzner, connect Arvan or OVH, or enter details yourself.'
                }
                onBack={() => setView('picker')}
                backLabel="Quick Create"
              />

              <div className="px-[1.5em] py-[1.25em]">
                <div className="grid gap-[1em] sm:grid-cols-2">
                  <ProviderOptionCard
                    label="Linode"
                    description="Deploy a new Linode with region, OS, plan, and security."
                    iconNode={<LinodeBrandIcon size="lg" />}
                    accentClass="text-[#00b050]"
                    onSelect={handleLinodeDeploySelect}
                  />
                  <ProviderOptionCard
                    label="Hetzner"
                    description="Deploy a new server with region, OS, plan, and SSH keys."
                    iconNode={<HetznerBrandIcon size="lg" />}
                    accentClass="text-[#d50c2d]"
                    onSelect={handleHetznerDeploySelect}
                  />
                  <ProviderOptionCard
                    label="Arvan"
                    description={
                      hasArvanAccounts
                        ? 'Create a new server linked to your Arvan account.'
                        : 'Connect your Arvan account, then create a server.'
                    }
                    iconNode={<ArvanBrandIcon size="lg" />}
                    accentClass="text-[#00A3A3]"
                    onSelect={handleArvanSelect}
                  />
                  <ProviderOptionCard
                    label="OVH"
                    description={
                      hasOvhAccounts
                        ? 'Create a new server linked to your OVH account.'
                        : 'Connect your OVH account, then create a server.'
                    }
                    iconNode={<OvhBrandIcon size="lg" />}
                    accentClass="text-[#123F6D]"
                    onSelect={handleOvhSelect}
                  />
                  <ProviderOptionCard
                    label="Other"
                    description="Add a server manually with hostname, IP, and provider details."
                    icon={IconPencil}
                    onSelect={() => setView('server-manual')}
                  />
                </div>
              </div>
            </>
          ) : view === 'linode-account-select' ? (
            <>
              <QuickCreateDialogHeader
                title="Linode account"
                description="Choose which account to deploy on."
                onBack={() => setView('server-picker')}
                backLabel="Servers"
                icon={
                  <div
                    className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
                    style={{
                      backgroundColor: `${linodeBrandColor}22`,
                      color: linodeBrandColor,
                    }}
                  >
                    <LinodeBrandIcon size="md" />
                  </div>
                }
              />

              <div className="px-[1.5em] py-[1.25em]">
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
                  onClick={() => setView('server-picker')}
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
                  Deploy
                </Button>
              </DialogFooter>
            </>
          ) : view === 'hetzner-account-select' ? (
            <>
              <QuickCreateDialogHeader
                title="Hetzner account"
                description="Choose which account to deploy on."
                onBack={() => setView('server-picker')}
                backLabel="Servers"
                icon={
                  <div
                    className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
                    style={{
                      backgroundColor: `${hetznerBrandColor}22`,
                      color: hetznerBrandColor,
                    }}
                  >
                    <HetznerBrandIcon size="md" />
                  </div>
                }
              />

              <div className="px-[1.5em] py-[1.25em]">
                <HetznerAccountPickList
                  accounts={hetznerAccountsQuery.data ?? []}
                  selectedId={hetznerAccountId}
                  isLoading={hetznerAccountsQuery.isLoading}
                  emptyMessage="No Hetzner accounts yet. Add one from the Hetzner Accounts section first."
                  onSelect={(_id, account) => selectHetznerAccount(account)}
                />
              </div>

              <DialogFooter className="border-t border-border/60 px-[1.5em] py-[1em]">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setView('server-picker')}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!hetznerAccountId}
                  onClick={handleHetznerAccountContinue}
                  style={{ backgroundColor: hetznerBrandColor }}
                  className="hover:opacity-90"
                >
                  Deploy
                </Button>
              </DialogFooter>
            </>
          ) : view === 'arvan-account-select' ? (
            <>
              <QuickCreateDialogHeader
                title="Arvan account"
                description="Choose which Arvan account to create the server on."
                onBack={() => setView('server-picker')}
                backLabel="Servers"
                icon={
                  <div
                    className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
                    style={{
                      backgroundColor: `${arvanBrandColor}22`,
                      color: arvanBrandColor,
                    }}
                  >
                    <ArvanBrandIcon size="md" />
                  </div>
                }
              />

              <div className="px-[1.5em] py-[1.25em]">
                <ArvanAccountPickList
                  accounts={arvanAccountsQuery.data ?? []}
                  selectedId={arvanAccountId}
                  isLoading={arvanAccountsQuery.isLoading}
                  emptyMessage="No Arvan accounts yet. Use the Arvan card to connect one first."
                  onSelect={(_id, account) => selectArvanAccount(account)}
                />
              </div>

              <DialogFooter className="border-t border-border/60 px-[1.5em] py-[1em]">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setView('server-picker')}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!arvanAccountId}
                  onClick={handleArvanAccountContinue}
                  style={{ backgroundColor: arvanBrandColor }}
                  className="hover:opacity-90"
                >
                  Create server
                </Button>
              </DialogFooter>
            </>
          ) : view === 'ovh-account-select' ? (
            <>
              <QuickCreateDialogHeader
                title="OVH account"
                description="Choose which OVH account to create the server on."
                onBack={() => setView('server-picker')}
                backLabel="Servers"
                icon={
                  <div
                    className="flex size-[2em] shrink-0 items-center justify-center rounded-md"
                    style={{
                      backgroundColor: `${ovhBrandColor}22`,
                      color: ovhBrandColor,
                    }}
                  >
                    <OvhBrandIcon size="md" />
                  </div>
                }
              />

              <div className="px-[1.5em] py-[1.25em]">
                <OvhAccountPickList
                  accounts={ovhAccountsQuery.data ?? []}
                  selectedId={ovhAccountId}
                  isLoading={ovhAccountsQuery.isLoading}
                  emptyMessage="No OVH accounts yet. Use the OVH card to connect one first."
                  onSelect={(_id, account) => selectOvhAccount(account)}
                />
              </div>

              <DialogFooter className="border-t border-border/60 px-[1.5em] py-[1em]">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setView('server-picker')}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!ovhAccountId}
                  onClick={handleOvhAccountContinue}
                  style={{ backgroundColor: ovhBrandColor }}
                  className="hover:opacity-90"
                >
                  Create server
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <QuickCreateDialogHeader
                title="Quick Create"
                description="Choose what you want to create."
              />

              <div className="px-[1.5em] py-[1.25em]">
                <div className="flex min-w-0 flex-wrap gap-4">
                  <QuickCreateOptionCard
                    label="Deploy"
                    icon={IconRocket}
                    iconAccentClass="group-hover:text-primary/20"
                    onSelect={() => handleOptionSelect('deploy')}
                  />
                  <QuickCreateOptionCard
                    label="Domains"
                    icon={IconBrandCloudflare}
                    iconAccentClass="group-hover:text-[#f38020]/20"
                    onSelect={() => handleOptionSelect('domains')}
                  />
                  <QuickCreateOptionCard
                    label="Servers"
                    icon={IconServer}
                    onSelect={() => handleOptionSelect('servers')}
                  />
                  <QuickCreateOptionCard
                    label="Arvan"
                    iconNode={<ArvanBrandIcon size="lg" />}
                    iconAccentClass="group-hover:text-[#00A3A3]/20"
                    onSelect={() => handleOptionSelect('arvan')}
                  />
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AddModal
        section={serversSection}
        open={open && view === 'server-manual'}
        onOpenChange={returnToView('server-picker')}
        onBack={() => setView('server-picker')}
        backLabel="Add server"
      />

      <ArvanAccountWizard
        open={open && view === 'arvan-account-connect'}
        onOpenChange={
          arvanFlowOrigin === 'picker'
            ? returnToView('picker')
            : returnToView('server-picker')
        }
        onImported={handleArvanAccountConnected}
      />

      <OvhAccountWizard
        variant="account"
        open={open && view === 'ovh-account-connect'}
        onOpenChange={returnToView('server-picker')}
        onBack={() => setView('server-picker')}
        onImported={handleOvhAccountConnected}
      />

      <AddModal
        section={serversSection}
        open={open && view === 'ovh-create'}
        onOpenChange={returnToView('ovh-account-select')}
        onBack={() => setView('ovh-account-select')}
        backLabel="OVH account"
        initialValues={{ ovh_account_id: ovhAccountId }}
        onCreated={closeAfterSuccess}
      />

      <AddModal
        section={serversSection}
        open={open && view === 'arvan-create'}
        onOpenChange={returnToView('arvan-account-select')}
        onBack={() => setView('arvan-account-select')}
        backLabel="Arvan account"
        initialValues={{ arvan_account_id: arvanAccountId }}
        onCreated={closeAfterSuccess}
      />
    </>
  )
}