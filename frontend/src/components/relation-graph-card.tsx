import { Link } from '@tanstack/react-router'
import { IconShare3 } from '@tabler/icons-react'

import { RELATION_GRAPH_PATH } from '@/lib/relation-graph-path'
import { cn } from '@/lib/utils'

export function RelationGraphCard() {
  return (
    <Link
      to={RELATION_GRAPH_PATH}
      style={{ width: 225, height: 180, maxWidth: '100%', flex: 'none' }}
      className={cn(
        'group relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 shadow-xs transition-all',
        'hover:border-primary/35 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-primary/[0.06]"
      />
      <IconShare3
        aria-hidden
        className="pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-primary/[0.16]"
        strokeWidth={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 space-y-0.5">
        <span className="block text-base font-medium tracking-tight">
          Relation graph
        </span>
        <span className="block text-xs text-muted-foreground">
          Full database schema &amp; links
        </span>
      </div>
    </Link>
  )
}