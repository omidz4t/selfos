import { describe, expect, it } from 'vitest'

import type { DashboardServer } from '@/hooks/use-dashboard-servers'

import {
  coordinateKey,
  groupServersByLocation,
  spreadCoordinate,
  starRayPixels,
} from '@/lib/dashboard-map-clusters'

function server(
  id: string,
  latitude: number,
  longitude: number,
): DashboardServer {
  return {
    id,
    name: id,
    status: 'active',
    latitude,
    longitude,
  }
}

describe('dashboard-map-clusters', () => {
  it('groups servers that share coordinates', () => {
    const clusters = groupServersByLocation([
      server('a', 50.11, 8.68),
      server('b', 50.11, 8.68),
      server('c', 40.71, -74.0),
    ])

    expect(clusters).toHaveLength(2)
    expect(clusters.find((cluster) => cluster.servers.length === 2)?.servers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'a' }),
        expect.objectContaining({ id: 'b' }),
      ]),
    )
  })

  it('spreads coordinates in a ring', () => {
    const center: [number, number] = [50, 10]
    const first = spreadCoordinate(center, 0, 4, 0.1)
    const second = spreadCoordinate(center, 1, 4, 0.1)

    expect(first).not.toEqual(second)
    expect(coordinateKey(center)).toBe('50.00000,10.00000')
  })

  it('uses longer pixel rays for larger clusters', () => {
    expect(starRayPixels(4)).toBeGreaterThan(starRayPixels(2))
    expect(starRayPixels(4)).toBeGreaterThanOrEqual(200)
  })
})