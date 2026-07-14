import * as React from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { IconBrandCloudflare } from '@tabler/icons-react'

import { useCloudflareDnsDomains } from '@/hooks/use-cloudflare-dns'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/domains/dns-manager/')({
  component: DnsManagerIndexPage,
})

function DnsManagerIndexPage() {
  const navigate = useNavigate()
  const { data: domains = [], isLoading, error } = useCloudflareDnsDomains()

  React.useEffect(() => {
    if (isLoading || domains.length === 0) {
      return
    }
    const first = domains[0]
    navigate({
      to: '/domains/dns-manager/$domainId',
      params: { domainId: first.id },
      replace: true,
    })
  }, [domains, isLoading, navigate])

  if (isLoading) {
    return null
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <h2 className="text-lg font-semibold">DNS Manager unavailable</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          Could not load Cloudflare-linked domains. Check the API and try again.
        </p>
      </div>
    )
  }

  if (domains.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <IconBrandCloudflare className="size-12 text-[#f38020]/50" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">No Cloudflare domains</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Link domains to a Cloudflare account and zone to manage live DNS
            records here.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/groups/$groupId" params={{ groupId: 'domains' }}>
            Browse domains
          </Link>
        </Button>
      </div>
    )
  }

  return null
}