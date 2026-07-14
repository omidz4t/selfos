import { apiPatch } from '@/lib/api'

export function setPersonDefaultKey(personId: string, keyId: string | null) {
  return apiPatch<Record<string, unknown>>(
    `/api/v1/people/${personId}/default-key`,
    { key_id: keyId },
  )
}