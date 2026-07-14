import { createFileRoute } from '@tanstack/react-router'

import { DeploymentAppPicker } from '@/components/deployment-app-picker'
import { DeploymentHubNav } from '@/components/deployment-hub-nav'

export const Route = createFileRoute('/deploy/')({
  component: DeployPickerPage,
})

function DeployPickerPage() {
  return (
    <div className="flex min-w-0 flex-col gap-8 px-4 py-4 lg:px-6">
      <div className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">Deploy</h2>
          <p className="text-sm text-muted-foreground">
            Choose an application to deploy on a new Linode server.
          </p>
        </div>
        <DeploymentAppPicker />
      </div>
      <DeploymentHubNav />
    </div>
  )
}