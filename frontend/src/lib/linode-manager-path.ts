export const LINODE_MANAGER_BASE = '/servers/linode-manager'

export function isLinodeManagerPath(pathname: string): boolean {
  return (
    pathname === LINODE_MANAGER_BASE ||
    pathname.startsWith(`${LINODE_MANAGER_BASE}/`)
  )
}