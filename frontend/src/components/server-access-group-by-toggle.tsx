import type { ServerAccessGroupBy } from '@/lib/server-access-grouping'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@/components/ui/toggle-group'

type ServerAccessGroupByToggleProps = {
  value: ServerAccessGroupBy
  onChange: (mode: ServerAccessGroupBy) => void
}

export function ServerAccessGroupByToggle({
  value,
  onChange,
}: ServerAccessGroupByToggleProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">Group by</span>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={value}
        onValueChange={(next) => {
          if (next === 'server' || next === 'person') {
            onChange(next)
          }
        }}
      >
        <ToggleGroupItem value="server" className="px-2.5 text-xs">
          Server
        </ToggleGroupItem>
        <ToggleGroupItem value="person" className="px-2.5 text-xs">
          Person
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}