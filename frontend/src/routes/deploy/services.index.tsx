import { createFileRoute } from '@tanstack/react-router'

import { DeploymentServicesPage } from '@/components/deployment-services-page'

export const Route = createFileRoute('/deploy/services/')({
  component: DeployServicesIndexRoute,
})

function DeployServicesIndexRoute() {
  return <DeploymentServicesPage />
}