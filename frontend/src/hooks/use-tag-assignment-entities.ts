import { useQueries } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { relationLabel } from '@/form-builder/values'
import type { TagAssignment } from '@/form-builder/tags'
import { entityIdFrom } from '@/lib/entity-id'
import { taggableTypes } from '@/relations'

export type EntityLookup = {
  label: string
  record: Record<string, unknown> | null
}

function entityKey(taggableType: string, taggableId: string): string {
  return `${taggableType}:${taggableId}`
}

export function useTagAssignmentEntities(assignments: TagAssignment[]) {
  const types = [
    ...new Set(assignments.map((assignment) => assignment.taggable_type)),
  ]

  const queries = useQueries({
    queries: types.map((type) => {
      const config = taggableTypes.find((entry) => entry.value === type)
      return {
        queryKey: ['tag-assignment-entities', type],
        queryFn: () =>
          apiGet<Record<string, unknown>[]>(config?.path ?? '/api/v1/tags'),
        enabled: Boolean(config?.path),
        staleTime: 30_000,
      }
    }),
  })

  const lookup = new Map<string, EntityLookup>()

  for (const type of types) {
    const config = taggableTypes.find((entry) => entry.value === type)
    const query = queries[types.indexOf(type)]
    const rows = query?.data ?? []

    for (const row of rows) {
      const id = entityIdFrom(row.id)
      if (!id || !config) {
        continue
      }
      lookup.set(entityKey(type, id), {
        label: relationLabel(row, config.labelFields),
        record: row,
      })
    }
  }

  const isLoading = queries.some((query) => query.isLoading)

  return { lookup, isLoading }
}