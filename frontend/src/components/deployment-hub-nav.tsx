import { Link } from '@tanstack/react-router'
import { IconHistory, IconServer2 } from '@tabler/icons-react'

import { cn } from '@/lib/utils'

const HUB_CARD_WIDTH = 225
const HUB_CARD_HEIGHT = 180

const hubLinks = [
  {
    id: 'jobs',
    label: 'Deployment jobs',
    description: 'Provisioning history and live logs.',
    to: '/deploy/jobs' as const,
    icon: IconHistory,
    color: '#64748b',
    accentClass: 'group-hover:text-slate-500/20',
  },
  {
    id: 'services',
    label: 'Deployed services',
    description: 'Running Madmail and Bedrud instances.',
    to: '/deploy/services' as const,
    icon: IconServer2,
    color: '#0f766e',
    accentClass: 'group-hover:text-teal-500/20',
  },
]

export function DeploymentHubNav() {
  return (
    <div className="space-y-3">
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold tracking-tight">Manage</h3>
        <p className="text-xs text-muted-foreground">
          Track jobs or open finished deployments.
        </p>
      </div>
      <div className="flex min-w-0 flex-wrap gap-4">
        {hubLinks.map((item) => (
          <Link
            key={item.id}
            to={item.to}
            style={{
              width: HUB_CARD_WIDTH,
              height: HUB_CARD_HEIGHT,
              maxWidth: '100%',
              flex: 'none',
            }}
            className={cn(
              'group relative flex h-[180px] w-[225px] max-w-full flex-none flex-col justify-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 text-left shadow-xs transition-all',
              'hover:border-primary/30 hover:shadow-sm',
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
            )}
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
            />
            <item.icon
              aria-hidden
              className={cn(
                'pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]',
                item.accentClass,
              )}
              stroke={1}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
            />
            <div className="relative z-10 space-y-1">
              <span
                className="text-base font-medium tracking-tight"
                style={{ color: item.color }}
              >
                {item.label}
              </span>
              <p className="text-[0.72em] leading-snug text-muted-foreground">
                {item.description}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}