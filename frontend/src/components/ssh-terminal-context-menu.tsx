import * as React from 'react'
import { useNavigate } from '@tanstack/react-router'
import { IconPlus } from '@tabler/icons-react'

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'

type SshTerminalContextMenuProps = {
  children: React.ReactNode
}

export function SshTerminalContextMenu({
  children,
}: SshTerminalContextMenuProps) {
  const navigate = useNavigate()

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <ContextMenuLabel>SSH Terminal</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => navigate({ to: '/ssh' })}>
          <IconPlus className="size-4" />
          New tab
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}