import * as React from 'react'

import type { ServerAccessGroupBy } from '@/lib/server-access-grouping'

const STORAGE_KEY = 'selfos-server-access-group-by'

export function useServerAccessGroupBy(
  defaultMode: ServerAccessGroupBy = 'server',
) {
  const [groupBy, setGroupByState] =
    React.useState<ServerAccessGroupBy>(defaultMode)

  React.useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'server' || stored === 'person') {
      setGroupByState(stored)
    }
  }, [])

  const setGroupBy = React.useCallback((mode: ServerAccessGroupBy) => {
    setGroupByState(mode)
    localStorage.setItem(STORAGE_KEY, mode)
  }, [])

  return [groupBy, setGroupBy] as const
}