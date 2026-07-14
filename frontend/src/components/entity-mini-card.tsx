import { formatCellValue, recordTitle } from '@/form-builder/values'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type EntityMiniCardProps = {
  record: Record<string, unknown>
  fields: Array<{ key: string; label?: string }>
  badge?: string
  subtitle?: string
}

export function EntityMiniCard({
  record,
  fields,
  badge,
  subtitle,
}: EntityMiniCardProps) {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="gap-1 border-b px-3 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="line-clamp-2 text-sm leading-snug font-medium">
            {recordTitle(record)}
          </CardTitle>
          {badge ? (
            <Badge variant="secondary" className="shrink-0 text-[10px]">
              {badge}
            </Badge>
          ) : null}
        </div>
        {subtitle ? (
          <p className="text-[11px] text-muted-foreground">{subtitle}</p>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-1.5 px-3 py-2.5">
        {fields.map(({ key, label }) => (
          <div
            key={key}
            className="flex items-start justify-between gap-2 text-[11px]"
          >
            <span className="shrink-0 text-muted-foreground capitalize">
              {label ?? key.replace(/_/g, ' ')}
            </span>
            <span className="truncate text-right font-medium">
              {formatCellValue(key, record[key])}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}