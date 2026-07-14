import { createFileRoute } from '@tanstack/react-router'

import { DeploymentJobsPage } from '@/components/deployment-jobs-page'

export const Route = createFileRoute('/deploy/jobs/')({
  component: DeployJobsIndexRoute,
})

function DeployJobsIndexRoute() {
  return <DeploymentJobsPage />
}