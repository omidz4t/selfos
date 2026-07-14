import { Link } from '@tanstack/react-router'
import {
  IconAlertTriangle,
  IconCalendarEvent,
  IconServer,
} from '@tabler/icons-react'

import type { AttentionItem, DashboardStats } from '@/hooks/use-dashboard-stats'
import { SectionLink } from '@/components/section-link'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { cn } from '@/lib/utils'

type DashboardAttentionPanelProps = {
  stats?: DashboardStats
}

function attentionIcon(type: AttentionItem['type']) {
  switch (type) {
    case 'server-down':
      return IconServer
    case 'domain-expiring':
      return IconCalendarEvent
    case 'api-error':
      return IconAlertTriangle
  }
}

function attentionLabel(type: AttentionItem['type']): string {
  switch (type) {
    case 'server-down':
      return 'Server down'
    case 'domain-expiring':
      return 'Renewal'
    case 'api-error':
      return 'API error'
  }
}

function AttentionRow({ item }: { item: AttentionItem }) {
  const Icon = attentionIcon(item.type)

  const content = (
    <div
      className={cn(
        'flex items-start gap-2 rounded-md border px-2 py-1.5 text-xs transition-colors',
        item.severity === 'error'
          ? 'border-destructive/20 bg-destructive/5'
          : 'border-amber-500/20 bg-amber-500/5',
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 size-3.5 shrink-0',
          item.severity === 'error' ? 'text-destructive' : 'text-amber-600',
        )}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-medium">{item.label}</span>
          <Badge
            variant={item.severity === 'error' ? 'destructive' : 'secondary'}
            className="h-5 shrink-0 px-1.5 text-[10px]"
          >
            {attentionLabel(item.type)}
          </Badge>
        </div>
        {item.detail ? (
          <p className="truncate text-[11px] text-muted-foreground">
            {item.detail}
          </p>
        ) : null}
      </div>
    </div>
  )

  if (item.recordId) {
    return (
      <Link
        {...entityRecordRoute(item.sectionId, item.recordId)}
        className="block hover:opacity-90"
      >
        {content}
      </Link>
    )
  }

  return (
    <SectionLink sectionId={item.sectionId} className="block hover:opacity-90">
      {content}
    </SectionLink>
  )
}

export function DashboardAttentionPanel({ stats }: DashboardAttentionPanelProps) {
  const items = stats?.attentionItems ?? []
  const expiringDomains = stats?.expiringDomainCount ?? 0
  const serverStatus = stats?.serverStatusCounts
  const downServers =
    (serverStatus?.shutdown ?? 0) +
    (serverStatus?.inactive ?? 0) +
    (serverStatus?.deleted ?? 0)

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="gap-1 border-b px-4 py-3">
        <CardTitle className="text-sm">Needs Attention</CardTitle>
        <CardDescription className="text-xs">
          {items.length > 0
            ? `${downServers} down · ${expiringDomains} renewing soon`
            : 'No urgent items right now'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 px-4 py-3">
        {items.length > 0 ? (
          items.map((item) => <AttentionRow key={item.id} item={item} />)
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            All servers reachable and no renewals due in the next 30 days.
          </p>
        )}

        <div className="border-t pt-3">
          <Link
            to="/finance/calendar"
            className="text-xs text-muted-foreground hover:text-foreground hover:underline"
          >
            View finance calendar →
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}