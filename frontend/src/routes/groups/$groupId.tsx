import { createFileRoute, Link, notFound } from '@tanstack/react-router'

import { DeployGroupCard } from '@/components/deploy-group-card'
import { DnsManagerCard } from '@/components/dns-manager-card'
import { ArvanManagerCard } from '@/components/arvan-manager-card'
import { LinodeManagerCard } from '@/components/linode-manager-card'
import { RelationGraphCard } from '@/components/relation-graph-card'
import { FinanceAssetDashboardCard } from '@/components/finance-asset-dashboard'
import { FinanceCalendarCard } from '@/components/finance-calendar'
import { GroupSectionCards } from '@/components/group-section-cards'
import { findSectionGroup } from '@/lib/section-groups'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/groups/$groupId')({
  beforeLoad: ({ params }) => {
    const groupId = params.groupId.trim().toLowerCase()
    if (!findSectionGroup(groupId)) {
      throw notFound()
    }
  },
  component: GroupPage,
  notFoundComponent: GroupNotFound,
})

function GroupNotFound() {
  const { groupId } = Route.useParams()

  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="text-lg font-semibold">Group not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        No group named{' '}
        <span className="font-medium text-foreground">{groupId}</span> exists.
      </p>
      <Button asChild variant="outline">
        <Link to="/">Back to dashboard</Link>
      </Button>
    </div>
  )
}

function GroupPage() {
  const { groupId: rawGroupId } = Route.useParams()
  const groupId = rawGroupId.trim().toLowerCase()
  const group = findSectionGroup(groupId)!

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight">{group.label}</h2>
        <p className="text-sm text-muted-foreground">
          Choose a section to browse records.
        </p>
      </div>

      <GroupSectionCards
        groupId={groupId}
        prepend={
          groupId === 'meta' ? (
            <DeployGroupCard />
          ) : groupId === 'finance' ? (
            <>
              <FinanceAssetDashboardCard />
              <FinanceCalendarCard />
            </>
          ) : groupId === 'domains' ? (
            <DnsManagerCard />
          ) : groupId === 'servers' ? (
            <>
              <LinodeManagerCard />
              <ArvanManagerCard />
            </>
          ) : groupId === 'relations' ? (
            <RelationGraphCard />
          ) : null
        }
      />
    </div>
  )
}