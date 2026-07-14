import { findSection, sections, type Section } from '@/sections'
import { isEntityId } from '@/lib/entity-id'

const COMPOSITE_SECTIONS = new Set([
  'server-projects',
  'project-people',
  'project-domains',
  'project-dns-records',
])

export function supportsEntityRecordPage(sectionId: string): boolean {
  return Boolean(findSection(sectionId)) && !COMPOSITE_SECTIONS.has(sectionId)
}

export function sectionForTaggableType(taggableType: string): Section | undefined {
  return sections.find((section) => section.taggableType === taggableType)
}

export function entityRecordRoute(sectionId: string, recordId: string) {
  return {
    to: '/$sectionId/$recordId' as const,
    params: {
      sectionId,
      recordId,
    },
  }
}

export function parseEntityRecordPath(pathname: string): {
  sectionId: string
  recordId: string
} | null {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length !== 2) {
    return null
  }

  const sectionId = parts[0].trim().toLowerCase()
  const recordId = parts[1].trim()
  if (!supportsEntityRecordPage(sectionId) || !isEntityId(recordId)) {
    return null
  }

  return { sectionId, recordId }
}