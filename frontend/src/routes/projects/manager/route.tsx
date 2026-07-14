import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/projects/manager')({
  component: ProjectManagerRouteLayout,
})

function ProjectManagerRouteLayout() {
  return <Outlet />
}
