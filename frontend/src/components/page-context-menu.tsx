import * as React from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useRouteChange } from '@/hooks/use-route-change'
import {
  IconDashboard,
  IconRefresh,
  IconSearch,
} from '@tabler/icons-react'

import { SshTerminalContextMenu } from '@/components/ssh-terminal-context-menu'
import { useCommandPalette } from '@/hooks/use-command-palette'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { isDeployFullHeightPath, isSshAreaPath } from '@/lib/page-transition-key'
import { cn } from '@/lib/utils'

type PageContextMenuProps = {
  children: React.ReactNode
}

export function PageContextMenu({ children }: PageContextMenuProps) {
  const navigate = useNavigate()
  const { setOpen } = useCommandPalette()
  useRouteChange()
  const currentPathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const sshArea = isSshAreaPath(currentPathname)
  const deployFullHeight = isDeployFullHeightPath(currentPathname)
  const fixedViewport = sshArea || deployFullHeight

  const content = (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col overflow-x-hidden',
          fixedViewport
            ? 'overflow-hidden'
            : 'overflow-y-auto overscroll-y-contain',
        )}
      >
        {children}
      </div>
    </div>
  )

  if (sshArea) {
    return <SshTerminalContextMenu>{content}</SshTerminalContextMenu>
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{content}</ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <ContextMenuLabel>SelfOS</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => navigate({ to: '/' })}>
          <IconDashboard className="size-4" />
          Dashboard
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => setOpen(true)}>
          <IconSearch className="size-4" />
          Search
          <ContextMenuShortcut>Ctrl K</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => window.location.reload()}>
          <IconRefresh className="size-4" />
          Refresh page
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}