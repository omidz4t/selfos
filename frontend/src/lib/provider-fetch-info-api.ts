import { apiPost } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'

export type Provider = {
  id: string
  name: string
  website: string | null
  api_base_url: string | null
  favicon: string | null
  site_title: string | null
  site_description: string | null
  created_at: string
  updated_at: string
}

export type FetchProviderInfoResponse = {
  provider: Provider
}

export function fetchProviderInfo(providerId: string): Promise<FetchProviderInfoResponse> {
  return apiPost<FetchProviderInfoResponse>(
    `/api/v1/providers/${providerId}/fetch-info`,
    {},
  )
}

export function providerFetchInfoId(
  record: Record<string, unknown>,
): string | null {
  const recordId = entityIdFrom(record.id)
  if (!recordId) {
    return null
  }

  const hasUrl =
    Boolean(String(record.website ?? '').trim()) ||
    Boolean(String(record.api_base_url ?? '').trim())

  return hasUrl ? recordId : null
}

export type FetchAllProviderInfoResult = {
  succeeded: number
  failed: number
  total: number
}

export async function fetchAllProviderInfo(
  providerIds: string[],
): Promise<FetchAllProviderInfoResult> {
  let succeeded = 0
  let failed = 0

  for (const providerId of providerIds) {
    try {
      await fetchProviderInfo(providerId)
      succeeded += 1
    } catch {
      failed += 1
    }
  }

  return { succeeded, failed, total: providerIds.length }
}