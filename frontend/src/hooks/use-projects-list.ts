import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'

export type ProjectListItem = {
  id: string
  name: string
  status: string
  description: string
  color: string
  record: Record<string, unknown>
}

function toProjectListItem(
  record: Record<string, unknown>,
): ProjectListItem | null {
  const id = entityIdFrom(record.id)
  if (!id) return null
  const name =
    (typeof record.name === 'string' && record.name.trim()) || id
  const status =
    (typeof record.status === 'string' && record.status.trim()) || 'active'
  const description =
    typeof record.description === 'string' ? record.description.trim() : ''
  const color =
    typeof record.color === 'string' ? record.color.trim() : ''
  return { id, name, status, description, color, record }
}

export function useProjectsList() {
  return useQuery({
    queryKey: ['section-list', 'projects'],
    queryFn: async (): Promise<ProjectListItem[]> => {
      const rows = await apiGet<Record<string, unknown>[]>('/api/v1/projects')
      const list = Array.isArray(rows) ? rows : []
      return list
        .map(toProjectListItem)
        .filter((row): row is ProjectListItem => row !== null)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
    },
    staleTime: 15_000,
  })
}
