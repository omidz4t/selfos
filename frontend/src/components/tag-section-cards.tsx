import { IconTag } from '@tabler/icons-react'

import type { Section } from '@/sections'
import { RecordContextMenu } from '@/components/record-context-menu'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DEFAULT_APP_COLOR, normalizeAppColor } from '@/lib/app-colors'
import { cn } from '@/lib/utils'

type TagSectionCardsProps = {
  rows: Record<string, unknown>[]
  section: Section
  onViewRecord?: (row: Record<string, unknown>) => void
}

function tagName(row: Record<string, unknown>): string {
  const name = String(row.name ?? '').trim()
  return name || 'Untitled tag'
}

function tagDescription(row: Record<string, unknown>): string | null {
  const text = String(row.description ?? '').trim()
  return text || null
}

function tagColor(row: Record<string, unknown>): string {
  return normalizeAppColor(
    String(row.color ?? '').trim() || DEFAULT_APP_COLOR,
  )
}

export function TagSectionCards({
  rows,
  section,
  onViewRecord,
}: TagSectionCardsProps) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        No tags yet. Create one to label your records.
      </div>
    )
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {rows.map((row, index) => {
        const name = tagName(row)
        const description = tagDescription(row)
        const color = tagColor(row)
        const card = (
          <Card
            className={cn(
              'group relative cursor-pointer gap-0 overflow-hidden border-border/70 py-0 transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md',
            )}
            style={{
              borderColor: `${color}33`,
            }}
            onClick={() => onViewRecord?.(row)}
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(ellipse 50% 40% at 100% 0%, ${color}14 0%, transparent 72%)`,
              }}
            />

            <CardHeader className="relative gap-3 px-4 pt-4 pb-2">
              <div className="flex items-start justify-between gap-2">
                <div
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl border shadow-xs"
                  style={{
                    borderColor: `${color}55`,
                    backgroundColor: `${color}1a`,
                    color,
                  }}
                >
                  <IconTag className="size-5" stroke={1.75} />
                </div>
                {row.id !== undefined && row.id !== null ? (
                  <Badge
                    variant="outline"
                    className="shrink-0 border-border/60 text-[10px] text-muted-foreground"
                  >
                    #{String(row.id)}
                  </Badge>
                ) : null}
              </div>
              <CardTitle className="line-clamp-2 text-base leading-snug font-semibold tracking-tight">
                {name}
              </CardTitle>
            </CardHeader>

            <CardContent className="relative px-4 pt-0 pb-4">
              <p
                className={cn(
                  'line-clamp-3 min-h-[3.75rem] text-sm leading-relaxed',
                  description
                    ? 'text-muted-foreground'
                    : 'text-muted-foreground/60 italic',
                )}
              >
                {description ?? 'No description'}
              </p>
              <div className="mt-3 flex items-center gap-2">
                <span
                  aria-hidden
                  className="size-3.5 rounded-full border border-border/50 shadow-xs"
                  style={{ backgroundColor: color }}
                />
                <span className="font-mono text-[11px] text-muted-foreground">
                  {color}
                </span>
              </div>
            </CardContent>
          </Card>
        )

        return (
          <RecordContextMenu
            key={String(row.id ?? index)}
            section={section}
            record={row}
            onView={onViewRecord ? () => onViewRecord(row) : undefined}
          >
            {card}
          </RecordContextMenu>
        )
      })}
    </div>
  )
}