import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  IconArrowLeft,
  IconDatabase,
  IconFolder,
  IconSearch,
  IconServer,
} from '@tabler/icons-react'

import { ServerAccessActionDialog } from '@/components/server-access-action-dialog'
import { SshPickerViewToggle } from '@/components/ssh-picker-view-toggle'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { recordTitle } from '@/form-builder/values'
import { useOpenSshSession } from '@/hooks/use-open-ssh-session'
import type { SshPickerViewMode } from '@/hooks/use-ssh-picker-view-mode'
import { useSshPickerViewMode } from '@/hooks/use-ssh-picker-view-mode'
import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import {
  projectIconStyle,
  projectWatermarkStyle,
} from '@/lib/project-color'
import {
  normalizeServerStatus,
  serverStatusLabel,
  serverStatusVariant,
} from '@/lib/server-status'
import {
  formatSshCommand,
  serverLabel,
  serverSshConfig,
  type SshConnectConfig,
} from '@/lib/ssh-ws'
import { cn } from '@/lib/utils'

type ServerProjectLink = {
  server_id: string
  project_id: string
}

type ProjectGroup = {
  key: string
  project: Record<string, unknown> | null
  servers: Record<string, unknown>[]
}

const CARD_WIDTH = 225
const CARD_HEIGHT = 180
const SKELETON_CARD_COUNT = 8

const cardShellClass =
  'relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5'

const cardShellStyle = {
  width: CARD_WIDTH,
  height: CARD_HEIGHT,
  maxWidth: '100%',
  flex: 'none' as const,
}

function filterServers(
  servers: Record<string, unknown>[],
  query: string,
): Record<string, unknown>[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) {
    return servers
  }

  return servers.filter((server) => {
    const haystack = [
      server.name,
      server.hostname,
      server.ipv4,
      server.region,
      server.country_code,
      server.status,
      server.ssh_user,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return haystack.includes(normalized)
  })
}

function serverSubtitle(record: Record<string, unknown>): string {
  return formatSshCommand(serverSshConfig(record))
}

function buildProjectGroups(
  servers: Record<string, unknown>[],
  projects: Record<string, unknown>[],
  serverProjects: ServerProjectLink[],
): ProjectGroup[] {
  const serversById = new Map(
    servers.flatMap((server) => {
      const id = entityIdFrom(server.id)
      return id ? [[id, server] as const] : []
    }),
  )
  const assignedServerIds = new Set<string>()

  const groups: ProjectGroup[] = projects.map((project) => {
    const projectId = entityIdFrom(project.id)
    const linkedServers = serverProjects
      .filter((link) => link.project_id === projectId)
      .flatMap((link) => {
        const server = serversById.get(link.server_id)
        return server ? [server] : []
      })

    for (const server of linkedServers) {
      const serverId = entityIdFrom(server.id)
      if (serverId) {
        assignedServerIds.add(serverId)
      }
    }

    return {
      key: `project-${String(project.id)}`,
      project,
      servers: linkedServers,
    }
  })

  const unassigned = servers.filter((server) => {
    const serverId = entityIdFrom(server.id)
    return serverId ? !assignedServerIds.has(serverId) : true
  })

  if (unassigned.length > 0) {
    groups.push({
      key: 'unassigned',
      project: null,
      servers: unassigned,
    })
  }

  return groups
}

function projectGroupTitle(group: ProjectGroup): string {
  return group.project ? recordTitle(group.project) : 'Unassigned'
}

function filterProjectGroups(
  groups: ProjectGroup[],
  query: string,
): ProjectGroup[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) {
    return groups
  }

  return groups.flatMap((group) => {
    const titleMatches = projectGroupTitle(group)
      .toLowerCase()
      .includes(normalized)
    const matchingServers = filterServers(group.servers, query)

    if (titleMatches) {
      return [group]
    }

    if (matchingServers.length === 0) {
      return []
    }

    return [{ ...group, servers: matchingServers }]
  })
}

type SshServerCardProps = {
  server: Record<string, unknown>
  onConnect: (server: Record<string, unknown>) => void
}

function SshServerCard({ server, onConnect }: SshServerCardProps) {
  const name = String(server.name || server.hostname || 'Server')
  const status = normalizeServerStatus(String(server.status || 'inactive'))

  return (
    <button
      type="button"
      onClick={() => onConnect(server)}
      style={cardShellStyle}
      className={cn(
        cardShellClass,
        'group text-left shadow-xs transition-all',
        'hover:border-primary/30 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
      />
      <IconServer
        aria-hidden
        className="pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]"
        stroke={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 w-full space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 text-base font-medium tracking-tight">
            {name}
          </span>
          <Badge
            variant={serverStatusVariant(status)}
            className="h-5 shrink-0 px-1.5 text-[10px]"
          >
            {serverStatusLabel(status)}
          </Badge>
        </div>
        <p className="truncate font-mono text-xs text-muted-foreground">
          {serverSubtitle(server)}
        </p>
      </div>
    </button>
  )
}

type SshProjectFolderCardProps = {
  group: ProjectGroup
  onOpen: (group: ProjectGroup) => void
}

function SshProjectFolderCard({ group, onOpen }: SshProjectFolderCardProps) {
  const title = projectGroupTitle(group)

  return (
    <button
      type="button"
      onClick={() => onOpen(group)}
      style={cardShellStyle}
      className={cn(
        cardShellClass,
        'group text-left shadow-xs transition-all',
        'hover:border-primary/30 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
      />
      <IconFolder
        aria-hidden
        className="pointer-events-none absolute -right-5 -bottom-5 size-44 transition-opacity"
        style={projectWatermarkStyle(group.project)}
        stroke={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 w-full space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 text-base font-medium tracking-tight">
            {title}
          </span>
          <Badge variant="secondary" className="h-5 shrink-0 px-1.5 text-[10px]">
            {group.servers.length}
          </Badge>
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {group.servers.length === 1 ? '1 server' : `${group.servers.length} servers`}
        </p>
      </div>
    </button>
  )
}

function SshServerCardGrid({
  servers,
  onConnect,
}: {
  servers: Record<string, unknown>[]
  onConnect: (server: Record<string, unknown>) => void
}) {
  return (
    <div className="flex min-w-0 flex-wrap gap-4">
      {servers.map((server, index) => (
        <SshServerCard
          key={String(server.id ?? index)}
          server={server}
          onConnect={onConnect}
        />
      ))}
    </div>
  )
}

function EmptyState({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-dashed border-border/70 bg-muted/10 px-6 py-12 text-center text-sm text-muted-foreground">
      {message}
    </p>
  )
}

function SshServerCardSkeleton() {
  return (
    <div style={cardShellStyle} className={cardShellClass} aria-hidden>
      <Skeleton className="pointer-events-none absolute -right-5 -bottom-5 size-44 rounded-full opacity-40" />
      <div className="relative z-10 w-full space-y-2">
        <div className="flex items-start justify-between gap-2">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-5 w-12 shrink-0 rounded-full" />
        </div>
        <Skeleton className="h-3 w-36" />
      </div>
    </div>
  )
}

function SshProjectFolderCardSkeleton() {
  return (
    <div style={cardShellStyle} className={cardShellClass} aria-hidden>
      <Skeleton className="pointer-events-none absolute -right-5 -bottom-5 size-44 rounded-full opacity-40" />
      <div className="relative z-10 w-full space-y-2">
        <div className="flex items-start justify-between gap-2">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-5 w-8 shrink-0 rounded-full" />
        </div>
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  )
}

function SshServerCardSkeletonGrid({ count = SKELETON_CARD_COUNT }: { count?: number }) {
  return (
    <div className="flex min-w-0 flex-wrap gap-4">
      {Array.from({ length: count }, (_, index) => (
        <SshServerCardSkeleton key={index} />
      ))}
    </div>
  )
}

function SshPickerLoadingSkeleton({
  viewMode,
}: {
  viewMode: SshPickerViewMode
}) {
  if (viewMode === 'projects') {
    return (
      <div className="space-y-6">
        {[0, 1].map((section) => (
          <section key={section} className="space-y-3">
            <div className="flex items-center gap-2 px-0.5">
              <Skeleton className="size-4 shrink-0 rounded-sm" />
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-8 rounded-full" />
            </div>
            <SshServerCardSkeletonGrid count={section === 0 ? 4 : 3} />
          </section>
        ))}
      </div>
    )
  }

  if (viewMode === 'project-folders') {
    return (
      <div className="flex min-w-0 flex-wrap gap-4">
        {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
          <SshProjectFolderCardSkeleton key={index} />
        ))}
      </div>
    )
  }

  return <SshServerCardSkeletonGrid />
}

export function SshServerPicker() {
  const openSshSession = useOpenSshSession()
  const [accessDialogOpen, setAccessDialogOpen] = React.useState(false)
  const [selectedServer, setSelectedServer] =
    React.useState<Record<string, unknown> | null>(null)
  const [search, setSearch] = React.useState('')
  const [viewMode, setViewMode] = useSshPickerViewMode(
    'selfos-view-ssh-picker',
    'servers',
  )
  const [openFolderKey, setOpenFolderKey] = React.useState<string | null>(null)

  const { data, error, isPending } = useQuery({
    queryKey: ['ssh-server-picker'],
    queryFn: async () => {
      const [servers, projects, serverProjects] = await Promise.all([
        apiGet<Record<string, unknown>[]>('/api/v1/servers'),
        apiGet<Record<string, unknown>[]>('/api/v1/projects'),
        apiGet<ServerProjectLink[]>('/api/v1/server-projects'),
      ])

      return { servers, projects, serverProjects }
    },
    staleTime: 30_000,
  })

  const servers = data?.servers ?? []
  const projects = React.useMemo(
    () =>
      [...(data?.projects ?? [])].sort((left, right) =>
        recordTitle(left).localeCompare(recordTitle(right)),
      ),
    [data?.projects],
  )
  const serverProjects = data?.serverProjects ?? []

  const projectGroups = React.useMemo(
    () => buildProjectGroups(servers, projects, serverProjects),
    [servers, projects, serverProjects],
  )

  const filteredServers = React.useMemo(
    () => filterServers(servers, search),
    [servers, search],
  )

  const filteredProjectGroups = React.useMemo(
    () => filterProjectGroups(projectGroups, search),
    [projectGroups, search],
  )

  const openFolderGroup = React.useMemo(
    () =>
      openFolderKey
        ? (projectGroups.find((group) => group.key === openFolderKey) ?? null)
        : null,
    [openFolderKey, projectGroups],
  )

  const openFolderServers = React.useMemo(
    () =>
      openFolderGroup ? filterServers(openFolderGroup.servers, search) : [],
    [openFolderGroup, search],
  )

  const connect = (record: Record<string, unknown>) => {
    setSelectedServer(record)
    setAccessDialogOpen(true)
  }

  const handleSshConnect = (config: SshConnectConfig) => {
    if (!selectedServer) {
      return
    }
    void openSshSession(serverLabel(selectedServer), config)
    setAccessDialogOpen(false)
    setSelectedServer(null)
  }

  const handleViewModeChange = (mode: SshPickerViewMode) => {
    setViewMode(mode)
    setOpenFolderKey(null)
  }

  if (error) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
        Failed to load servers: {(error as Error).message}
      </div>
    )
  }

  const renderContent = () => {
    if (isPending) {
      return <SshPickerLoadingSkeleton viewMode={viewMode} />
    }

    if (servers.length === 0) {
      return (
        <EmptyState message="No servers yet. Add one from the servers section first." />
      )
    }

    if (viewMode === 'servers') {
      if (filteredServers.length === 0) {
        return <EmptyState message="No servers match your search." />
      }

      return (
        <SshServerCardGrid servers={filteredServers} onConnect={connect} />
      )
    }

    if (viewMode === 'projects') {
      const visibleGroups = filteredProjectGroups.filter(
        (group) => group.servers.length > 0,
      )

      if (visibleGroups.length === 0) {
        return <EmptyState message="No projects or servers match your search." />
      }

      return (
        <div className="space-y-6">
          {visibleGroups.map((group) => (
            <section key={group.key} className="space-y-3">
              <div className="flex items-center gap-2 px-0.5">
                <IconDatabase
                  className="size-4 shrink-0"
                  style={projectIconStyle(group.project)}
                  stroke={1.75}
                />
                <h2 className="text-sm font-medium">{projectGroupTitle(group)}</h2>
                <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                  {group.servers.length}
                </Badge>
              </div>
              <SshServerCardGrid servers={group.servers} onConnect={connect} />
            </section>
          ))}
        </div>
      )
    }

    if (openFolderGroup) {
      return (
        <div className="space-y-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2"
            onClick={() => setOpenFolderKey(null)}
          >
            <IconArrowLeft className="size-4" />
            <IconFolder
              className="size-4"
              style={projectIconStyle(openFolderGroup.project)}
              stroke={1.75}
            />
            {projectGroupTitle(openFolderGroup)}
          </Button>

          {openFolderServers.length > 0 ? (
            <SshServerCardGrid
              servers={openFolderServers}
              onConnect={connect}
            />
          ) : (
            <EmptyState message="No servers match your search." />
          )}
        </div>
      )
    }

    if (filteredProjectGroups.length === 0) {
      return <EmptyState message="No projects match your search." />
    }

    return (
      <div className="flex min-w-0 flex-wrap gap-4">
        {filteredProjectGroups.map((group) => (
          <SshProjectFolderCard
            key={group.key}
            group={group}
            onOpen={(entry) => setOpenFolderKey(entry.key)}
          />
        ))}
      </div>
    )
  }

  const selectedServerId = selectedServer
    ? entityIdFrom(selectedServer.id)
    : null

  return (
    <>
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SshPickerViewToggle
          value={viewMode}
          onChange={handleViewModeChange}
        />

        <div className="relative min-w-0 w-full max-w-sm">
          <IconSearch className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            disabled={isPending}
            placeholder={
              viewMode === 'project-folders' && openFolderGroup
                ? 'Search servers…'
                : viewMode === 'project-folders'
                  ? 'Search projects…'
                  : 'Search servers…'
            }
            className="pl-8"
            aria-label="Search servers"
          />
        </div>
      </div>

      {renderContent()}
    </div>

    {selectedServer && selectedServerId ? (
      <ServerAccessActionDialog
        open={accessDialogOpen}
        onOpenChange={(open) => {
          setAccessDialogOpen(open)
          if (!open) {
            setSelectedServer(null)
          }
        }}
        mode="ssh"
        serverId={selectedServerId}
        serverRecord={selectedServer}
        serverLabel={serverLabel(selectedServer)}
        onSshConnect={handleSshConnect}
        onIntrospectStart={() => {}}
      />
    ) : null}
    </>
  )
}