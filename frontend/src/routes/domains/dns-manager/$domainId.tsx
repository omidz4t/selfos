import { createFileRoute } from '@tanstack/react-router'

import { DnsManagerWorkspace } from '@/components/dns-manager-workspace'

export const Route = createFileRoute('/domains/dns-manager/$domainId')({
  component: DnsManagerDomainPage,
})

function DnsManagerDomainPage() {
  const { domainId } = Route.useParams()
  return <DnsManagerWorkspace domainId={domainId} />
}