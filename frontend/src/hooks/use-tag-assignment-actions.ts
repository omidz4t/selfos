import { useMutation, useQueryClient } from '@tanstack/react-query'
import { notify } from '@/lib/notifications'

import {
  fetchTagAssignments,
  removeTagAssignment,
  updateTagAssignment,
  type TagAssignment,
} from '@/form-builder/tags'

function invalidateTagQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  assignment: TagAssignment,
) {
  queryClient.invalidateQueries({ queryKey: ['section-list', 'tag-assignments'] })
  queryClient.invalidateQueries({ queryKey: ['section-list', 'tags'] })
  queryClient.invalidateQueries({ queryKey: ['tag-assignments'] })
  queryClient.invalidateQueries({ queryKey: ['tag-assignment-entities'] })
  queryClient.invalidateQueries({
    queryKey: ['entity-detail', 'tags', assignment.tag_id],
  })
  queryClient.invalidateQueries({
    queryKey: [
      'tag-assignments',
      assignment.taggable_type,
      assignment.taggable_id,
    ],
  })
  queryClient.invalidateQueries({
    queryKey: ['tag-assignments', 'section', assignment.taggable_type],
  })
}

export function useTagAssignmentActions() {
  const queryClient = useQueryClient()

  const removeMutation = useMutation({
    mutationFn: (assignment: TagAssignment) =>
      removeTagAssignment(assignment.id),
    onSuccess: (_data, assignment) => {
      invalidateTagQueries(queryClient, assignment)
    },
    onError: (error: Error) => notify.error(error.message),
  })

  const changeMutation = useMutation({
    mutationFn: async ({
      assignment,
      tagId,
    }: {
      assignment: TagAssignment
      tagId: string
    }) => {
      const existing = await fetchTagAssignments({
        taggable_type: assignment.taggable_type,
        taggable_id: assignment.taggable_id,
      })
      const conflict = existing.find(
        (item) => item.id !== assignment.id && item.tag_id === tagId,
      )
      if (conflict) {
        throw new Error('That tag is already assigned to this record')
      }

      return updateTagAssignment(assignment.id, { tag_id: tagId })
    },
    onSuccess: (updated) => {
      invalidateTagQueries(queryClient, updated)
    },
    onError: (error: Error) => notify.error(error.message),
  })

  return {
    untag: removeMutation.mutate,
    untagPending: removeMutation.isPending,
    changeTag: changeMutation.mutate,
    changeTagPending: changeMutation.isPending,
  }
}