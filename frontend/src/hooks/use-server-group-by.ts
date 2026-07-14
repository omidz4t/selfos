import * as React from 'react'

export type ServerGroupBy = 'server' | 'provider'

const STORAGE_KEY = 'selfos-server-group-by'

export function useServerGroupBy(defaultMode: ServerGroupBy = 'server') {
  const [groupBy, setGroupByState] = React.useState<ServerGroupBy>(defaultMode)

  React.useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'server' || stored === 'provider') {
      setGroupByState(stored)
    }
  }, [])

  const setGroupBy = React.useCallback((mode: ServerGroupBy) => {
    setGroupByState(mode)
    localStorage.setItem(STORAGE_KEY, mode)
  }, [])

  return [groupBy, setGroupBy] as const
}