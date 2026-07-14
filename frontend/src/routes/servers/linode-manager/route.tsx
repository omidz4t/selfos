import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/servers/linode-manager')({
  component: LinodeManagerRouteLayout,
})

function LinodeManagerRouteLayout() {
  return <Outlet />
}