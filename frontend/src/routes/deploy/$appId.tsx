import { createFileRoute, Link, notFound } from '@tanstack/react-router'

import { DeploymentFullPage } from '@/components/deployment-full-page'
import { findDeployApp } from '@/lib/deploy-apps'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/deploy/$appId')({
  beforeLoad: ({ params }) => {
    const appId = params.appId.trim().toLowerCase()
    if (!findDeployApp(appId)) {
      throw notFound()
    }
  },
  component: DeployAppPage,
  notFoundComponent: DeployAppNotFound,
})

function DeployAppNotFound() {
  const { appId } = Route.useParams()

  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="text-lg font-semibold">Deploy target not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        No deploy profile named{' '}
        <span className="font-medium text-foreground">{appId}</span> exists.
        Choose Madmail or Bedrud from the deploy hub.
      </p>
      <Button asChild variant="outline">
        <Link to="/deploy">Back to Deploy</Link>
      </Button>
    </div>
  )
}

function DeployAppPage() {
  const { appId: rawAppId } = Route.useParams()
  const appId = rawAppId.trim().toLowerCase()

  return <DeploymentFullPage appId={findDeployApp(appId)!.id} />
}