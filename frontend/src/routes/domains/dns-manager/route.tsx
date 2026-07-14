import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/domains/dns-manager')({
  component: DnsManagerRouteLayout,
})

function DnsManagerRouteLayout() {
  return <Outlet />
}