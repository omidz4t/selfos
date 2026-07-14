export const ARVAN_MANAGER_BASE = '/servers/arvan-manager'

export function isArvanManagerPath(pathname: string): boolean {
  return (
    pathname === ARVAN_MANAGER_BASE ||
    pathname.startsWith(`${ARVAN_MANAGER_BASE}/`)
  )
}