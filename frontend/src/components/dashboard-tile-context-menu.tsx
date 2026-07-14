import * as React from 'react'
import { IconFocusCentered } from '@tabler/icons-react'

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'

type DashboardTileContextMenuProps = {
  label: string
  onFocus?: () => void
  children: React.ReactNode
}

export function DashboardTileContextMenu({
  label,
  onFocus,
  children,
}: DashboardTileContextMenuProps) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        <ContextMenuLabel>{label}</ContextMenuLabel>
        {onFocus ? (
          <ContextMenuItem onSelect={onFocus}>
            <IconFocusCentered className="size-4" />
            Focus panel
          </ContextMenuItem>
        ) : null}
      </ContextMenuContent>
    </ContextMenu>
  )
}