import { describe, expect, it } from 'vitest'

import {
  defaultSidebarModulesState,
  isGroupVisibleInSidebar,
  parseSidebarModulesState,
  setGroupEnabled,
  setSectionEnabled,
} from '@/lib/sidebar-modules'

describe('sidebar-modules', () => {
  it('defaults every group and section to enabled', () => {
    const state = defaultSidebarModulesState()
    expect(isGroupVisibleInSidebar(state, 'core')).toBe(true)
    expect(isGroupVisibleInSidebar(state, 'finance')).toBe(true)
    expect(state.extras.projects).toBe(true)
    expect(state.extras.deploy).toBe(true)
  })

  it('hides a group when toggled off', () => {
    const state = setGroupEnabled(defaultSidebarModulesState(), 'meta', false)
    expect(isGroupVisibleInSidebar(state, 'meta')).toBe(false)
    expect(state.sections.tags).toBe(false)
  })

  it('hides a group when every section is disabled', () => {
    let state = defaultSidebarModulesState()
    state = setSectionEnabled(state, 'tags', false)
    state = setSectionEnabled(state, 'tag-assignments', false)
    expect(isGroupVisibleInSidebar(state, 'meta')).toBe(false)
  })

  it('keeps group visible when at least one section remains', () => {
    let state = defaultSidebarModulesState()
    state = setSectionEnabled(state, 'tags', false)
    expect(isGroupVisibleInSidebar(state, 'meta')).toBe(true)
    expect(state.sections['tag-assignments']).toBe(true)
  })

  it('ignores unknown keys when parsing stored state', () => {
    const state = parseSidebarModulesState({
      groups: { core: false, unknown: true },
      sections: { providers: false },
      extras: { projects: false, deploy: true, bogus: true },
    })
    expect(state.groups.core).toBe(false)
    expect(state.sections.providers).toBe(false)
    expect(state.extras.projects).toBe(false)
    expect(state.extras.deploy).toBe(true)
    expect((state.groups as Record<string, boolean>).unknown).toBeUndefined()
  })
})
