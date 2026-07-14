import * as React from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'

import { useArvanManagerAccounts } from '@/hooks/use-arvan-manager'
import { ArvanBrandIcon } from '@/lib/arvan-brand'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/servers/arvan-manager/')({
  component: ArvanManagerIndexPage,
})

function ArvanManagerIndexPage() {
  const navigate = useNavigate()
  const { data: accounts = [], isLoading, error } = useArvanManagerAccounts()

  React.useEffect(() => {
    if (isLoading || accounts.length === 0) {
      return
    }
    const first = accounts[0]
    navigate({
      to: '/servers/arvan-manager/$accountId',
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
        <h2 className="text-lg font-semibold">Arvan Manager unavailable</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          Could not load Arvan accounts. Check the API and try again.
        </p>
      </div>
    )
  }

  if (accounts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <ArvanBrandIcon size="lg" className="opacity-50" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">No Arvan accounts</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Import an Arvan Cloud account with an API key to browse live servers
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