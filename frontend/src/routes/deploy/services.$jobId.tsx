import { createFileRoute } from '@tanstack/react-router'

import { DeploymentServiceDetailPage } from '@/components/deployment-service-detail-page'

export const Route = createFileRoute('/deploy/services/$jobId')({
  component: DeployServiceDetailRoute,
})

function DeployServiceDetailRoute() {
  const { jobId } = Route.useParams()
  return <DeploymentServiceDetailPage jobId={jobId} />
}