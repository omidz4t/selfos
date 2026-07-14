import {
  IconGlobe,
  IconLayoutDashboard,
  IconNetwork,
  IconNotes,
  IconServer,
  IconTag,
  IconUsers,
  type Icon,
} from '@tabler/icons-react'

export const PROJECT_MANAGER_VIEWS = [
  { id: 'overview', label: 'Overview', icon: IconLayoutDashboard },
  { id: 'servers', label: 'Servers', icon: IconServer },
  { id: 'people', label: 'People', icon: IconUsers },
  { id: 'domains', label: 'Domains', icon: IconGlobe },
  { id: 'dns', label: 'DNS records', icon: IconNetwork },
  { id: 'tags', label: 'Tags', icon: IconTag },
  { id: 'details', label: 'Details', icon: IconNotes },
] as const

export type ProjectManagerViewId = (typeof PROJECT_MANAGER_VIEWS)[number]['id']

export function isProjectManagerViewId(
  value: unknown,
): value is ProjectManagerViewId {
  return (
    typeof value === 'string' &&
    PROJECT_MANAGER_VIEWS.some((view) => view.id === value)
  )
}

export function parseProjectManagerView(
  value: unknown,
): ProjectManagerViewId {
  return isProjectManagerViewId(value) ? value : 'overview'
}

export function projectManagerViewMeta(
  id: ProjectManagerViewId | string | null | undefined,
): { id: ProjectManagerViewId; label: string; icon: Icon } {
  const resolved = parseProjectManagerView(id)
  return (
    PROJECT_MANAGER_VIEWS.find((view) => view.id === resolved) ??
    PROJECT_MANAGER_VIEWS[0]
  )
}
