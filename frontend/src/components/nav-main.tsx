import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  IconCirclePlusFilled,
  IconDashboard,
  IconSearch,
  type Icon,
} from '@tabler/icons-react'

import { QuickCreateModal } from '@/components/quick-create-modal'
import { useCommandPalette } from '@/hooks/use-command-palette'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

export function NavMain({
  items,
}: {
  items: {
    title: string
    url: string
    icon?: Icon
    isActive?: boolean
  }[]
}) {
  const navigate = useNavigate()
  const { setOpen } = useCommandPalette()
  const [quickCreateOpen, setQuickCreateOpen] = React.useState(false)

  return (
    <SidebarGroup>
      <SidebarGroupContent className="flex flex-col gap-2">
        <SidebarMenu>
          <SidebarMenuItem className="flex items-center gap-2">
            <SidebarMenuButton
              tooltip="Quick Create"
              className="min-w-8 bg-primary text-primary-foreground duration-200 ease-linear hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
              onClick={() => setQuickCreateOpen(true)}
            >
              <IconCirclePlusFilled />
              <span>Quick Create</span>
            </SidebarMenuButton>
            <QuickCreateModal
              open={quickCreateOpen}
              onOpenChange={setQuickCreateOpen}
            />
            <Button
              size="icon"
              className="size-8 group-data-[collapsible=icon]:opacity-0"
              variant="outline"
              asChild
            >
              <Link to="/$sectionId" params={{ sectionId: 'tags' }}>
                <span className="sr-only">Tags</span>
                <span className="text-xs font-semibold">#</span>
              </Link>
            </Button>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.title}>
              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <SidebarMenuButton
                    asChild
                    tooltip={item.title}
                    isActive={item.isActive}
                  >
                    <Link
                      to={item.url}
                      activeOptions={{
                        exact: item.url === '/',
                        includeSearch: false,
                      }}
                      aria-current={item.isActive ? 'page' : undefined}
                    >
                      {item.icon && <item.icon />}
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </ContextMenuTrigger>
                <ContextMenuContent className="w-48">
                  <ContextMenuLabel>{item.title}</ContextMenuLabel>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    onSelect={() => navigate({ to: item.url })}
                  >
                    <IconDashboard className="size-4" />
                    Open
                  </ContextMenuItem>
                  {item.url === '/' ? (
                    <ContextMenuItem onSelect={() => setOpen(true)}>
                      <IconSearch className="size-4" />
                      Search
                      <ContextMenuShortcut>Ctrl K</ContextMenuShortcut>
                    </ContextMenuItem>
                  ) : null}
                </ContextMenuContent>
              </ContextMenu>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}