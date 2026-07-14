import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/deploy')({
  component: DeployRouteLayout,
})

function DeployRouteLayout() {
  return <Outlet />
}