import {
  IconDatabase,
  IconFolder,
  IconLayoutGrid,
} from '@tabler/icons-react'

import type { SshPickerViewMode } from '@/hooks/use-ssh-picker-view-mode'
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@/components/ui/toggle-group'

type SshPickerViewToggleProps = {
  value: SshPickerViewMode
  onChange: (mode: SshPickerViewMode) => void
}

export function SshPickerViewToggle({
  value,
  onChange,
}: SshPickerViewToggleProps) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      onValueChange={(next) => {
        if (
          next === 'servers' ||
          next === 'projects' ||
          next === 'project-folders'
        ) {
          onChange(next)
        }
      }}
    >
      <ToggleGroupItem
        value="servers"
        aria-label="Server cards"
        title="Server cards"
      >
        <IconLayoutGrid className="size-4" />
      </ToggleGroupItem>
      <ToggleGroupItem
        value="projects"
        aria-label="Project view"
        title="Project view"
      >
        <IconDatabase className="size-4" />
      </ToggleGroupItem>
      <ToggleGroupItem
        value="project-folders"
        aria-label="Project folders"
        title="Project folders"
      >
        <IconFolder className="size-4" />
      </ToggleGroupItem>
    </ToggleGroup>
  )
}