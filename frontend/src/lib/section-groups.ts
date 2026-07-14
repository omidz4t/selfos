import {
  IconBrandCloudflare,
  IconCoin,
  IconDatabase,
  IconLink,
  IconServer,
  IconTag,
  IconUsers,
  IconWorld,
  type Icon,
} from '@tabler/icons-react'

import { isDnsManagerPath } from '@/lib/dns-manager-path'
import { isArvanManagerPath } from '@/lib/arvan-manager-path'
import { isLinodeManagerPath } from '@/lib/linode-manager-path'
import { isRelationGraphPath } from '@/lib/relation-graph-path'
import { findSection, sections, type Section } from '@/sections'

export type SectionGroup = {
  id: string
  label: string
  icon: Icon
}

const groupIcons: Record<string, Icon> = {
  Core: IconDatabase,
  People: IconUsers,
  Websites: IconWorld,
  Domains: IconBrandCloudflare,
  Servers: IconServer,
  Finance: IconCoin,
  Relations: IconLink,
  Meta: IconTag,
}

const groupSlugByLabel: Record<string, string> = {
  Core: 'core',
  People: 'people',
  Websites: 'websites',
  Domains: 'domains',
  Servers: 'servers',
  Finance: 'finance',
  Relations: 'relations',
  Meta: 'meta',
}

const groupOrder = [
  'Meta',
  'Core',
  'People',
  'Websites',
  'Domains',
  'Servers',
  'Finance',
  'Relations',
] as const

export const sectionGroups: SectionGroup[] = groupOrder.map((label) => ({
  id: groupSlugByLabel[label],
  label,
  icon: groupIcons[label],
}))

export type SectionGroupWithSections = SectionGroup & {
  sections: Section[]
}

export function findSectionGroup(
  groupId: string,
): SectionGroupWithSections | undefined {
  const normalized = groupId.trim().toLowerCase()
  const group = sectionGroups.find((entry) => entry.id === normalized)
  if (!group) {
    return undefined
  }

  return {
    ...group,
    sections: sections.filter((section) => section.group === group.label),
  }
}

export function findSectionGroupForSection(
  section: Section,
): SectionGroup | undefined {
  return sectionGroups.find((group) => group.label === section.group)
}

export function isSectionGroupActive(
  group: SectionGroup,
  pathname: string,
): boolean {
  const parts = pathname.split('/').filter(Boolean)

  if (parts[0] === 'groups') {
    return parts[1]?.toLowerCase() === group.id
  }

  if (parts[0] === 'finance') {
    return group.id === 'finance'
  }

  if (isDnsManagerPath(pathname)) {
    return group.id === 'domains'
  }

  if (isLinodeManagerPath(pathname)) {
    return group.id === 'servers'
  }

  if (isArvanManagerPath(pathname)) {
    return group.id === 'servers'
  }

  if (isRelationGraphPath(pathname)) {
    return group.id === 'relations'
  }

  const section = parts[0] ? findSection(parts[0]) : undefined
  return section?.group === group.label
}