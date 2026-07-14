import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconPlus, IconX } from '@tabler/icons-react'
import { notify } from '@/lib/notifications'

import {
  assignTag,
  fetchTagAssignments,
  fetchTags,
  removeTagAssignment,
  type Tag,
  type TagAssignment,
} from '@/form-builder/tags'
import { TagPickerModal } from '@/components/tag-picker-modal'
import { Badge } from '@/components/ui/badge'
import { pastelAccentStyle } from '@/lib/app-colors'
import { isEntityId } from '@/lib/entity-id'
import { Button } from '@/components/ui/button'
type TagCellProps = {
  taggableType?: string
  taggableId?: string
  assignments?: TagAssignment[]
  assignmentsLoading?: boolean
}

export function TagCell({
  taggableType,
  taggableId,
  assignments: preloadedAssignments,
}: TagCellProps) {
  const queryClient = useQueryClient()
  const [pickerOpen, setPickerOpen] = React.useState(false)
  const enabled = Boolean(
    taggableType && taggableId !== undefined && isEntityId(taggableId),
  )
  const usesPreloadedAssignments = preloadedAssignments !== undefined

  const { data: tags = [] } = useQuery({
    queryKey: ['tags'],
    queryFn: fetchTags,
    enabled,
    staleTime: 30_000,
  })

  const { data: fetchedAssignments = [] } = useQuery({
      queryKey: ['tag-assignments', taggableType, taggableId],
      queryFn: () =>
        fetchTagAssignments({
          taggable_type: taggableType,
          taggable_id: taggableId,
        }),
      enabled: enabled && !usesPreloadedAssignments,
      staleTime: 30_000,
    })

  const assignments = usesPreloadedAssignments
    ? preloadedAssignments
    : fetchedAssignments
  function invalidateAssignments() {
    queryClient.invalidateQueries({
      queryKey: ['tag-assignments', 'section', taggableType],
    })
    queryClient.invalidateQueries({
      queryKey: ['tag-assignments', taggableType, taggableId],
    })
  }

  const assignMutation = useMutation({
    mutationFn: (tagId: string) =>
      assignTag(tagId, taggableType!, taggableId!),
    onSuccess: () => {
      invalidateAssignments()
    },
    onError: (error: Error) => notify.error(error.message),
  })

  const removeMutation = useMutation({
    mutationFn: (assignmentId: string) => removeTagAssignment(assignmentId),
    onSuccess: () => {
      invalidateAssignments()
    },
    onError: (error: Error) => notify.error(error.message),
  })

  if (!enabled) {
    return <span className="text-muted-foreground">—</span>
  }

  const tagMap = new Map<string, Tag>(tags.map((tag) => [tag.id, tag]))
  const assignedTagIds = new Set(assignments.map((item) => item.tag_id))
  const hasAvailableTags = tags.some((tag) => !assignedTagIds.has(tag.id))

  return (
    <>
      <div className="flex flex-wrap items-center gap-1">
        {assignments.map((assignment) => {
          const tag = tagMap.get(assignment.tag_id)
          return (
            <Badge
              key={assignment.id}
              variant="secondary"
              className="gap-1 pr-1"
              style={pastelAccentStyle(tag?.color)}
            >
              {tag?.name ?? `Tag #${assignment.tag_id}`}
              <button
                type="button"
                className="rounded-sm hover:bg-muted"
                onClick={() => removeMutation.mutate(assignment.id)}
                aria-label="Remove tag"
              >
                <IconX className="size-3" />
              </button>
            </Badge>
          )
        })}

        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-7 border-dashed"
          disabled={!hasAvailableTags || assignMutation.isPending}
          aria-label="Add tag"
          onClick={() => setPickerOpen(true)}
        >
          <IconPlus className="size-3.5" />
        </Button>
      </div>

      <TagPickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        tags={tags}
        assignedTagIds={assignedTagIds}
        onSelect={(tagId) => assignMutation.mutate(tagId)}
        isPending={assignMutation.isPending}
      />
    </>
  )
}