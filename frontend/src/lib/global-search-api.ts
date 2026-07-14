import { apiGet } from '@/lib/api'

export type GlobalSearchServerHit = {
  id: string
  name: string
  hostname?: string | null
  ipv4?: string | null
  region?: string | null
  status: string
  latitude?: number | null
  longitude?: number | null
}

export type GlobalSearchDomainHit = {
  id: string
  name: string
  status?: string | null
}

export type GlobalSearchWebsiteHit = {
  id: string
  name: string
  url?: string | null
}

export type GlobalSearchProjectHit = {
  id: string
  name: string
  status: string
}

export type GlobalSearchPersonHit = {
  id: string
  full_name: string
  email?: string | null
}

export type GlobalSearchResponse = {
  query: string
  servers: GlobalSearchServerHit[]
  domains: GlobalSearchDomainHit[]
  websites: GlobalSearchWebsiteHit[]
  projects: GlobalSearchProjectHit[]
  people: GlobalSearchPersonHit[]
}

export function fetchGlobalSearch(query: string) {
  const params = new URLSearchParams({ q: query.trim() })
  return apiGet<GlobalSearchResponse>(`/api/v1/search?${params}`)
}

export function globalSearchHasResults(response: GlobalSearchResponse): boolean {
  return (
    response.servers.length > 0 ||
    response.domains.length > 0 ||
    response.websites.length > 0 ||
    response.projects.length > 0 ||
    response.people.length > 0
  )
}

export function serverHasMapCoordinates(
  server: Pick<GlobalSearchServerHit, 'latitude' | 'longitude'>,
): boolean {
  return (
    typeof server.latitude === 'number' &&
    Number.isFinite(server.latitude) &&
    typeof server.longitude === 'number' &&
    Number.isFinite(server.longitude)
  )
}