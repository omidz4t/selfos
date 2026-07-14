import type { DomainGroupBy } from '@/hooks/use-domain-group-by'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@/components/ui/toggle-group'

type DomainGroupByToggleProps = {
  value: DomainGroupBy
  onChange: (mode: DomainGroupBy) => void
}

export function DomainGroupByToggle({
  value,
  onChange,
}: DomainGroupByToggleProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">Group by</span>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={value}
        onValueChange={(next) => {
          if (next === 'dns-manager' || next === 'provider' || next === 'domain') {
            onChange(next)
          }
        }}
      >
        <ToggleGroupItem value="dns-manager" className="px-2.5 text-xs">
          DNS manager
        </ToggleGroupItem>
        <ToggleGroupItem value="provider" className="px-2.5 text-xs">
          Provider
        </ToggleGroupItem>
        <ToggleGroupItem value="domain" className="px-2.5 text-xs">
          Domain
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}