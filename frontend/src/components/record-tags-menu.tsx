import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconPlus, IconTag, IconX } from '@tabler/icons-react'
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
import { isEntityId } from '@/lib/entity-id'
import {
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
} from '@/components/ui/context-menu'

type RecordTagsMenuProps = {
  taggableType?: string
  taggableId?: string
  assignments?: TagAssignment[]
  assignmentsLoading?: boolean
}

export function RecordTagsMenu({
  taggableType,
  taggableId,
  assignments: preloadedAssignments,
  assignmentsLoading: preloadedAssignmentsLoading,
}: RecordTagsMenuProps) {
  const queryClient = useQueryClient()
  const [pickerOpen, setPickerOpen] = React.useState(false)
  const enabled = Boolean(
    taggableType && taggableId !== undefined && isEntityId(taggableId),
  )
  const usesPreloadedAssignments = preloadedAssignments !== undefined

  const { data: tags = [], isLoading: tagsLoading } = useQuery({
    queryKey: ['tags'],
    queryFn: fetchTags,
    enabled,
    staleTime: 30_000,
  })

  const { data: fetchedAssignments = [], isLoading: fetchedAssignmentsLoading } =
    useQuery({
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
    ? (preloadedAssignments ?? [])
    : fetchedAssignments
  const assignmentsLoading = usesPreloadedAssignments
    ? Boolean(preloadedAssignmentsLoading)
    : fetchedAssignmentsLoading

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
    return null
  }

  const tagMap = new Map<string, Tag>(tags.map((tag) => [tag.id, tag]))
  const assignedTagIds = new Set(assignments.map((item) => item.tag_id))
  const hasAvailableTags = tags.some((tag) => !assignedTagIds.has(tag.id))
  const isLoading = tagsLoading || assignmentsLoading

  return (
    <>
      <ContextMenuSeparator />
      <ContextMenuLabel className="flex items-center gap-2">
        <IconTag className="size-3.5" />
        Tags
      </ContextMenuLabel>
      {isLoading ? (
        <ContextMenuItem disabled>Loading tags…</ContextMenuItem>
      ) : assignments.length === 0 ? (
        <ContextMenuItem disabled>No tags assigned</ContextMenuItem>
      ) : (
        assignments.map((assignment) => {
          const tag = tagMap.get(assignment.tag_id)
          return (
            <ContextMenuItem
              key={assignment.id}
              onSelect={() => removeMutation.mutate(assignment.id)}
            >
              <IconX className="size-4 text-muted-foreground" />
              {tag?.name ?? `Tag #${assignment.tag_id}`}
            </ContextMenuItem>
          )
        })
      )}
      <ContextMenuItem
        disabled={isLoading || !hasAvailableTags}
        onSelect={() => setPickerOpen(true)}
      >
        <IconPlus className="size-4" />
        Add tag
      </ContextMenuItem>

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