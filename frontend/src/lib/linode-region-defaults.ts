import type { LinodeRegion } from '@/lib/linode-create-api'

export const DEFAULT_LINODE_REGION_ID = 'us-east'
export const SECONDARY_LINODE_REGION_ID = 'eu-central'

export function isFrankfurtRegion(region: LinodeRegion): boolean {
  const haystack = `${region.id} ${region.label ?? ''}`.toLowerCase()
  return (
    region.id === SECONDARY_LINODE_REGION_ID || haystack.includes('frankfurt')
  )
}

export function pickPreferredLinodeRegion(
  regions: LinodeRegion[],
): LinodeRegion | undefined {
  if (regions.length === 0) {
    return undefined
  }

  return (
    regions.find((region) => region.id === DEFAULT_LINODE_REGION_ID) ??
    regions.find((region) => region.id === SECONDARY_LINODE_REGION_ID) ??
    regions.find(isFrankfurtRegion) ??
    regions[0]
  )
}