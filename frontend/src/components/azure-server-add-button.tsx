import * as React from 'react'
import {
  IconDatabaseImport,
  IconPencil,
  IconPlus,
} from '@tabler/icons-react'

import { AddModal } from '@/components/add-modal'
import { AzureAccountWizard } from '@/components/azure-account-wizard'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { AzureBrandIcon, azureBrandColor } from '@/lib/azure-brand'
import { cn } from '@/lib/utils'
import { findSection } from '@/sections'

type AzureServerAddView = 'picker' | 'manual-entry' | 'manual-import'

const serversSection = findSection('servers')!

type AzureServerAddButtonProps = {
  accountId: string
  initialAccountLabel?: string
  onCompleted?: () => void
  variant?: 'inline' | 'outline'
}

function AddOptionCard({
  label,
  description,
  icon: Icon,
  onSelect,
}: {
  label: string
  description: string
  icon: typeof IconPencil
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
      <div className="relative z-10 space-y-1">
        <span className="font-medium tracking-tight">{label}</span>
        <p className="text-[0.72em] leading-snug text-muted-foreground">
          {description}
        </p>
      </div>
      <Icon
        aria-hidden
        className="pointer-events-none absolute -right-[1.1em] -bottom-[1.1em] h-[8.25em] w-[8.25em] text-foreground/[0.08]"
        stroke={1}
      />
    </button>
  )
}

export function AzureServerAddButton({
  accountId,
  initialAccountLabel,
  onCompleted,
  variant = 'inline',
}: AzureServerAddButtonProps) {
  const [open, setOpen] = React.useState(false)
  const [view, setView] = React.useState<AzureServerAddView>('picker')

  React.useEffect(() => {
    if (!open) {
      setView('picker')
    }
  }, [open])

  const handleWizardOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setView('picker')
      setOpen(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant={variant === 'inline' ? 'ghost' : 'outline'}
        size={variant === 'inline' ? 'icon' : 'sm'}
        className={
          variant === 'inline'
            ? 'size-6 shrink-0 text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            : 'gap-1.5'
        }
        style={variant === 'outline' ? { color: azureBrandColor } : undefined}
        onClick={() => setOpen(true)}
        aria-label="Add server from Azure"
        title="Add server from Azure"
      >
        <IconPlus className={variant === 'inline' ? 'size-3.5' : 'size-4'} />
        {variant === 'outline' ? 'Add server' : null}
      </Button>

      <Dialog open={open && view === 'picker'} onOpenChange={setOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-[26em]">
          <DialogHeader className="space-y-2 border-b border-border/60 px-6 py-4 pr-12">
            <div className="flex items-center gap-2">
              <div
                className="flex size-8 items-center justify-center rounded-md"
                style={{
                  backgroundColor: `${azureBrandColor}22`,
                  color: azureBrandColor,
                }}
              >
                <AzureBrandIcon size="md" />
              </div>
              <div>
                <DialogTitle className="text-[15px] font-semibold tracking-tight">
                  Add server
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {initialAccountLabel
                    ? `Add a server on ${initialAccountLabel}.`
                    : 'Enter details or import from Azure.'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="grid gap-3 px-6 py-5 sm:grid-cols-2">
            <AddOptionCard
              label="Enter details"
              description="Create a server record with hostname, IP, and credentials."
              icon={IconPencil}
              onSelect={() => setView('manual-entry')}
            />
            <AddOptionCard
              label="Import existing"
              description="Fetch and link virtual machines on this account."
              icon={IconDatabaseImport}
              onSelect={() => setView('manual-import')}
            />
          </div>
        </DialogContent>
      </Dialog>

      <AddModal
        section={serversSection}
        open={open && view === 'manual-entry'}
        onOpenChange={handleWizardOpenChange}
        initialValues={{ azure_account_id: accountId }}
        onBack={() => setView('picker')}
        backLabel="add server"
        onCreated={() => onCompleted?.()}
      />

      <AzureAccountWizard
        variant="servers"
        open={open && view === 'manual-import'}
        onOpenChange={handleWizardOpenChange}
        initialAccountId={accountId}
        initialAccountLabel={initialAccountLabel}
        onBack={() => setView('picker')}
        onImported={onCompleted}
      />
    </>
  )
}