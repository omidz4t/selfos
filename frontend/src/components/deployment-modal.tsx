import { DeploymentPageContent } from '@/components/deployment-page-content'
import { Dialog, DialogContent } from '@/components/ui/dialog'

type DeploymentModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DeploymentModal({ open, onOpenChange }: DeploymentModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex w-auto max-w-[calc(100%-2rem)] gap-0 overflow-visible border-0 bg-transparent p-0 shadow-none"
        showCloseButton
      >
        <DeploymentPageContent
          active={open}
          onDeployed={() => onOpenChange(false)}
          className="shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]"
        />
      </DialogContent>
    </Dialog>
  )
}