import * as React from 'react'

export type DomainGroupBy = 'dns-manager' | 'provider' | 'domain'

const STORAGE_KEY = 'selfos-domain-group-by'

export function useDomainGroupBy(defaultMode: DomainGroupBy = 'dns-manager') {
  const [groupBy, setGroupByState] = React.useState<DomainGroupBy>(defaultMode)

  React.useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (
      stored === 'dns-manager' ||
      stored === 'provider' ||
      stored === 'domain'
    ) {
      setGroupByState(stored)
    }
  }, [])

  const setGroupBy = React.useCallback((mode: DomainGroupBy) => {
    setGroupByState(mode)
    localStorage.setItem(STORAGE_KEY, mode)
  }, [])

  return [groupBy, setGroupBy] as const
}