import { apiPost } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'

export type Website = {
  id: string
  name: string
  site_type: string
  url: string | null
  is_cloudflare: boolean
  api_base_url: string | null
  favicon: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export type FetchWebsiteInfoResponse = {
  website: Website
}

export function fetchWebsiteInfo(websiteId: string): Promise<FetchWebsiteInfoResponse> {
  return apiPost<FetchWebsiteInfoResponse>(
    `/api/v1/websites/${websiteId}/fetch-info`,
    {},
  )
}

export function websiteFetchInfoId(
  record: Record<string, unknown>,
): string | null {
  const recordId = entityIdFrom(record.id)
  if (!recordId) {
    return null
  }

  const hasUrl =
    Boolean(String(record.url ?? '').trim()) ||
    Boolean(String(record.api_base_url ?? '').trim())

  return hasUrl ? recordId : null
}

export type FetchAllWebsiteInfoResult = {
  succeeded: number
  failed: number
  total: number
}

export async function fetchAllWebsiteInfo(
  websiteIds: string[],
): Promise<FetchAllWebsiteInfoResult> {
  let succeeded = 0
  let failed = 0

  for (const websiteId of websiteIds) {
    try {
      await fetchWebsiteInfo(websiteId)
      succeeded += 1
    } catch {
      failed += 1
    }
  }

  return { succeeded, failed, total: websiteIds.length }
}