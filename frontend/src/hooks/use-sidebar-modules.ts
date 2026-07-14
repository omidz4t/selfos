import * as React from 'react'

import {
  enableAllSidebarModules,
  isExtraEnabled,
  isGroupVisibleInSidebar,
  isSectionEnabled,
  loadSidebarModulesState,
  saveSidebarModulesState,
  setExtraEnabled,
  setGroupEnabled,
  setSectionEnabled,
  type SidebarExtraId,
  type SidebarModulesState,
} from '@/lib/sidebar-modules'

const CHANGE_EVENT = 'selfos:sidebar-modules-change'

function emitChange() {
  if (typeof window === 'undefined') {
    return
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function useSidebarModules() {
  const [state, setState] = React.useState<SidebarModulesState>(() =>
    loadSidebarModulesState(),
  )
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    setState(loadSidebarModulesState())
    setReady(true)

    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === 'selfos.sidebar-modules.v1') {
        setState(loadSidebarModulesState())
      }
    }
    const onLocal = () => setState(loadSidebarModulesState())

    window.addEventListener('storage', onStorage)
    window.addEventListener(CHANGE_EVENT, onLocal)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(CHANGE_EVENT, onLocal)
    }
  }, [])

  const commit = React.useCallback((next: SidebarModulesState) => {
    setState(next)
    saveSidebarModulesState(next)
    emitChange()
  }, [])

  const toggleGroup = React.useCallback(
    (groupId: string, enabled: boolean) => {
      commit(setGroupEnabled(state, groupId, enabled))
    },
    [commit, state],
  )

  const toggleSection = React.useCallback(
    (sectionId: string, enabled: boolean) => {
      commit(setSectionEnabled(state, sectionId, enabled))
    },
    [commit, state],
  )

  const toggleExtra = React.useCallback(
    (extraId: SidebarExtraId, enabled: boolean) => {
      commit(setExtraEnabled(state, extraId, enabled))
    },
    [commit, state],
  )

  const showAll = React.useCallback(() => {
    commit(enableAllSidebarModules())
  }, [commit])

  return {
    state,
    ready,
    isGroupVisible: (groupId: string) => isGroupVisibleInSidebar(state, groupId),
    isSectionVisible: (sectionId: string) => isSectionEnabled(state, sectionId),
    isExtraVisible: (extraId: SidebarExtraId) => isExtraEnabled(state, extraId),
    toggleGroup,
    toggleSection,
    toggleExtra,
    showAll,
  }
}
