import * as React from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  IconArrowLeft,
  IconArrowsExchange,
  IconFolder,
} from '@tabler/icons-react'

import { useProjectDetail } from '@/hooks/use-project-detail'
import { useProjectsList } from '@/hooks/use-projects-list'
import { projectColor } from '@/lib/project-color'
import { projectManagerProjectId } from '@/lib/project-manager-path'
import {
  parseProjectManagerView,
  PROJECT_MANAGER_VIEWS,
  type ProjectManagerViewId,
} from '@/lib/project-manager-views'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
} from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'

function viewCount(
  viewId: ProjectManagerViewId,
  detail:
    | {
        servers: unknown[]
        people: unknown[]
        domains: unknown[]
        dnsRecords: unknown[]
        tags: unknown[]
      }
    | undefined,
): number | null {
  if (!detail) return null
  switch (viewId) {
    case 'servers':
      return detail.servers.length
    case 'people':
      return detail.people.length
    case 'domains':
      return detail.domains.length
    case 'dns':
      return detail.dnsRecords.length
    case 'tags':
      return detail.tags.length
    default:
      return null
  }
}

export function ProjectManagerSidebar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const searchParams = useRouterState({
    select: (state) => state.location.search,
  })
  const { data: projects = [], isLoading: projectsLoading } = useProjectsList()
  const [projectPickerOpen, setProjectPickerOpen] = React.useState(false)

  const activeProjectId = projectManagerProjectId(pathname)
  const activeView = parseProjectManagerView(
    searchParams && typeof searchParams === 'object'
      ? (searchParams as { view?: string }).view
      : undefined,
  )

  const activeProject = projects.find((entry) => entry.id === activeProjectId)
  const { data: detail } = useProjectDetail(activeProjectId)

  const projectLabel = activeProject?.name ?? 'Select project'
  const accent = projectColor(activeProject?.record ?? detail?.project)

  return (
    <SidebarGroup className="py-2">
      <SidebarMenu className="px-2 pb-2">
        <SidebarMenuItem>
          <SidebarMenuButton asChild className="font-medium">
            <Link to="/">
              <IconArrowLeft className="size-4" />
              <span>Back to Dashboard</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>

      <SidebarMenu className="px-2 pb-2">
        <SidebarMenuItem>
          <Popover open={projectPickerOpen} onOpenChange={setProjectPickerOpen}>
            <PopoverTrigger asChild>
              <SidebarMenuButton
                type="button"
                size="lg"
                className="h-auto min-h-11 gap-2.5 py-2.5 data-[state=open]:bg-sidebar-accent"
                disabled={projectsLoading || projects.length === 0}
                title={
                  activeProject
                    ? `Switch project (${activeProject.name})`
                    : 'Switch project'
                }
              >
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-background/80"
                  style={{ borderColor: `${accent}55` }}
                >
                  <IconFolder
                    className="size-4"
                    stroke={1.75}
                    style={{ color: accent }}
                  />
                </span>
                <span className="min-w-0 flex-1 text-left leading-tight">
                  <span className="block text-sm font-medium">Project</span>
                  <span
                    className="block truncate text-[11px] text-muted-foreground"
                    title={projectLabel}
                  >
                    {projectsLoading
                      ? 'Loading…'
                      : projects.length === 0
                        ? 'No projects'
                        : projectLabel}
                  </span>
                </span>
                <IconArrowsExchange className="size-4 shrink-0 text-muted-foreground" />
              </SidebarMenuButton>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-[var(--radix-popover-trigger-width)] p-1"
            >
              <p className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground">
                Projects
              </p>
              {projectsLoading ? (
                <p className="px-2 py-2 text-xs text-muted-foreground">
                  Loading projects…
                </p>
              ) : projects.length === 0 ? (
                <p className="px-2 py-2 text-xs text-muted-foreground">
                  No projects yet.
                </p>
              ) : (
                <div className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
                  {projects.map((project) => {
                    const isActive = activeProjectId === project.id
                    const color = projectColor(project.record)
                    return (
                      <Button
                        key={project.id}
                        type="button"
                        variant={isActive ? 'secondary' : 'ghost'}
                        className="h-auto min-h-8 justify-start gap-2 px-2 py-1.5 text-left font-normal"
                        asChild
                      >
                        <Link
                          to="/projects/manager/$projectId"
                          params={{ projectId: project.id }}
                          search={{ view: activeView }}
                          onClick={() => setProjectPickerOpen(false)}
                        >
                          <span
                            aria-hidden
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          <span className="min-w-0 flex-1 truncate text-xs">
                            {project.name}
                          </span>
                          {isActive ? (
                            <Badge
                              variant="outline"
                              className="h-4 shrink-0 px-1 text-[9px] uppercase"
                            >
                              Current
                            </Badge>
                          ) : null}
                        </Link>
                      </Button>
                    )
                  })}
                </div>
              )}
            </PopoverContent>
          </Popover>
        </SidebarMenuItem>
      </SidebarMenu>

      <SidebarGroupLabel>In this project</SidebarGroupLabel>
      <SidebarGroupContent className="px-2">
        <SidebarMenu>
          {!activeProjectId ? (
            <div className="flex flex-col gap-1 px-0.5">
              {Array.from({ length: 5 }, (_, index) => (
                <SidebarMenuSkeleton key={index} showIcon />
              ))}
            </div>
          ) : (
            PROJECT_MANAGER_VIEWS.map((view) => {
              const Icon = view.icon
              const active = activeView === view.id
              const count = viewCount(view.id, detail)
              return (
                <SidebarMenuItem key={view.id}>
                  <SidebarMenuButton
                    asChild
                    isActive={active}
                    className={cn(active && 'bg-sidebar-accent font-medium')}
                  >
                    <Link
                      to="/projects/manager/$projectId"
                      params={{ projectId: activeProjectId }}
                      search={{ view: view.id }}
                    >
                      <Icon className="size-4" stroke={1.75} />
                      <span className="min-w-0 flex-1 truncate">
                        {view.label}
                      </span>
                      {count !== null ? (
                        <Badge
                          variant="outline"
                          className="ml-auto h-5 min-w-5 justify-center px-1.5 text-[10px] tabular-nums"
                        >
                          {count}
                        </Badge>
                      ) : null}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })
          )}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
