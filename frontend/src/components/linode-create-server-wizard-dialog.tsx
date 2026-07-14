import * as React from 'react'

import { LinodeCreateServerPanel } from '@/components/linode-create-server-panel'
import {
  Dialog,
  DialogContent,
} from '@/components/ui/dialog'
import type { CreateLinodeInstanceResponse } from '@/lib/linode-create-api'
import {
  linodeCreateDialogClassName,
  type LinodeCreateFormStepId,
} from '@/lib/linode-create-dialog-size'

export type LinodeCreateServerWizardProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId?: string
  initialAccountLabel?: string
  onBack?: () => void
  onCreated?: (result: CreateLinodeInstanceResponse) => void
}

export function LinodeCreateServerWizard({
  open,
  onOpenChange,
  accountId,
  initialAccountLabel,
  onBack,
  onCreated,
}: LinodeCreateServerWizardProps) {
  const [locked, setLocked] = React.useState(false)
  const [stepId, setStepId] = React.useState<LinodeCreateFormStepId | undefined>(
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
        className={linodeCreateDialogClassName(stepId)}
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
        <LinodeCreateServerPanel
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