import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/servers/arvan-manager')({
  component: ArvanManagerRouteLayout,
})

function ArvanManagerRouteLayout() {
  return <Outlet />
}