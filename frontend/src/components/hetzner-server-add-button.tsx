import * as React from 'react'
import {
  IconChevronLeft,
  IconDatabaseImport,
  IconPencil,
  IconPlus,
  IconServer,
} from '@tabler/icons-react'

import { AddModal } from '@/components/add-modal'
import { HetznerAccountWizard } from '@/components/hetzner-account-wizard'
import { HetznerCreateServerWizard } from '@/components/hetzner-create-server-wizard-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import { cn } from '@/lib/utils'
import { findSection } from '@/sections'

type HetznerServerAddView =
  | 'picker'
  | 'automatic'
  | 'manual-picker'
  | 'manual-entry'
  | 'manual-import'

const serversSection = findSection('servers')!

type HetznerServerAddButtonProps = {
  accountId: string
  initialAccountLabel?: string
  onCompleted?: () => void
  variant?: 'inline' | 'outline'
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

export function HetznerServerAddButton({
  accountId,
  initialAccountLabel,
  onCompleted,
  variant = 'inline',
}: HetznerServerAddButtonProps) {
  const [open, setOpen] = React.useState(false)
  const [view, setView] = React.useState<HetznerServerAddView>('picker')

  const reset = React.useCallback(() => {
    setView('picker')
  }, [])

  React.useEffect(() => {
    if (!open) {
      reset()
    }
  }, [open, reset])

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
  }

  const handlePickerSelect = (
    nextView: Exclude<HetznerServerAddView, 'picker' | 'manual-picker'>,
  ) => {
    setView(nextView)
  }

  const handleWizardOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset()
      setOpen(false)
    }
  }

  const handleBackToPicker = React.useCallback(() => {
    setView('picker')
  }, [])

  const handleBackToManualPicker = React.useCallback(() => {
    setView('manual-picker')
  }, [])

  return (
    <>
      <Button
        type="button"
        variant={variant === 'inline' ? 'ghost' : 'outline'}
        size={variant === 'inline' ? 'icon' : 'sm'}
        className={
          variant === 'inline'
            ? 'size-6 shrink-0 text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            : 'gap-1.5 border-[#d50c2d]/35 hover:border-[#d50c2d]/50 hover:bg-[#d50c2d]/10'
        }
        style={variant === 'outline' ? { color: hetznerBrandColor } : undefined}
        onClick={() => setOpen(true)}
        aria-label="Add server from Hetzner"
        title="Add server from Hetzner"
      >
        <IconPlus className={variant === 'inline' ? 'size-3.5' : 'size-4'} />
        {variant === 'outline' ? 'Add server' : null}
      </Button>

      <Dialog open={open && view === 'picker'} onOpenChange={handleOpenChange}>
        <DialogContent className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-[26em] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]">
          <DialogHeader className="space-y-2 border-b border-border/60 px-6 py-4 pr-12">
            <div className="flex items-center gap-2">
              <div
                className="flex size-8 items-center justify-center rounded-md"
                style={{
                  backgroundColor: `${hetznerBrandColor}22`,
                  color: hetznerBrandColor,
                }}
              >
                <HetznerBrandIcon size="md" />
              </div>
              <div>
                <DialogTitle className="text-[15px] font-semibold tracking-tight">
                  Add server
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {initialAccountLabel
                    ? `Choose how to add a server on ${initialAccountLabel}.`
                    : 'Deploy a new Hetzner or import existing instances.'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="grid gap-3 px-6 py-5 sm:grid-cols-2">
            <AddOptionCard
              label="Automatic"
              description="Deploy a new Hetzner with region, OS, plan, and SSH keys."
              icon={IconServer}
              accentClass="group-hover:text-[#d50c2d]/20"
              onSelect={() => handlePickerSelect('automatic')}
            />
            <AddOptionCard
              label="Manual"
              description="Enter server details or import existing instances."
              icon={IconPencil}
              accentClass="group-hover:text-[#d50c2d]/12"
              onSelect={() => setView('manual-picker')}
            />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={open && view === 'manual-picker'}
        onOpenChange={handleOpenChange}
      >
        <DialogContent className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-[26em] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]">
          <DialogHeader className="space-y-2 border-b border-border/60 px-6 py-4 pr-12">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 shrink-0"
                onClick={handleBackToPicker}
                aria-label="Back"
              >
                <IconChevronLeft className="size-4" />
              </Button>
              <div
                className="flex size-8 items-center justify-center rounded-md"
                style={{
                  backgroundColor: `${hetznerBrandColor}22`,
                  color: hetznerBrandColor,
                }}
              >
                <HetznerBrandIcon size="md" />
              </div>
              <div>
                <DialogTitle className="text-[15px] font-semibold tracking-tight">
                  Manual add
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {initialAccountLabel
                    ? `Add a server on ${initialAccountLabel}.`
                    : 'Enter details or import from Hetzner.'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="grid gap-3 px-6 py-5 sm:grid-cols-2">
            <AddOptionCard
              label="Enter details"
              description="Create a server record with hostname, IP, and credentials."
              icon={IconPencil}
              accentClass="group-hover:text-[#d50c2d]/12"
              onSelect={() => setView('manual-entry')}
            />
            <AddOptionCard
              label="Import existing"
              description="Fetch and link instances already running on this account."
              icon={IconDatabaseImport}
              accentClass="group-hover:text-[#d50c2d]/20"
              onSelect={() => setView('manual-import')}
            />
          </div>
        </DialogContent>
      </Dialog>

      <HetznerCreateServerWizard
        open={open && view === 'automatic'}
        onOpenChange={handleWizardOpenChange}
        accountId={accountId}
        initialAccountLabel={initialAccountLabel}
        onBack={handleBackToPicker}
        onCreated={onCompleted}
      />

      <AddModal
        section={serversSection}
        open={open && view === 'manual-entry'}
        onOpenChange={handleWizardOpenChange}
        initialValues={{ hetzner_account_id: accountId }}
        onBack={handleBackToManualPicker}
        backLabel="manual add"
        onCreated={() => onCompleted?.()}
      />

      <HetznerAccountWizard
        variant="servers"
        open={open && view === 'manual-import'}
        onOpenChange={handleWizardOpenChange}
        initialAccountId={accountId}
        initialAccountLabel={initialAccountLabel}
        onBack={handleBackToManualPicker}
        onImported={onCompleted}
      />
    </>
  )
}