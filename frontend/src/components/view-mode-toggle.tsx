import { IconLayoutGrid, IconTable } from '@tabler/icons-react'

import type { ViewMode } from '@/hooks/use-view-mode'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@/components/ui/toggle-group'

type ViewModeToggleProps = {
  value: ViewMode
  onChange: (mode: ViewMode) => void
}

export function ViewModeToggle({ value, onChange }: ViewModeToggleProps) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      onValueChange={(next) => {
        if (next === 'table' || next === 'cards') {
          onChange(next)
        }
      }}
    >
      <ToggleGroupItem value="table" aria-label="Table view" title="Table view">
        <IconTable className="size-4" />
      </ToggleGroupItem>
      <ToggleGroupItem value="cards" aria-label="Card view" title="Card view">
        <IconLayoutGrid className="size-4" />
      </ToggleGroupItem>
    </ToggleGroup>
  )
}