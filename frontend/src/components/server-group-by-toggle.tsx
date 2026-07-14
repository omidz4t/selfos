import type { ServerGroupBy } from '@/hooks/use-server-group-by'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@/components/ui/toggle-group'

type ServerGroupByToggleProps = {
  value: ServerGroupBy
  onChange: (mode: ServerGroupBy) => void
}

export function ServerGroupByToggle({
  value,
  onChange,
}: ServerGroupByToggleProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">Group by</span>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={value}
        onValueChange={(next) => {
          if (next === 'server' || next === 'provider') {
            onChange(next)
          }
        }}
      >
        <ToggleGroupItem value="server" className="px-2.5 text-xs">
          Server
        </ToggleGroupItem>
        <ToggleGroupItem value="provider" className="px-2.5 text-xs">
          Provider
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}