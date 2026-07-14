import type { TagAssignmentGroupBy } from '@/hooks/use-tag-assignment-group-by'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@/components/ui/toggle-group'

type TagAssignmentGroupByToggleProps = {
  value: TagAssignmentGroupBy
  onChange: (mode: TagAssignmentGroupBy) => void
}

export function TagAssignmentGroupByToggle({
  value,
  onChange,
}: TagAssignmentGroupByToggleProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">Group by</span>
      <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      onValueChange={(next) => {
        if (next === 'entity' || next === 'tag') {
          onChange(next)
        }
      }}
    >
      <ToggleGroupItem value="entity" className="px-2.5 text-xs">
        Entity
      </ToggleGroupItem>
      <ToggleGroupItem value="tag" className="px-2.5 text-xs">
        Tag
      </ToggleGroupItem>
    </ToggleGroup>
    </div>
  )
}