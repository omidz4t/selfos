import { createFileRoute } from '@tanstack/react-router'

import { DeploymentResultPage } from '@/components/deployment-result-page'

export const Route = createFileRoute('/deploy/jobs/$jobId/result')({
  component: DeployJobResultRoute,
})

function DeployJobResultRoute() {
  const { jobId } = Route.useParams()
  return <DeploymentResultPage jobId={jobId} />
}