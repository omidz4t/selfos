export type SectionSearch = {
  add?: string
}

export function sectionRoute(
  sectionId: string,
  search: SectionSearch = {},
) {
  return {
    to: '/$sectionId' as const,
    params: { sectionId },
    search,
  }
}