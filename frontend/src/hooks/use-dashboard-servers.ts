import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'

export type DashboardServer = {
  id: string
  name: string
  hostname?: string | null
  region?: string | null
  country_code?: string | null
  latitude?: number | null
  longitude?: number | null
  status: string
}

export function useDashboardServers() {
  return useQuery({
    queryKey: ['dashboard-servers'],
    queryFn: () => apiGet<DashboardServer[]>('/api/v1/servers'),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchInterval: 60_000,
  })
}

export function serverCoordinates(
  server: DashboardServer,
): [number, number] | null {
  const lat = server.latitude
  const lng = server.longitude
  if (
    lat === null ||
    lat === undefined ||
    lng === null ||
    lng === undefined ||
    Number.isNaN(lat) ||
    Number.isNaN(lng)
  ) {
    return null
  }
  return [lat, lng]
}