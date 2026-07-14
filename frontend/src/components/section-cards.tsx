import {
  IconAlertTriangle,
  IconBrandCloudflare,
  IconDatabase,
  IconServer,
  IconUsers,
  IconWorld,
} from '@tabler/icons-react'

import { DashboardTileContextMenu } from '@/components/dashboard-tile-context-menu'
import type { DashboardStats } from '@/hooks/use-dashboard-stats'
import { cn } from '@/lib/utils'

export type DashboardTileId =
  | 'servers'
  | 'domains'
  | 'projects'
  | 'providers'
  | 'websites'
  | 'issues'

type SectionCardsProps = {
  stats?: DashboardStats
  activeTile?: DashboardTileId | null
  onTileClick?: (tile: DashboardTileId) => void
}

export function SectionCards({
  stats,
  activeTile,
  onTileClick,
}: SectionCardsProps) {
  const serverStatus = stats?.serverStatusCounts
  const activeServers = serverStatus?.active ?? 0
  const downServers =
    (serverStatus?.shutdown ?? 0) +
    (serverStatus?.inactive ?? 0) +
    (serverStatus?.deleted ?? 0)
  const expiringDomains = stats?.expiringDomainCount ?? 0
  const attentionCount = stats?.attentionCount ?? 0

  const cards: Array<{
    id: DashboardTileId
    label: string
    value: string
    detail: string
    icon: typeof IconDatabase
    tone?: 'destructive' | 'muted' | 'default'
  }> = [
    {
      id: 'servers',
      label: 'Servers',
      value: String(serverStatus?.total ?? 0),
      detail:
        downServers > 0
          ? `${activeServers} active · ${downServers} down`
          : `${activeServers} active`,
      icon: IconServer,
    },
    {
      id: 'domains',
      label: 'Domains',
      value: String(stats?.domainCount ?? 0),
      detail:
        expiringDomains > 0
          ? `${expiringDomains} expiring soon`
          : 'Registered domains',
      icon: IconBrandCloudflare,
      tone: expiringDomains > 0 ? 'destructive' : 'default',
    },
    {
      id: 'projects',
      label: 'Projects',
      value: String(stats?.projectCount ?? 0),
      detail: 'Infrastructure projects',
      icon: IconDatabase,
    },
    {
      id: 'providers',
      label: 'Provider Accounts',
      value: String(stats?.providerAccountCount ?? 0),
      detail: 'Cloud & DNS accounts',
      icon: IconUsers,
    },
    {
      id: 'websites',
      label: 'Websites',
      value: String(stats?.websiteCount ?? 0),
      detail: 'Tracked websites',
      icon: IconWorld,
    },
    {
      id: 'issues',
      label: 'Needs Attention',
      value: String(attentionCount),
      detail:
        attentionCount > 0
          ? 'Down servers, renewals, errors'
          : 'All clear',
      icon: IconAlertTriangle,
      tone: attentionCount > 0 ? 'destructive' : 'default',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
      {cards.map((card) => (
        <DashboardTileContextMenu
          key={card.id}
          label={card.label}
          onFocus={() => onTileClick?.(card.id)}
        >
          <button
            type="button"
            onClick={() => onTileClick?.(card.id)}
            className={cn(
              'h-full w-full rounded-lg border bg-card px-3 py-2.5 text-left shadow-xs transition-colors',
              'hover:border-primary/40 hover:bg-muted/20',
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
              activeTile === card.id &&
                'border-primary/50 bg-muted/30 ring-1 ring-primary/20',
              card.tone === 'destructive' &&
                'border-destructive/30 bg-destructive/5',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                {card.label}
              </span>
              <card.icon
                className={cn(
                  'size-3.5 shrink-0',
                  card.tone === 'destructive'
                    ? 'text-destructive'
                    : 'text-muted-foreground',
                )}
              />
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums">
              {card.value}
            </div>
            <div className="text-[11px] text-muted-foreground">{card.detail}</div>
          </button>
        </DashboardTileContextMenu>
      ))}
    </div>
  )
}