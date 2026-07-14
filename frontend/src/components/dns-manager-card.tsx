import { Link } from '@tanstack/react-router'
import { IconBrandCloudflare } from '@tabler/icons-react'

import { cn } from '@/lib/utils'

export function DnsManagerCard() {
  return (
    <Link
      to="/domains/dns-manager"
      style={{ width: 225, height: 180, maxWidth: '100%', flex: 'none' }}
      className={cn(
        'group relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 shadow-xs transition-all',
        'hover:border-[#f38020]/35 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-[#f38020]/[0.06]"
      />
      <IconBrandCloudflare
        aria-hidden
        className="pointer-events-none absolute -right-5 -bottom-5 size-44 text-[#f38020]/[0.16] transition-opacity group-hover:text-[#f38020]/[0.24]"
        strokeWidth={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 space-y-0.5">
        <span className="block text-base font-medium tracking-tight">
          DNS Manager
        </span>
        <span className="block text-xs text-muted-foreground">
          Live Cloudflare, Porkbun &amp; Arvan DNS
        </span>
      </div>
    </Link>
  )
}