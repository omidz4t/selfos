import * as React from 'react'
import { IconPencil, IconServer } from '@tabler/icons-react'

import { AddModal } from '@/components/add-modal'
import { HetznerAccountWizard } from '@/components/hetzner-account-wizard'
import { HetznerCreateServerWizard } from '@/components/hetzner-create-server-wizard-dialog'
import { LinodeAccountWizard } from '@/components/linode-account-wizard'
import { LinodeCreateServerWizard } from '@/components/linode-create-server-wizard-dialog'
import { AzureAccountWizard } from '@/components/azure-account-wizard'
import { OvhAccountWizard } from '@/components/ovh-account-wizard'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { hetznerBrandColor } from '@/lib/hetzner-brand'
import { linodeBrandColor } from '@/lib/linode-brand'
import { cn } from '@/lib/utils'
import type { Section } from '@/sections'

type ServerAddView =
  | 'picker'
  | 'manual'
  | 'linode-import'
  | 'linode-create'
  | 'hetzner-import'
  | 'hetzner-create'
  | 'ovh-import'
  | 'azure-import'

type ServerAddModalProps = {
  section: Section
  open: boolean
  onOpenChange: (open: boolean) => void
}

function AddOptionCard({
  label,
  description,
  icon: Icon,
  accentClass,
  onSelect,
}: {
  label: string
  description: string
  icon: typeof IconServer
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
        <span className="font-medium tracking-tight">{label}</span>
        <p className="text-[0.72em] leading-snug text-muted-foreground">
          {description}
        </p>
      </div>
    </button>
  )
}

export function ServerAddModal({
  section,
  open,
  onOpenChange,
}: ServerAddModalProps) {
  const [view, setView] = React.useState<ServerAddView>('picker')

  const reset = React.useCallback(() => {
    setView('picker')
  }, [])

  React.useEffect(() => {
    if (!open) {
      reset()
    }
  }, [open, reset])

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen)
  }

  if (view === 'manual') {
    return (
      <AddModal
        section={section}
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            reset()
          }
          onOpenChange(nextOpen)
        }}
      />
    )
  }

  if (view === 'linode-import') {
    return (
      <LinodeAccountWizard
        variant="servers"
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            reset()
          }
          onOpenChange(nextOpen)
        }}
        onBack={() => setView('picker')}
      />
    )
  }

  if (view === 'linode-create') {
    return (
      <LinodeCreateServerWizard
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            reset()
          }
          onOpenChange(nextOpen)
        }}
        onBack={() => setView('picker')}
      />
    )
  }

  if (view === 'hetzner-import') {
    return (
      <HetznerAccountWizard
        variant="servers"
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            reset()
          }
          onOpenChange(nextOpen)
        }}
        onBack={() => setView('picker')}
      />
    )
  }

  if (view === 'hetzner-create') {
    return (
      <HetznerCreateServerWizard
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            reset()
          }
          onOpenChange(nextOpen)
        }}
        onBack={() => setView('picker')}
      />
    )
  }

  if (view === 'ovh-import') {
    return (
      <OvhAccountWizard
        variant="servers"
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            reset()
          }
          onOpenChange(nextOpen)
        }}
        onBack={() => setView('picker')}
      />
    )
  }

  if (view === 'azure-import') {
    return (
      <AzureAccountWizard
        variant="servers"
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            reset()
          }
          onOpenChange(nextOpen)
        }}
        onBack={() => setView('picker')}
      />
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-[48em] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]">
        <DialogHeader className="space-y-[0.35em] border-b border-border/60 px-[1.5em] py-[1em] pr-[3em]">
          <DialogTitle className="text-[0.95em] font-semibold tracking-tight">
            Add server
          </DialogTitle>
          <DialogDescription className="text-[0.75em]">
            Create manually, deploy on Linode or Hetzner, or import from OVH or Azure.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-[1em] px-[1.5em] py-[1.25em] sm:grid-cols-2 lg:grid-cols-3">
          <AddOptionCard
            label="Manual"
            description="Enter server details yourself."
            icon={IconPencil}
            onSelect={() => setView('manual')}
          />
          <AddOptionCard
            label="Create on Linode"
            description="Deploy a new Linode with region, OS, and plan."
            icon={IconServer}
            accentClass="group-hover:text-[#00b050]/20"
            onSelect={() => setView('linode-create')}
          />
          <AddOptionCard
            label="Import from Linode"
            description="Fetch instances already on your Linode account."
            icon={IconServer}
            accentClass="group-hover:text-[#00b050]/12"
            onSelect={() => setView('linode-import')}
          />
          <AddOptionCard
            label="Create on Hetzner"
            description="Deploy a new Hetzner with region, OS, and plan."
            icon={IconServer}
            accentClass="group-hover:text-[#d50c2d]/20"
            onSelect={() => setView('hetzner-create')}
          />
          <AddOptionCard
            label="Import from Hetzner"
            description="Fetch servers already on your Hetzner account."
            icon={IconServer}
            accentClass="group-hover:text-[#d50c2d]/12"
            onSelect={() => setView('hetzner-import')}
          />
          <AddOptionCard
            label="Import from OVH"
            description="Fetch VPS and dedicated servers from your OVH account."
            icon={IconServer}
            accentClass="group-hover:text-[#123F6D]/12"
            onSelect={() => setView('ovh-import')}
          />
          <AddOptionCard
            label="Import from Azure"
            description="Fetch virtual machines from your Azure subscription."
            icon={IconServer}
            accentClass="group-hover:text-[#0078D4]/12"
            onSelect={() => setView('azure-import')}
          />
        </div>
        <div
          aria-hidden
          className="pointer-events-none h-0 overflow-hidden"
          style={{ color: linodeBrandColor }}
        />
        <div
          aria-hidden
          className="pointer-events-none h-0 overflow-hidden"
          style={{ color: hetznerBrandColor }}
        />
      </DialogContent>
    </Dialog>
  )
}