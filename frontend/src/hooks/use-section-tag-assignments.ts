import { useQuery } from '@tanstack/react-query'

import {
  fetchTagAssignments,
  type TagAssignment,
} from '@/form-builder/tags'

export function useSectionTagAssignments(taggableType?: string) {
  return useQuery({
    queryKey: ['tag-assignments', 'section', taggableType],
    queryFn: () =>
      fetchTagAssignments({
        taggable_type: taggableType,
      }),
    enabled: Boolean(taggableType),
    staleTime: 30_000,
  })
}

export function assignmentsByRecordId(
  assignments: TagAssignment[],
): Map<string, TagAssignment[]> {
  const map = new Map<string, TagAssignment[]>()
  for (const assignment of assignments) {
    const list = map.get(assignment.taggable_id) ?? []
    list.push(assignment)
    map.set(assignment.taggable_id, list)
  }
  return map
}