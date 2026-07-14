import { Link } from '@tanstack/react-router'
import { IconRocket } from '@tabler/icons-react'

import { cn } from '@/lib/utils'

export function DeployGroupCard() {
  return (
    <Link
      to="/deploy"
      style={{ width: 225, height: 180, maxWidth: '100%', flex: 'none' }}
      className={cn(
        'group relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 text-left shadow-xs transition-all',
        'hover:border-primary/35 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-primary/10"
      />
      <IconRocket
        aria-hidden
        className="pointer-events-none absolute -right-5 -bottom-5 size-44 text-primary/[0.14] transition-opacity group-hover:text-primary/[0.22]"
        stroke={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 space-y-0.5">
        <span className="block text-base font-medium tracking-tight text-primary">
          Deploy
        </span>
        <span className="block text-xs text-muted-foreground">
          Madmail or Bedrud on Linode
        </span>
      </div>
    </Link>
  )
}