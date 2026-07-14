import {
  serverCoordinates,
  type DashboardServer,
} from '@/hooks/use-dashboard-servers'

export type ServerCluster = {
  key: string
  center: [number, number]
  servers: DashboardServer[]
}

export function coordinateKey(coords: [number, number]): string {
  return `${coords[0].toFixed(5)},${coords[1].toFixed(5)}`
}

export function groupServersByLocation(servers: DashboardServer[]): ServerCluster[] {
  const groups = new Map<string, DashboardServer[]>()

  for (const server of servers) {
    const coordinates = serverCoordinates(server)
    if (!coordinates) {
      continue
    }

    const key = coordinateKey(coordinates)
    const current = groups.get(key) ?? []
    current.push(server)
    groups.set(key, current)
  }

  return Array.from(groups.entries()).map(([key, clusterServers]) => ({
    key,
    center: serverCoordinates(clusterServers[0])!,
    servers: clusterServers,
  }))
}

export type StarLayoutPoint = {
  server: DashboardServer
  position: [number, number]
  angle: number
}

export function clusterSpreadRadius(zoom: number, count: number): number {
  const base = 0.65 / 2 ** Math.max(zoom, 1)
  const sizeFactor = 1 + Math.min(count - 1, 8) * 0.12
  return Math.max(base * sizeFactor, 0.0015)
}

export function starRayPixels(count: number): number {
  const base = 168
  const perServer = Math.min(count - 1, 8) * 14
  return base + perServer
}

function starAngle(index: number, total: number): number {
  const base = (2 * Math.PI * index) / total - Math.PI / 2
  if (total === 4) {
    return base + Math.PI / 4
  }
  return base
}

function starRayLength(index: number, total: number, radius: number): number {
  if (total < 5) {
    return radius
  }
  return index % 2 === 0 ? radius : radius * 0.72
}

export function spreadCoordinate(
  center: [number, number],
  index: number,
  total: number,
  radius: number,
): [number, number] {
  if (total <= 1) {
    return center
  }

  const angle = starAngle(index, total)
  const effectiveRadius = starRayLength(index, total, radius)
  const latRadians = (center[0] * Math.PI) / 180
  const latOffset = effectiveRadius * Math.sin(angle)
  const lngOffset =
    (effectiveRadius * Math.cos(angle)) / Math.cos(latRadians)

  return [center[0] + latOffset, center[1] + lngOffset]
}

export type StarPointProjector = (
  center: [number, number],
  angle: number,
  distancePx: number,
) => [number, number]

export function buildStarLayout(
  cluster: ServerCluster,
  project: StarPointProjector,
): StarLayoutPoint[] {
  const rayPixels = starRayPixels(cluster.servers.length)
  const servers = [...cluster.servers].sort((left, right) =>
    left.name.localeCompare(right.name),
  )

  return servers.map((server, index) => {
    const angle = starAngle(index, servers.length)
    const distancePx = starRayLength(index, servers.length, rayPixels)
    return {
      server,
      angle,
      position: project(cluster.center, angle, distancePx),
    }
  })
}

export function findClusterForServer(
  clusters: ServerCluster[],
  serverId: string,
): ServerCluster | undefined {
  return clusters.find((cluster) =>
    cluster.servers.some((server) => server.id === serverId),
  )
}