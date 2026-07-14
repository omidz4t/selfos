import { Link } from '@tanstack/react-router'

import { LinodeBrandIcon, linodeBrandColor } from '@/lib/linode-brand'
import { cn } from '@/lib/utils'

export function LinodeManagerCard() {
  return (
    <Link
      to="/servers/linode-manager"
      style={{ width: 225, height: 180, maxWidth: '100%', flex: 'none' }}
      className={cn(
        'group relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 shadow-xs transition-all',
        'hover:border-[#00b050]/35 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-[#00b050]/[0.06]"
      />
      <LinodeBrandIcon
        size="lg"
        aria-hidden
        className="pointer-events-none absolute -right-3 -bottom-3 opacity-[0.18] transition-opacity group-hover:opacity-[0.28]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-8 -bottom-8 size-44 rounded-full"
        style={{ backgroundColor: `${linodeBrandColor}12` }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 space-y-0.5">
        <span className="block text-base font-medium tracking-tight">
          Linode Manager
        </span>
        <span className="block text-xs text-muted-foreground">
          Live Linode instances
        </span>
      </div>
    </Link>
  )
}