import * as React from 'react'

import {
  DeploymentWizardPanel,
  deploymentWizardDialogClassName,
  type DeploymentView,
} from '@/components/deployment-wizard-panel'
import type { LinodeCreateFormStepId } from '@/lib/linode-create-dialog-size'
import { cn } from '@/lib/utils'

type DeploymentPageContentProps = {
  active: boolean
  onDeployed?: () => void
  className?: string
  variant?: 'dialog' | 'page'
}

export function DeploymentPageContent({
  active,
  onDeployed,
  className,
  variant = 'dialog',
}: DeploymentPageContentProps) {
  const [view, setView] = React.useState<DeploymentView>('picker')
  const [linodeCreateStepId, setLinodeCreateStepId] = React.useState<
    LinodeCreateFormStepId | undefined
  >(undefined)

  const handleViewChange = React.useCallback(
    (nextView: DeploymentView, nextLinodeCreateStepId?: LinodeCreateFormStepId) => {
      setView(nextView)
      setLinodeCreateStepId(nextLinodeCreateStepId)
    },
    [],
  )

  if (variant === 'page') {
    return (
      <DeploymentWizardPanel
        active={active}
        onDeployed={onDeployed}
        onViewChange={handleViewChange}
        variant="page"
      />
    )
  }

  return (
    <div
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-black/[0.08] bg-background shadow-xs dark:border-white/[0.08]',
        deploymentWizardDialogClassName(view, linodeCreateStepId),
        className,
      )}
    >
      <DeploymentWizardPanel
        active={active}
        onDeployed={onDeployed}
        onViewChange={handleViewChange}
        variant="dialog"
      />
    </div>
  )
}