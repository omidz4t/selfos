import { createFileRoute } from '@tanstack/react-router'

import { DeploymentProgressPage } from '@/components/deployment-progress-page'

export const Route = createFileRoute('/deploy/jobs/$jobId')({
  component: DeployJobProgressRoute,
})

function DeployJobProgressRoute() {
  const { jobId } = Route.useParams()
  return <DeploymentProgressPage jobId={jobId} />
}