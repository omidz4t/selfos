import * as React from 'react'

export type TagAssignmentGroupBy = 'entity' | 'tag'

const STORAGE_KEY = 'selfos-tag-assignment-group-by'

export function useTagAssignmentGroupBy(
  defaultMode: TagAssignmentGroupBy = 'entity',
) {
  const [groupBy, setGroupByState] =
    React.useState<TagAssignmentGroupBy>(defaultMode)

  React.useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'entity' || stored === 'tag') {
      setGroupByState(stored)
    }
  }, [])

  const setGroupBy = React.useCallback((mode: TagAssignmentGroupBy) => {
    setGroupByState(mode)
    localStorage.setItem(STORAGE_KEY, mode)
  }, [])

  return [groupBy, setGroupBy] as const
}