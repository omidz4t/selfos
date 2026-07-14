import * as React from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'

import { useLinodeManagerAccounts } from '@/hooks/use-linode-manager'
import { LinodeBrandIcon } from '@/lib/linode-brand'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/servers/linode-manager/')({
  component: LinodeManagerIndexPage,
})

function LinodeManagerIndexPage() {
  const navigate = useNavigate()
  const { data: accounts = [], isLoading, error } = useLinodeManagerAccounts()

  React.useEffect(() => {
    if (isLoading || accounts.length === 0) {
      return
    }
    const first = accounts[0]
    navigate({
      to: '/servers/linode-manager/$accountId',
      params: { accountId: first.id },
      replace: true,
    })
  }, [accounts, isLoading, navigate])

  if (isLoading) {
    return null
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <h2 className="text-lg font-semibold">Linode Manager unavailable</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          Could not load Linode accounts. Check the API and try again.
        </p>
      </div>
    )
  }

  if (accounts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <LinodeBrandIcon size="lg" className="opacity-50" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">No Linode accounts</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Import a Linode account with an API token to browse live instances
            here.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/groups/$groupId" params={{ groupId: 'servers' }}>
            Browse servers
          </Link>
        </Button>
      </div>
    )
  }

  return null
}