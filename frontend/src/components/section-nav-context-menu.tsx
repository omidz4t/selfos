import * as React from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  IconCopy,
  IconExternalLink,
  IconPlus,
  IconWindowMaximize,
} from '@tabler/icons-react'

import { copyText } from '@/lib/clipboard'
import { useSectionPopup } from '@/hooks/use-section-popup'
import { sectionRoute } from '@/lib/section-route'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'

type SectionNavContextMenuProps = {
  sectionId: string
  title: string
  children: React.ReactNode
}

export function SectionNavContextMenu({
  sectionId,
  title,
  children,
}: SectionNavContextMenuProps) {
  const navigate = useNavigate()
  const { openSection } = useSectionPopup()

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <ContextMenuLabel>{title}</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={() => navigate(sectionRoute(sectionId))}
        >
          <IconExternalLink className="size-4" />
          Open
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => openSection(sectionId)}>
          <IconWindowMaximize className="size-4" />
          Open in popup
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() =>
            navigate(sectionRoute(sectionId, { add: '1' }))
          }
        >
          <IconPlus className="size-4" />
          Add {title}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={() => copyText('Path', `/${sectionId}`)}
        >
          <IconCopy className="size-4" />
          Copy path
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}