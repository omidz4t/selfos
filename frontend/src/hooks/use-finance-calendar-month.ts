import * as React from 'react'

import {
  normalizeCalendarMonth,
  parseMonthHash,
  pushMonthHash,
  readMonthFromHash,
  replaceMonthHash,
  sameCalendarMonth,
} from '@/lib/finance-calendar'

function syncMonthFromUrl(
  setMonth: React.Dispatch<React.SetStateAction<Date>>,
) {
  const fromHash = parseMonthHash(window.location.hash)
  if (!fromHash) {
    return
  }

  setMonth((current) =>
    sameCalendarMonth(current, fromHash) ? current : fromHash,
  )
}

export function useFinanceCalendarMonth() {
  const [month, setMonthState] = React.useState(() => {
    if (typeof window === 'undefined') {
      return normalizeCalendarMonth(new Date())
    }

    return readMonthFromHash(window.location.hash)
  })

  React.useEffect(() => {
    if (!window.location.hash) {
      replaceMonthHash(readMonthFromHash(''))
    }

    const handleUrlChange = () => {
      syncMonthFromUrl(setMonthState)
    }

    window.addEventListener('hashchange', handleUrlChange)
    window.addEventListener('popstate', handleUrlChange)
    return () => {
      window.removeEventListener('hashchange', handleUrlChange)
      window.removeEventListener('popstate', handleUrlChange)
    }
  }, [])

  const setMonth = React.useCallback(
    (value: Date | ((current: Date) => Date)) => {
      setMonthState((current) => {
        const next =
          typeof value === 'function'
            ? normalizeCalendarMonth(value(current))
            : normalizeCalendarMonth(value)

        if (!sameCalendarMonth(current, next)) {
          pushMonthHash(next)
        }

        return next
      })
    },
    [],
  )

  return [month, setMonth] as const
}