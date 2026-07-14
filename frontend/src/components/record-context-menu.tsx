import * as React from 'react'
import { IconCopy, IconEye, IconRefresh, IconTrash } from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import { recordTitle } from '@/form-builder/values'
import type { Section } from '@/sections'
import { RecordTagsMenu } from '@/components/record-tags-menu'
import { copyText } from '@/lib/clipboard'
import { entityIdFrom } from '@/lib/entity-id'
import { redactSensitiveRecord } from '@/lib/sensitive-fields'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'

type RecordContextMenuProps = {
  section: Section
  record: Record<string, unknown>
  onView?: () => void
  onOpenPage?: () => void
  assignments?: TagAssignment[]
  assignmentsLoading?: boolean
  onDelete?: () => void
  onSync?: () => void
  syncLabel?: string
  children: React.ReactNode
}

export function RecordContextMenu({
  section,
  record,
  onView,
  onOpenPage,
  assignments,
  assignmentsLoading,
  onDelete,
  onSync,
  syncLabel = 'Sync from Linode',
  children,
}: RecordContextMenuProps) {
  const openPage = onOpenPage ?? onView
  const recordId =
    record.id !== undefined && record.id !== null ? String(record.id) : null
  const taggableId = entityIdFrom(record.id) ?? undefined

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <ContextMenuLabel className="max-w-48 truncate">
          {recordTitle(record)}
        </ContextMenuLabel>
        <ContextMenuSeparator />
        {openPage ? (
          <ContextMenuItem onSelect={openPage}>
            <IconEye className="size-4" />
            Open page
          </ContextMenuItem>
        ) : null}
        {recordId ? (
          <ContextMenuItem
            onSelect={() => copyText('Record ID', recordId)}
          >
            <IconCopy className="size-4" />
            Copy ID
          </ContextMenuItem>
        ) : null}
        <ContextMenuItem
          onSelect={() =>
            copyText(
              'Record JSON',
              JSON.stringify(redactSensitiveRecord(record), null, 2),
            )
          }
        >
          <IconCopy className="size-4" />
          Copy JSON
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={() =>
            copyText(
              'Record path',
              recordId ? `/${section.id}/${recordId}` : `/${section.id}`,
            )
          }
        >
          <IconCopy className="size-4" />
          Copy record path
        </ContextMenuItem>
        <RecordTagsMenu
          taggableType={section.taggableType}
          taggableId={taggableId}
          assignments={assignments}
          assignmentsLoading={assignmentsLoading}
        />
        {onSync ? (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={onSync}>
              <IconRefresh className="size-4" />
              {syncLabel}
            </ContextMenuItem>
          </>
        ) : null}
        {onDelete ? (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive" onSelect={onDelete}>
              <IconTrash className="size-4" />
              Delete
            </ContextMenuItem>
          </>
        ) : null}
      </ContextMenuContent>
    </ContextMenu>
  )
}