import { Link } from '@tanstack/react-router'

import { deployApps } from '@/lib/deploy-apps'
import { cn } from '@/lib/utils'

const PICK_CARD_WIDTH = 225
const PICK_CARD_HEIGHT = 180

export function DeploymentAppPicker() {
  return (
    <div className="flex min-w-0 flex-wrap gap-4">
      {deployApps.map((app) => (
        <Link
          key={app.id}
          to="/deploy/$appId"
          params={{ appId: app.id }}
          style={{
            width: PICK_CARD_WIDTH,
            height: PICK_CARD_HEIGHT,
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
          <app.icon
            aria-hidden
            className={cn(
              'pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]',
              app.accentClass,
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
              style={{ color: app.color }}
            >
              {app.label}
            </span>
            <p className="text-[0.72em] leading-snug text-muted-foreground">
              {app.description}
            </p>
          </div>
        </Link>
      ))}
    </div>
  )
}