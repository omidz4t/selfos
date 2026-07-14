import { apiPost } from '@/lib/api'

export type ImportedLocalKey = {
  key_name: string
  key_path: string
  person_key_id: string
  created: boolean
}

export type SyncMeLocalKeysResponse = {
  person_id: string
  person_name: string
  keys: ImportedLocalKey[]
}

export async function syncMeLocalKeys(): Promise<SyncMeLocalKeysResponse> {
  return apiPost<SyncMeLocalKeysResponse>('/api/v1/me/sync-local-keys', {})
}