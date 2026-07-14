import * as React from 'react'

export type SshPickerViewMode = 'servers' | 'projects' | 'project-folders'

export function useSshPickerViewMode(
  storageKey: string,
  defaultMode: SshPickerViewMode = 'servers',
) {
  const [viewMode, setViewModeState] =
    React.useState<SshPickerViewMode>(defaultMode)

  React.useEffect(() => {
    const stored = localStorage.getItem(storageKey)
    if (
      stored === 'servers' ||
      stored === 'projects' ||
      stored === 'project-folders'
    ) {
      setViewModeState(stored)
    }
  }, [storageKey])

  const setViewMode = React.useCallback(
    (mode: SshPickerViewMode) => {
      setViewModeState(mode)
      localStorage.setItem(storageKey, mode)
    },
    [storageKey],
  )

  return [viewMode, setViewMode] as const
}