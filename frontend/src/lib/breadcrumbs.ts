import { parseEntityRecordPath } from '@/lib/entity-record-route'
import { findDeployApp } from '@/lib/deploy-apps'
import { isArvanManagerPath } from '@/lib/arvan-manager-path'
import { isDnsManagerPath } from '@/lib/dns-manager-path'
import { isLinodeManagerPath } from '@/lib/linode-manager-path'
import { isProjectManagerPath } from '@/lib/project-manager-path'
import { isRelationGraphPath } from '@/lib/relation-graph-path'
import { findSectionGroup, findSectionGroupForSection } from '@/lib/section-groups'
import { findSection } from '@/sections'

export type AppBreadcrumb =
  | {
      kind: 'link'
      label: string
      to: '/'
    }
  | {
      kind: 'link'
      label: string
      to: '/ssh'
    }
  | {
      kind: 'link'
      label: string
      to: '/deploy'
    }
  | {
      kind: 'link'
      label: string
      to: '/deploy/services'
    }
  | {
      kind: 'link'
      label: string
      to: '/settings'
    }
  | {
      kind: 'deploy-service'
      jobId: string
      fallbackLabel: string
    }
  | {
      kind: 'link'
      label: string
      to: '/groups/$groupId'
      groupId: string
    }
  | {
      kind: 'link'
      label: string
      to: '/$sectionId'
      sectionId: string
    }
  | {
      kind: 'page'
      label: string
    }
  | {
      kind: 'entity-page'
      sectionId: string
      recordId: string
      fallbackLabel: string
    }
  | {
      kind: 'dns-domain'
      domainId: string
      fallbackLabel: string
    }
  | {
      kind: 'linode-account'
      accountId: string
      fallbackLabel: string
    }
  | {
      kind: 'arvan-account'
      accountId: string
      fallbackLabel: string
    }

export function buildBreadcrumbs(pathname: string): AppBreadcrumb[] {
  const parts = pathname.split('/').filter(Boolean)

  if (parts.length === 0) {
    return [{ kind: 'page', label: 'Dashboard' }]
  }

  if (parts[0] === 'groups') {
    const group = findSectionGroup(parts[1] ?? '')
    return [{ kind: 'page', label: group?.label ?? 'Group' }]
  }

  if (isProjectManagerPath(pathname)) {
    const crumbs: AppBreadcrumb[] = [
      { kind: 'link', label: 'Home', to: '/' },
      { kind: 'page', label: 'Projects' },
    ]
    // Keep crumbs as simple page labels so breadcrumb render never assumes
    // `.label` on entity-page / link variants.
    if (parts.length >= 3 && parts[2]) {
      crumbs.push({ kind: 'page', label: 'Project' })
    }
    return crumbs
  }

  if (isDnsManagerPath(pathname)) {
    const crumbs: AppBreadcrumb[] = [
      {
        kind: 'link',
        label: 'Domains',
        to: '/groups/$groupId',
        groupId: 'domains',
      },
      { kind: 'page', label: 'DNS Manager' },
    ]

    if (parts.length >= 3 && parts[2]) {
      crumbs.push({
        kind: 'dns-domain',
        domainId: parts[2],
        fallbackLabel: parts[2],
      })
    }

    return crumbs
  }

  if (isRelationGraphPath(pathname)) {
    return [
      {
        kind: 'link',
        label: 'Relations',
        to: '/groups/$groupId',
        groupId: 'relations',
      },
      { kind: 'page', label: 'Relation graph' },
    ]
  }

  if (isLinodeManagerPath(pathname)) {
    const crumbs: AppBreadcrumb[] = [
      {
        kind: 'link',
        label: 'Servers',
        to: '/groups/$groupId',
        groupId: 'servers',
      },
      { kind: 'page', label: 'Linode Manager' },
    ]

    if (parts.length >= 3 && parts[2]) {
      crumbs.push({
        kind: 'linode-account',
        accountId: parts[2],
        fallbackLabel: parts[2],
      })
    }

    return crumbs
  }

  if (isArvanManagerPath(pathname)) {
    const crumbs: AppBreadcrumb[] = [
      {
        kind: 'link',
        label: 'Servers',
        to: '/groups/$groupId',
        groupId: 'servers',
      },
      { kind: 'page', label: 'Arvan Manager' },
    ]

    if (parts.length >= 3 && parts[2]) {
      crumbs.push({
        kind: 'arvan-account',
        accountId: parts[2],
        fallbackLabel: parts[2],
      })
    }

    return crumbs
  }

  if (parts[0] === 'deploy') {
    const crumbs: AppBreadcrumb[] = [
      {
        kind: 'link',
        label: 'Meta',
        to: '/groups/$groupId',
        groupId: 'meta',
      },
      { kind: 'link', label: 'Deploy', to: '/deploy' },
    ]

    if (parts[1] === 'jobs') {
      crumbs.push({ kind: 'page', label: 'Jobs' })
      if (parts[2]) {
        crumbs.push({ kind: 'page', label: 'Progress' })
        if (parts[3] === 'result') {
          crumbs[crumbs.length - 1] = { kind: 'page', label: 'Result' }
        }
      }
      return crumbs
    }

    if (parts[1] === 'services') {
      crumbs.push({
        kind: 'link',
        label: 'Services',
        to: '/deploy/services',
      })
      if (parts[2]) {
        crumbs.push({
          kind: 'deploy-service',
          jobId: parts[2],
          fallbackLabel: parts[2],
        })
      }
      return crumbs
    }

    const app = parts[1] ? findDeployApp(parts[1]) : undefined
    if (app) {
      crumbs.push({ kind: 'page', label: app.label })
    } else {
      crumbs[1] = { kind: 'page', label: 'Deploy' }
    }

    return crumbs
  }

  if (parts[0] === 'finance' && parts[1] === 'dashboard') {
    return [
      { kind: 'link', label: 'Home', to: '/' },
      {
        kind: 'link',
        label: 'Finance',
        to: '/groups/$groupId',
        groupId: 'finance',
      },
      { kind: 'page', label: 'Dashboard' },
    ]
  }

  if (parts[0] === 'finance' && parts[1] === 'calendar') {
    return [
      {
        kind: 'link',
        label: 'Finance',
        to: '/groups/$groupId',
        groupId: 'finance',
      },
      { kind: 'page', label: 'Calendar' },
    ]
  }

  if (parts[0] === 'settings') {
    if (parts[1] === 'modules') {
      return [
        { kind: 'link', label: 'Settings', to: '/settings' },
        { kind: 'page', label: 'Sidebar modules' },
      ]
    }
    return [{ kind: 'page', label: 'Settings' }]
  }

  if (parts[0] === 'ssh') {
    if (parts.length === 1) {
      return [{ kind: 'page', label: 'SSH Terminal' }]
    }

    return [
      { kind: 'link', label: 'SSH Terminal', to: '/ssh' },
      { kind: 'page', label: 'Session' },
    ]
  }

  const entity = parseEntityRecordPath(pathname)
  if (entity) {
    const section = findSection(entity.sectionId)
    if (!section) {
      return [{ kind: 'page', label: 'SelfOS' }]
    }

    const group = findSectionGroupForSection(section)
    const crumbs: AppBreadcrumb[] = []

    if (group) {
      crumbs.push({
        kind: 'link',
        label: group.label,
        to: '/groups/$groupId',
        groupId: group.id,
      })
    }

    crumbs.push({
      kind: 'link',
      label: section.title,
      to: '/$sectionId',
      sectionId: section.id,
    })

    crumbs.push({
      kind: 'entity-page',
      sectionId: section.id,
      recordId: entity.recordId,
      fallbackLabel: `#${entity.recordId}`,
    })

    return crumbs
  }

  const section = findSection(parts[0])
  if (!section) {
    return [{ kind: 'page', label: 'SelfOS' }]
  }

  const group = findSectionGroupForSection(section)
  if (!group) {
    return [{ kind: 'page', label: section.title }]
  }

  return [
    {
      kind: 'link',
      label: group.label,
      to: '/groups/$groupId',
      groupId: group.id,
    },
    { kind: 'page', label: section.title },
  ]
}