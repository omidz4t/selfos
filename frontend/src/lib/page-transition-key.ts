import { isArvanManagerPath } from '@/lib/arvan-manager-path'
import { isDnsManagerPath } from '@/lib/dns-manager-path'
import { isLinodeManagerPath } from '@/lib/linode-manager-path'
import { isProjectManagerPath } from '@/lib/project-manager-path'
import { isRelationGraphPath } from '@/lib/relation-graph-path'

export function pageTransitionKey(pathname: string): string {
  if (pathname === '/ssh' || pathname.startsWith('/ssh/')) {
    return '/ssh'
  }

  if (pathname === '/finance/dashboard') {
    return '/finance/dashboard'
  }

  if (pathname === '/finance/calendar') {
    return '/finance/calendar'
  }

  if (pathname === '/settings' || pathname.startsWith('/settings/')) {
    return '/settings'
  }

  if (pathname === '/deploy' || pathname.startsWith('/deploy/')) {
    return pathname
  }

  if (isProjectManagerPath(pathname)) {
    return '/projects/manager'
  }

  if (isDnsManagerPath(pathname)) {
    return '/domains/dns-manager'
  }

  if (isLinodeManagerPath(pathname)) {
    return '/servers/linode-manager'
  }

  if (isArvanManagerPath(pathname)) {
    return '/servers/arvan-manager'
  }

  if (isRelationGraphPath(pathname)) {
    return '/relations/graph'
  }

  return pathname
}

export function isSshAreaPath(pathname: string): boolean {
  return pathname === '/ssh' || pathname.startsWith('/ssh/')
}

export function isDeployAppPath(pathname: string): boolean {
  return /^\/deploy\/(madmail|bedrud|relay)$/.test(pathname)
}

export function isDeployJobPath(pathname: string): boolean {
  return pathname.startsWith('/deploy/jobs/')
}

export function isDeployFullHeightPath(pathname: string): boolean {
  return isDeployAppPath(pathname) || isDeployJobPath(pathname)
}