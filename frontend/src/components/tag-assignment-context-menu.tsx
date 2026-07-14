import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { IconArrowsExchange, IconEye, IconX } from '@tabler/icons-react'

import {
  fetchTagAssignments,
  fetchTags,
  type TagAssignment,
} from '@/form-builder/tags'
import { useTagAssignmentActions } from '@/hooks/use-tag-assignment-actions'
import { recordTitle } from '@/form-builder/values'
import { copyText } from '@/lib/clipboard'
import { sectionForTaggableType } from '@/lib/entity-record-route'
import { TagPickerModal } from '@/components/tag-picker-modal'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'

type TagAssignmentContextMenuProps = {
  assignment: TagAssignment
  entityRecord?: Record<string, unknown> | null
  onOpenPage?: () => void
  children: React.ReactNode
}

export function TagAssignmentContextMenu({
  assignment,
  entityRecord,
  onOpenPage,
  children,
}: TagAssignmentContextMenuProps) {
  const [pickerOpen, setPickerOpen] = React.useState(false)
  const { untag, untagPending, changeTag, changeTagPending } =
    useTagAssignmentActions()

  const { data: tags = [] } = useQuery({
    queryKey: ['tags'],
    queryFn: fetchTags,
    staleTime: 30_000,
  })

  const { data: entityAssignments = [] } = useQuery({
    queryKey: [
      'tag-assignments',
      assignment.taggable_type,
      assignment.taggable_id,
    ],
    queryFn: () =>
      fetchTagAssignments({
        taggable_type: assignment.taggable_type,
        taggable_id: assignment.taggable_id,
      }),
    staleTime: 30_000,
  })

  const targetSection = sectionForTaggableType(assignment.taggable_type)
  const entityLabel = entityRecord
    ? recordTitle(entityRecord)
    : `Record #${assignment.taggable_id}`

  const excludedTagIds = new Set(
    entityAssignments
      .filter((item) => item.id !== assignment.id)
      .map((item) => item.tag_id),
  )
  excludedTagIds.add(assignment.tag_id)

  const hasChangeOptions = tags.some((tag) => !excludedTagIds.has(tag.id))

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
        <ContextMenuContent className="w-52">
          <ContextMenuLabel className="max-w-48 truncate">
            {entityLabel}
          </ContextMenuLabel>
          <ContextMenuSeparator />
          {onOpenPage ? (
            <ContextMenuItem onSelect={onOpenPage}>
              <IconEye className="size-4" />
              Open page
            </ContextMenuItem>
          ) : null}
          <ContextMenuItem
            disabled={untagPending}
            onSelect={() => untag(assignment)}
          >
            <IconX className="size-4" />
            Untag
          </ContextMenuItem>
          <ContextMenuItem
            disabled={changeTagPending || !hasChangeOptions}
            onSelect={() => setPickerOpen(true)}
          >
            <IconArrowsExchange className="size-4" />
            Change tag
          </ContextMenuItem>
          {targetSection ? (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem
                onSelect={() =>
                  copyText(
                    'Record path',
                    `/${targetSection.id}/${assignment.taggable_id}`,
                  )
                }
              >
                Copy record path
              </ContextMenuItem>
            </>
          ) : null}
        </ContextMenuContent>
      </ContextMenu>

      <TagPickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        tags={tags}
        assignedTagIds={excludedTagIds}
        title="Change tag"
        description="Select a different tag for this record"
        onSelect={(tagId) => changeTag({ assignment, tagId })}
        isPending={changeTagPending}
      />
    </>
  )
}