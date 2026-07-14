import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api'

export type Tag = {
  id: string
  name: string
  color?: string | null
  description?: string | null
  created_at: string
  updated_at: string
}

export type TagAssignment = {
  id: string
  tag_id: string
  taggable_type: string
  taggable_id: string
  assigned_by?: string | null
  notes?: string | null
  created_at: string
  updated_at: string
}

export async function fetchTags(): Promise<Tag[]> {
  return apiGet<Tag[]>('/api/v1/tags')
}

export async function createTag(data: {
  name: string
  color?: string
  description?: string
}): Promise<Tag> {
  return apiPost<Tag>('/api/v1/tags', data)
}

export async function fetchTagAssignments(filters?: {
  taggable_type?: string
  taggable_id?: string
  tag_id?: string
}): Promise<TagAssignment[]> {
  const params = new URLSearchParams()
  if (filters?.taggable_type) {
    params.set('taggable_type', filters.taggable_type)
  }
  if (filters?.taggable_id !== undefined) {
    params.set('taggable_id', filters.taggable_id)
  }
  if (filters?.tag_id !== undefined) {
    params.set('tag_id', filters.tag_id)
  }
  const query = params.toString()
  return apiGet<TagAssignment[]>(
    `/api/v1/tag-assignments${query ? `?${query}` : ''}`,
  )
}

export async function assignTag(
  tagId: string,
  taggableType: string,
  taggableId: string,
): Promise<TagAssignment> {
  return apiPost<TagAssignment>('/api/v1/tag-assignments', {
    tag_id: tagId,
    taggable_type: taggableType,
    taggable_id: taggableId,
  })
}

export async function updateTagAssignment(
  id: string,
  data: { tag_id: string },
): Promise<TagAssignment> {
  return apiPut<TagAssignment>(`/api/v1/tag-assignments/${id}`, data)
}

export async function removeTagAssignment(id: string): Promise<void> {
  await apiDelete(`/api/v1/tag-assignments/${id}`)
}