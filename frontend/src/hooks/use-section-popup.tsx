import * as React from 'react'

type SectionPopupContextValue = {
  sectionId: string | null
  openSection: (sectionId: string) => void
  closeSection: () => void
}

const SectionPopupContext =
  React.createContext<SectionPopupContextValue | null>(null)

export function SectionPopupProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [sectionId, setSectionId] = React.useState<string | null>(null)

  const openSection = React.useCallback((nextSectionId: string) => {
    setSectionId(nextSectionId.trim().toLowerCase())
  }, [])

  const closeSection = React.useCallback(() => {
    setSectionId(null)
  }, [])

  const value = React.useMemo(
    () => ({ sectionId, openSection, closeSection }),
    [sectionId, openSection, closeSection],
  )

  return (
    <SectionPopupContext.Provider value={value}>
      {children}
    </SectionPopupContext.Provider>
  )
}

export function useSectionPopup() {
  const context = React.useContext(SectionPopupContext)
  if (!context) {
    throw new Error(
      'useSectionPopup must be used within SectionPopupProvider',
    )
  }
  return context
}