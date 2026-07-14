import { sectionGroups, type SectionGroup } from '@/lib/section-groups'
import { sections, type Section } from '@/sections'

export const SIDEBAR_MODULES_STORAGE_KEY = 'selfos.sidebar-modules.v1'

/** Extra left-nav entries that are not section groups. */
export type SidebarExtraId = 'projects' | 'deploy'

export type SidebarModulesState = {
  /** Group slug → visible in left panel. Default true when missing. */
  groups: Record<string, boolean>
  /** Section id → visible (affects group drill-down cards). Default true. */
  sections: Record<string, boolean>
  /** Non-group nav items. Default true. */
  extras: Record<SidebarExtraId, boolean>
}

export type SidebarModuleGroup = SectionGroup & {
  sections: Section[]
}

export const SIDEBAR_EXTRAS: {
  id: SidebarExtraId
  label: string
  description: string
}[] = [
  {
    id: 'projects',
    label: 'Projects',
    description: 'Projects manager shortcut under Dashboard',
  },
  {
    id: 'deploy',
    label: 'Deploy',
    description: 'Quick Deploy entry under Finance',
  },
]

export function defaultSidebarModulesState(): SidebarModulesState {
  const groups: Record<string, boolean> = {}
  for (const group of sectionGroups) {
    groups[group.id] = true
  }

  const sectionMap: Record<string, boolean> = {}
  for (const section of sections) {
    sectionMap[section.id] = true
  }

  return {
    groups,
    sections: sectionMap,
    extras: {
      projects: true,
      deploy: true,
    },
  }
}

export function parseSidebarModulesState(
  raw: unknown,
): SidebarModulesState {
  const defaults = defaultSidebarModulesState()
  if (!raw || typeof raw !== 'object') {
    return defaults
  }

  const data = raw as Partial<SidebarModulesState>
  const groups = { ...defaults.groups }
  if (data.groups && typeof data.groups === 'object') {
    for (const [key, value] of Object.entries(data.groups)) {
      if (key in groups && typeof value === 'boolean') {
        groups[key] = value
      }
    }
  }

  const sectionMap = { ...defaults.sections }
  if (data.sections && typeof data.sections === 'object') {
    for (const [key, value] of Object.entries(data.sections)) {
      if (key in sectionMap && typeof value === 'boolean') {
        sectionMap[key] = value
      }
    }
  }

  const extras = { ...defaults.extras }
  if (data.extras && typeof data.extras === 'object') {
    for (const id of Object.keys(extras) as SidebarExtraId[]) {
      const value = data.extras[id]
      if (typeof value === 'boolean') {
        extras[id] = value
      }
    }
  }

  return { groups, sections: sectionMap, extras }
}

export function loadSidebarModulesState(): SidebarModulesState {
  if (typeof window === 'undefined') {
    return defaultSidebarModulesState()
  }
  try {
    const raw = localStorage.getItem(SIDEBAR_MODULES_STORAGE_KEY)
    if (!raw) {
      return defaultSidebarModulesState()
    }
    return parseSidebarModulesState(JSON.parse(raw) as unknown)
  } catch {
    return defaultSidebarModulesState()
  }
}

export function saveSidebarModulesState(state: SidebarModulesState): void {
  if (typeof window === 'undefined') {
    return
  }
  localStorage.setItem(SIDEBAR_MODULES_STORAGE_KEY, JSON.stringify(state))
}

export function sidebarModuleGroups(): SidebarModuleGroup[] {
  return sectionGroups.map((group) => ({
    ...group,
    sections: sections.filter((section) => section.group === group.label),
  }))
}

export function isGroupEnabled(
  state: SidebarModulesState,
  groupId: string,
): boolean {
  return state.groups[groupId] !== false
}

export function isSectionEnabled(
  state: SidebarModulesState,
  sectionId: string,
): boolean {
  return state.sections[sectionId] !== false
}

export function isExtraEnabled(
  state: SidebarModulesState,
  extraId: SidebarExtraId,
): boolean {
  return state.extras[extraId] !== false
}

/**
 * Whether a group should appear in the left panel: group toggle on and at least
 * one of its sections enabled (or no sections).
 */
export function isGroupVisibleInSidebar(
  state: SidebarModulesState,
  groupId: string,
): boolean {
  if (!isGroupEnabled(state, groupId)) {
    return false
  }

  const group = sectionGroups.find((entry) => entry.id === groupId)
  if (!group) {
    return false
  }

  const groupSections = sections.filter(
    (section) => section.group === group.label,
  )
  if (groupSections.length === 0) {
    return true
  }

  return groupSections.some((section) => isSectionEnabled(state, section.id))
}

export function setGroupEnabled(
  state: SidebarModulesState,
  groupId: string,
  enabled: boolean,
): SidebarModulesState {
  const group = sectionGroups.find((entry) => entry.id === groupId)
  const nextSections = { ...state.sections }
  if (group) {
    for (const section of sections) {
      if (section.group === group.label) {
        nextSections[section.id] = enabled
      }
    }
  }

  return {
    ...state,
    groups: { ...state.groups, [groupId]: enabled },
    sections: nextSections,
  }
}

export function setSectionEnabled(
  state: SidebarModulesState,
  sectionId: string,
  enabled: boolean,
): SidebarModulesState {
  const section = sections.find((entry) => entry.id === sectionId)
  const nextSections = { ...state.sections, [sectionId]: enabled }
  const nextGroups = { ...state.groups }

  if (section) {
    const group = sectionGroups.find((entry) => entry.label === section.group)
    if (group) {
      const siblings = sections.filter((entry) => entry.group === group.label)
      const anyOn = siblings.some((entry) =>
        entry.id === sectionId ? enabled : nextSections[entry.id] !== false,
      )
      // Keep group switch in sync with its sections.
      nextGroups[group.id] = anyOn
    }
  }

  return {
    ...state,
    groups: nextGroups,
    sections: nextSections,
  }
}

export function setExtraEnabled(
  state: SidebarModulesState,
  extraId: SidebarExtraId,
  enabled: boolean,
): SidebarModulesState {
  return {
    ...state,
    extras: { ...state.extras, [extraId]: enabled },
  }
}

export function enableAllSidebarModules(): SidebarModulesState {
  return defaultSidebarModulesState()
}

export function countEnabledModules(state: SidebarModulesState): {
  groups: number
  sections: number
  extras: number
} {
  return {
    groups: Object.values(state.groups).filter(Boolean).length,
    sections: Object.values(state.sections).filter(Boolean).length,
    extras: Object.values(state.extras).filter(Boolean).length,
  }
}
