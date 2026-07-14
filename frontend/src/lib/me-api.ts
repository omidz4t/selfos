import { apiGet, apiPost } from '@/lib/api'

export type MePerson = {
  person_id: string
  person_name: string
}

export type GeneratedMeSshKey = {
  person_key_id: string
  person_id: string
  key_name: string
  key_type: string
  public_key: string
  created: boolean
}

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

export function fetchMePerson() {
  return apiGet<MePerson>('/api/v1/me')
}

export function generateMeSshKey(keyName?: string) {
  return apiPost<GeneratedMeSshKey>('/api/v1/me/generate-ssh-key', {
    key_name: keyName?.trim() || undefined,
  })
}

export function syncMeLocalKeys() {
  return apiPost<SyncMeLocalKeysResponse>('/api/v1/me/sync-local-keys', {})
}