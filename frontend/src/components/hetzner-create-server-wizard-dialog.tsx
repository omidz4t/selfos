import * as React from 'react'

import { HetznerCreateServerPanel } from '@/components/hetzner-create-server-panel'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import type { CreateHetznerServerResponse } from '@/lib/hetzner-create-api'
import {
  hetznerCreateDialogClassName,
  type HetznerCreateFormStepId,
} from '@/lib/hetzner-create-dialog-size'

export type HetznerCreateServerWizardProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId?: string
  initialAccountLabel?: string
  onBack?: () => void
  onCreated?: (result: CreateHetznerServerResponse) => void
}

export function HetznerCreateServerWizard({
  open,
  onOpenChange,
  accountId,
  initialAccountLabel,
  onBack,
  onCreated,
}: HetznerCreateServerWizardProps) {
  const [locked, setLocked] = React.useState(false)
  const [stepId, setStepId] = React.useState<HetznerCreateFormStepId | undefined>(
    undefined,
  )

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && locked) {
      return
    }
    if (!nextOpen) {
      setStepId(undefined)
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={hetznerCreateDialogClassName(stepId)}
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
        <HetznerCreateServerPanel
          active={open}
          accountId={accountId}
          initialAccountLabel={initialAccountLabel}
          onBack={onBack}
          onCreated={onCreated}
          onCancel={() => onOpenChange(false)}
          onBusyChange={setLocked}
          onStepChange={setStepId}
        />
      </DialogContent>
    </Dialog>
  )
}