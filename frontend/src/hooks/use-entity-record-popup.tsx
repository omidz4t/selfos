import * as React from 'react'

import { isEntityId } from '@/lib/entity-id'

type EntityRecordTarget = {
  sectionId: string
  recordId: string
}

type EntityRecordPopupContextValue = {
  target: EntityRecordTarget | null
  openRecord: (sectionId: string, recordId: string) => void
  closeRecord: () => void
}

const EntityRecordPopupContext =
  React.createContext<EntityRecordPopupContextValue | null>(null)

export function EntityRecordPopupProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [target, setTarget] = React.useState<EntityRecordTarget | null>(null)

  const openRecord = React.useCallback(
    (sectionId: string, recordId: string) => {
      if (!isEntityId(recordId)) {
        return
      }
      setTarget({
        sectionId: sectionId.trim().toLowerCase(),
        recordId,
      })
    },
    [],
  )

  const closeRecord = React.useCallback(() => {
    setTarget(null)
  }, [])

  const value = React.useMemo(
    () => ({ target, openRecord, closeRecord }),
    [target, openRecord, closeRecord],
  )

  return (
    <EntityRecordPopupContext.Provider value={value}>
      {children}
    </EntityRecordPopupContext.Provider>
  )
}

export function useEntityRecordPopup() {
  const context = React.useContext(EntityRecordPopupContext)
  if (!context) {
    throw new Error(
      'useEntityRecordPopup must be used within EntityRecordPopupProvider',
    )
  }
  return context
}