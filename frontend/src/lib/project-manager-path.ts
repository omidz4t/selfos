export const PROJECT_MANAGER_BASE = '/projects/manager'

export function isProjectManagerPath(pathname: string): boolean {
  return (
    pathname === PROJECT_MANAGER_BASE ||
    pathname.startsWith(`${PROJECT_MANAGER_BASE}/`)
  )
}

export function projectManagerProjectId(pathname: string): string | null {
  const match = pathname.match(/^\/projects\/manager\/([^/]+)$/)
  return match?.[1] ?? null
}
