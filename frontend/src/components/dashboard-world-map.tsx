import * as React from 'react'

import { IconMapPin, IconSearch, IconServer } from '@tabler/icons-react'
import L from 'leaflet'
import { useTheme } from 'next-themes'
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet'

import {
  serverCoordinates,
  useDashboardServers,
  type DashboardServer,
} from '@/hooks/use-dashboard-servers'
import {
  assignmentsByRecordId,
  useSectionTagAssignments,
} from '@/hooks/use-section-tag-assignments'
import { isEntityId } from '@/lib/entity-id'
import {
  isServerUnavailable,
  normalizeServerStatus,
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import { findSection } from '@/sections'
import { RecordContextMenu } from '@/components/record-context-menu'
import { RecordDetailModal } from '@/components/record-detail-modal'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  buildStarLayout,
  findClusterForServer,
  groupServersByLocation,
  type ServerCluster,
} from '@/lib/dashboard-map-clusters'
import { cn } from '@/lib/utils'

import 'leaflet/dist/leaflet.css'

const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'

const TILE_URLS = {
  light: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
  dark: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
} as const

const COUNTRY_ZOOM = 5
const CLUSTER_ZOOM = 9

function useMapReady<T extends HTMLElement>() {
  const ref = React.useRef<T>(null)
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setReady(width > 0 && height > 0)
    })

    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return { ref, ready }
}

function useCssVar(name: string) {
  const { resolvedTheme } = useTheme()
  const [value, setValue] = React.useState('')

  React.useEffect(() => {
    const nextValue = getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim()
    setValue(nextValue)
  }, [name, resolvedTheme])

  return value
}

function markerColor(status: string, colors: Record<string, string>) {
  const normalized = normalizeServerStatus(status)
  if (normalized === 'active') {
    return colors.primary
  }
  if (isServerUnavailable(normalized)) {
    return colors.destructive
  }
  return colors.mutedForeground
}

function starPointStatusClass(status: string): string {
  const normalized = normalizeServerStatus(status)
  if (normalized === 'active') {
    return 'is-active'
  }
  if (isServerUnavailable(normalized)) {
    return 'is-down'
  }
  return 'is-other'
}

function escapeMarkerHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function ResizeMap() {
  const map = useMap()

  React.useEffect(() => {
    const container = map.getContainer().parentElement
    if (!container) {
      return
    }

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false })
    })

    observer.observe(container)
    map.invalidateSize({ animate: false })

    return () => observer.disconnect()
  }, [map])

  return null
}

function MapFlyTo({
  target,
  requestId,
  zoom = COUNTRY_ZOOM,
}: {
  target: [number, number] | null
  requestId: number
  zoom?: number
}) {
  const map = useMap()

  React.useEffect(() => {
    if (!target) {
      return
    }
    map.flyTo(target, zoom, { duration: 0.75 })
  }, [map, target, requestId, zoom])

  return null
}

function MapClickCollapse({
  active,
  onCollapse,
}: {
  active: boolean
  onCollapse: () => void
}) {
  useMapEvents({
    click: () => {
      if (active) {
        onCollapse()
      }
    },
  })

  return null
}

function ThemeTileLayer() {
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  return (
    <TileLayer
      key={isDark ? 'dark' : 'light'}
      attribution={TILE_ATTRIBUTION}
      url={isDark ? TILE_URLS.dark : TILE_URLS.light}
    />
  )
}

function ServerMapMarker({
  server,
  colors,
  selected,
  position,
  onSelect,
}: {
  server: DashboardServer
  colors: Record<string, string>
  selected: boolean
  position?: [number, number]
  onSelect?: (server: DashboardServer) => void
}) {
  const coordinates = position ?? serverCoordinates(server)
  if (!coordinates) {
    return null
  }

  const label = [
    server.name,
    server.hostname,
    [server.region, server.country_code].filter(Boolean).join(' · ') ||
      'Unknown region',
  ]
    .filter(Boolean)
    .join(' — ')

  const fill = markerColor(server.status, colors)

  return (
    <>
      <CircleMarker
        center={coordinates}
        radius={selected ? 18 : 14}
        pathOptions={{
          fillColor: fill,
          fillOpacity: selected ? 0.28 : 0.18,
          stroke: false,
        }}
      />
      <CircleMarker
        center={coordinates}
        radius={selected ? 7 : 5}
        pathOptions={{
          fillColor: fill,
          fillOpacity: 1,
          color: colors.background,
          weight: selected ? 2 : 1.5,
        }}
        eventHandlers={
          onSelect
            ? {
                click: (event) => {
                  L.DomEvent.stopPropagation(event)
                  onSelect(server)
                },
              }
            : undefined
        }
      >
        <Tooltip direction="top" offset={[0, -6]} opacity={1}>
          <span className="text-xs font-medium">{label}</span>
        </Tooltip>
      </CircleMarker>
    </>
  )
}

function ClusterCountMarker({
  cluster,
  expanded,
  colors,
  onToggle,
}: {
  cluster: ServerCluster
  expanded: boolean
  colors: Record<string, string>
  onToggle: () => void
}) {
  const icon = React.useMemo(
    () =>
      L.divIcon({
        className: cn(
          'dashboard-map-cluster-icon',
          expanded && 'is-expanded',
        ),
        html: `<span>${cluster.servers.length}</span>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      }),
    [cluster.servers.length, expanded],
  )

  return (
    <>
      <CircleMarker
        center={cluster.center}
        radius={expanded ? 22 : 18}
        pathOptions={{
          fillColor: colors.primary,
          fillOpacity: expanded ? 0.12 : 0.22,
          stroke: false,
        }}
      />
      <Marker
        position={cluster.center}
        icon={icon}
        eventHandlers={{
          click: (event) => {
            L.DomEvent.stopPropagation(event)
            onToggle()
          },
        }}
      >
        <Tooltip direction="top" offset={[0, -14]} opacity={1}>
          <span className="text-xs font-medium">
            {expanded
              ? 'Click to collapse'
              : `${cluster.servers.length} servers — click to expand`}
          </span>
        </Tooltip>
      </Marker>
    </>
  )
}

function StarPointMarker({
  server,
  position,
  selected,
  onSelect,
}: {
  server: DashboardServer
  position: [number, number]
  selected: boolean
  onSelect: (server: DashboardServer) => void
}) {
  const statusClass = starPointStatusClass(server.status)
  const icon = React.useMemo(
    () =>
      L.divIcon({
        className: cn('dashboard-map-star-point', selected && 'is-selected'),
        html: `<button type="button" aria-label="${escapeMarkerHtml(server.name)}">
          <span class="star-point-dot ${statusClass}"></span>
          <span class="star-point-name">${escapeMarkerHtml(server.name)}</span>
        </button>`,
        iconSize: [152, 28],
        iconAnchor: [76, 14],
      }),
    [selected, server.name, statusClass],
  )

  const detail = [
    server.name,
    server.hostname,
    serverStatusLabel(server.status),
    [server.region, server.country_code].filter(Boolean).join(' · '),
  ]
    .filter(Boolean)
    .join(' — ')

  return (
    <Marker
      position={position}
      icon={icon}
      zIndexOffset={selected ? 1200 : 1000}
      eventHandlers={{
        click: (event) => {
          L.DomEvent.stopPropagation(event)
          onSelect(server)
        },
      }}
    >
      <Tooltip direction="top" offset={[0, -10]} opacity={1}>
        <span className="text-xs font-medium">{detail}</span>
      </Tooltip>
    </Marker>
  )
}

function ExpandedClusterMarkers({
  cluster,
  colors,
  selectedServerId,
  onSelectServer,
}: {
  cluster: ServerCluster
  colors: Record<string, string>
  selectedServerId: string | null
  onSelectServer: (server: DashboardServer) => void
}) {
  const map = useMap()
  const [layoutRevision, setLayoutRevision] = React.useState(0)

  React.useEffect(() => {
    const refreshLayout = () => setLayoutRevision((current) => current + 1)
    map.on('zoomend', refreshLayout)
    map.on('moveend', refreshLayout)
    return () => {
      map.off('zoomend', refreshLayout)
      map.off('moveend', refreshLayout)
    }
  }, [map])

  const starPoints = React.useMemo(() => {
    const project = (
      center: [number, number],
      angle: number,
      distancePx: number,
    ): [number, number] => {
      const centerPoint = map.latLngToContainerPoint(center)
      const endPoint = L.point(
        centerPoint.x + distancePx * Math.cos(angle),
        centerPoint.y + distancePx * Math.sin(angle),
      )
      const latLng = map.containerPointToLatLng(endPoint)
      return [latLng.lat, latLng.lng]
    }

    return buildStarLayout(cluster, project)
  }, [cluster, map, layoutRevision])

  return (
    <>
      <CircleMarker
        center={cluster.center}
        radius={12}
        pathOptions={{
          fillColor: colors.primary,
          fillOpacity: 0.16,
          color: colors.primary,
          weight: 2.5,
          opacity: 1,
        }}
      />
      {starPoints.map(({ server, position }) => (
        <Polyline
          key={`line:${server.id}`}
          positions={[cluster.center, position]}
          pathOptions={{
            color: colors.primary,
            weight: selectedServerId === server.id ? 3.5 : 2.75,
            opacity: selectedServerId === server.id ? 1 : 0.82,
            lineCap: 'round',
          }}
        />
      ))}
      {starPoints.map(({ server, position }) => (
        <StarPointMarker
          key={server.id}
          server={server}
          position={position}
          selected={server.id === selectedServerId}
          onSelect={onSelectServer}
        />
      ))}
    </>
  )
}

function DashboardMapMarkers({
  clusters,
  colors,
  selectedServerId,
  expandedClusterKey,
  onClusterToggle,
  onSelectServer,
}: {
  clusters: ServerCluster[]
  colors: Record<string, string>
  selectedServerId: string | null
  expandedClusterKey: string | null
  onClusterToggle: (cluster: ServerCluster) => void
  onSelectServer: (server: DashboardServer) => void
}) {
  return (
    <>
      {clusters.map((cluster) => {
        if (cluster.servers.length === 1) {
          const server = cluster.servers[0]
          return (
            <ServerMapMarker
              key={cluster.key}
              server={server}
              colors={colors}
              selected={server.id === selectedServerId}
              onSelect={onSelectServer}
            />
          )
        }

        const expanded = expandedClusterKey === cluster.key

        return (
          <React.Fragment key={cluster.key}>
            {expanded ? (
              <ExpandedClusterMarkers
                cluster={cluster}
                colors={colors}
                selectedServerId={selectedServerId}
                onSelectServer={onSelectServer}
              />
            ) : null}
            <ClusterCountMarker
              cluster={cluster}
              expanded={expanded}
              colors={colors}
              onToggle={() => onClusterToggle(cluster)}
            />
          </React.Fragment>
        )
      })}
    </>
  )
}

function ServerListItem({
  server,
  selected,
  onSelect,
  onView,
}: {
  server: DashboardServer
  selected: boolean
  onSelect: (server: DashboardServer) => void
  onView: (server: DashboardServer) => void
}) {
  const hasLocation = serverCoordinates(server) !== null
  const serversSection = findSection('servers')

  const row = (
    <button
      type="button"
      onClick={(event) => {
        if (event.altKey) {
          onView(server)
          return
        }
        onSelect(server)
      }}
      className={cn(
        'flex w-full items-start gap-2 rounded-md border px-2 py-1.5 text-left transition-colors',
        selected
          ? 'border-primary/40 bg-primary/5'
          : 'border-transparent hover:border-border hover:bg-muted/40',
        !hasLocation && 'cursor-default opacity-80',
      )}
    >
      <IconServer className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-medium">{server.name}</span>
          <Badge
            variant={serverStatusVariant(server.status)}
            className="h-5 shrink-0 px-1.5 text-[10px]"
          >
            {serverStatusLabel(server.status)}
          </Badge>
        </div>
        <p className="truncate text-[11px] text-muted-foreground">
          {server.hostname || 'No hostname'}
          {server.region ? ` · ${server.region}` : ''}
        </p>
      </div>
      {hasLocation ? (
        <IconMapPin
          className={cn(
            'mt-0.5 size-3.5 shrink-0',
            selected ? 'text-primary' : 'text-muted-foreground',
          )}
        />
      ) : (
        <span className="mt-0.5 text-[10px] text-muted-foreground">—</span>
      )}
    </button>
  )

  const content =
    !serversSection ? (
      row
    ) : (
      <RecordContextMenu
        section={serversSection}
        record={server as unknown as Record<string, unknown>}
        onView={() => onView(server)}
      >
        {row}
      </RecordContextMenu>
    )

  return (
    <div data-server-id={server.id} className="scroll-mt-2 scroll-mb-2">
      {content}
    </div>
  )
}

function filterServers(servers: DashboardServer[], query: string) {
  const normalized = query.trim().toLowerCase()
  if (!normalized) {
    return servers
  }

  return servers.filter((server) => {
    const haystack = [
      server.name,
      server.hostname,
      server.region,
      server.country_code,
      server.status,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return haystack.includes(normalized)
  })
}

function scrollServerListItemIntoView(
  container: HTMLDivElement | null,
  serverId: string,
) {
  if (!container) {
    return
  }

  const item = container.querySelector<HTMLElement>(
    `[data-server-id="${CSS.escape(serverId)}"]`,
  )
  if (!item) {
    return
  }

  const itemTop = item.offsetTop
  const itemBottom = itemTop + item.offsetHeight
  const viewTop = container.scrollTop
  const viewBottom = viewTop + container.clientHeight
  const padding = 8

  if (itemTop < viewTop + padding) {
    container.scrollTo({
      top: Math.max(itemTop - padding, 0),
      behavior: 'smooth',
    })
    return
  }

  if (itemBottom > viewBottom - padding) {
    container.scrollTo({
      top: itemBottom - container.clientHeight + padding,
      behavior: 'smooth',
    })
  }
}

type DashboardWorldMapProps = {
  focusServerId?: string
}

export function DashboardWorldMap({ focusServerId }: DashboardWorldMapProps = {}) {
  const serversSection = findSection('servers')
  const { data: servers = [], error } = useDashboardServers()
  const [mounted, setMounted] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [viewRecord, setViewRecord] = React.useState<Record<
    string,
    unknown
  > | null>(null)
  const [selectedServerId, setSelectedServerId] = React.useState<string | null>(
    null,
  )
  const [flyTarget, setFlyTarget] = React.useState<[number, number] | null>(
    null,
  )
  const [flyZoom, setFlyZoom] = React.useState(COUNTRY_ZOOM)
  const [flyRequestId, setFlyRequestId] = React.useState(0)
  const [expandedClusterKey, setExpandedClusterKey] = React.useState<
    string | null
  >(null)
  const { ref: mapContainerRef, ready: mapReady } =
    useMapReady<HTMLDivElement>()
  const serverListScrollRef = React.useRef<HTMLDivElement>(null)

  const {
    data: sectionAssignments = [],
    isLoading: sectionAssignmentsLoading,
  } = useSectionTagAssignments(serversSection?.taggableType)

  const assignmentMap = React.useMemo(
    () => assignmentsByRecordId(sectionAssignments),
    [sectionAssignments],
  )

  const viewRecordId =
    viewRecord && viewRecord.id !== undefined && viewRecord.id !== null
      ? typeof viewRecord.id === 'string'
        ? viewRecord.id
        : String(viewRecord.id)
      : null
  const validViewRecordId =
    viewRecordId && isEntityId(viewRecordId) ? viewRecordId : null

  const viewRecordAssignments = validViewRecordId
    ? (assignmentMap.get(validViewRecordId) ?? [])
    : []

  const primary = useCssVar('--primary')
  const destructive = useCssVar('--destructive')
  const mutedForeground = useCssVar('--muted-foreground')
  const background = useCssVar('--background')

  const markerColors = React.useMemo(
    () => ({
      primary,
      destructive,
      mutedForeground,
      background,
    }),
    [primary, destructive, mutedForeground, background],
  )

  React.useEffect(() => {
    setMounted(true)
  }, [])

  const filteredServers = React.useMemo(
    () => filterServers(servers, search),
    [servers, search],
  )

  const queueServerListScroll = React.useCallback((serverId: string) => {
    const run = () => {
      scrollServerListItemIntoView(serverListScrollRef.current, serverId)
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(run)
    })
  }, [])

  React.useLayoutEffect(() => {
    if (!selectedServerId) {
      return
    }

    queueServerListScroll(selectedServerId)
  }, [selectedServerId, search, filteredServers.length, queueServerListScroll])

  const locatedServers = servers.filter(
    (server) => serverCoordinates(server) !== null,
  )

  const serverClusters = React.useMemo(
    () => groupServersByLocation(locatedServers),
    [locatedServers],
  )

  function focusMap(target: [number, number], zoom: number) {
    setFlyTarget(target)
    setFlyZoom(zoom)
    setFlyRequestId((current) => current + 1)
  }

  function handleServerSelect(server: DashboardServer) {
    const visibleInList = filterServers([server], search).length > 0
    if (!visibleInList) {
      setSearch('')
    }

    setSelectedServerId(server.id)
    queueServerListScroll(server.id)

    const cluster = findClusterForServer(serverClusters, server.id)
    const coordinates = serverCoordinates(server)
    if (!coordinates) {
      return
    }

    if (cluster && cluster.servers.length > 1) {
      setExpandedClusterKey(cluster.key)
      focusMap(cluster.center, CLUSTER_ZOOM)
      return
    }

    setExpandedClusterKey(null)
    focusMap(coordinates, COUNTRY_ZOOM)
  }

  function handleClusterToggle(cluster: ServerCluster) {
    if (expandedClusterKey === cluster.key) {
      setExpandedClusterKey(null)
      return
    }

    setExpandedClusterKey(cluster.key)
    setSelectedServerId(null)
    focusMap(cluster.center, CLUSTER_ZOOM)
  }

  function handleServerView(server: DashboardServer) {
    setViewRecord(server as unknown as Record<string, unknown>)
  }

  const focusServerHandledRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    const targetId = focusServerId?.trim()
    if (!targetId || servers.length === 0) {
      return
    }
    if (focusServerHandledRef.current === targetId) {
      return
    }

    const server = servers.find((entry) => entry.id === targetId)
    if (!server) {
      return
    }

    focusServerHandledRef.current = targetId
    handleServerSelect(server)
  }, [focusServerId, servers])

  if (error) {
    return (
      <Card className="gap-0 py-0">
        <CardContent className="p-4 text-sm text-destructive">
          Failed to load servers: {(error as Error).message}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="min-w-0 gap-0 py-0">
      <CardHeader className="gap-1 border-b px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm">Server World Map</CardTitle>
            <CardDescription className="text-xs">
              {locatedServers.length} of {servers.length} servers with coordinates
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="secondary" className="text-[10px]">
              {servers.length} servers
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {locatedServers.length} on map
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="min-w-0 p-0">
        <div className="grid min-w-0 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div
            ref={mapContainerRef}
            className={cn(
              'relative min-h-0 min-w-0 overflow-hidden border-b bg-muted/10 lg:border-r lg:border-b-0',
              'aspect-[2/1] lg:aspect-auto lg:h-[400px] lg:w-full',
              'dark:bg-muted/5',
            )}
          >
            {mounted && mapReady ? (
              <MapContainer
                center={[20, 0]}
                zoom={1}
                minZoom={1}
                maxZoom={10}
                scrollWheelZoom
                className="dashboard-world-map absolute inset-0 z-0 h-full w-full"
              >
                <ThemeTileLayer />
                <ResizeMap />
                <MapFlyTo
                  target={flyTarget}
                  requestId={flyRequestId}
                  zoom={flyZoom}
                />
                <MapClickCollapse
                  active={expandedClusterKey !== null}
                  onCollapse={() => setExpandedClusterKey(null)}
                />
                <DashboardMapMarkers
                  clusters={serverClusters}
                  colors={markerColors}
                  selectedServerId={selectedServerId}
                  expandedClusterKey={expandedClusterKey}
                  onClusterToggle={handleClusterToggle}
                  onSelectServer={handleServerSelect}
                />
              </MapContainer>
            ) : (
              <div className="h-full w-full bg-muted/20" />
            )}
          </div>

          <div className="flex min-h-0 min-w-0 flex-col lg:h-[400px]">
            <div className="border-b px-3 py-2">
              <div className="relative min-w-0">
                <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search servers…"
                  className="h-8 pl-8 text-xs"
                  aria-label="Search servers"
                />
              </div>
            </div>
            <div
              ref={serverListScrollRef}
              className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2"
            >
              {filteredServers.length > 0 ? (
                filteredServers.map((server) => (
                  <ServerListItem
                    key={server.id}
                    server={server}
                    selected={server.id === selectedServerId}
                    onSelect={handleServerSelect}
                    onView={handleServerView}
                  />
                ))
              ) : servers.length > 0 ? (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  No servers match your search.
                </p>
              ) : (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  No servers yet.
                </p>
              )}
            </div>
          </div>
        </div>
      </CardContent>

      {serversSection ? (
        <RecordDetailModal
          section={serversSection}
          record={viewRecord}
          open={viewRecord !== null}
          onOpenChange={(open) => {
            if (!open) {
              setViewRecord(null)
            }
          }}
          assignments={viewRecordAssignments}
          assignmentsLoading={sectionAssignmentsLoading}
        />
      ) : null}
    </Card>
  )
}