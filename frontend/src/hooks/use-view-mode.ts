import * as React from 'react'

export type ViewMode = 'table' | 'cards'

export function useViewMode(storageKey: string, defaultMode: ViewMode = 'table') {
  const [viewMode, setViewModeState] = React.useState<ViewMode>(defaultMode)

  React.useEffect(() => {
    const stored = localStorage.getItem(storageKey)
    if (stored === 'table' || stored === 'cards') {
      setViewModeState(stored)
    }
  }, [storageKey])

  const setViewMode = React.useCallback(
    (mode: ViewMode) => {
      setViewModeState(mode)
      localStorage.setItem(storageKey, mode)
    },
    [storageKey],
  )

  return [viewMode, setViewMode] as const
}