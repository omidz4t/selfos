import {
  relationLabel,
  recordTitle,
  relationConfigForField,
} from '@/form-builder/values'
import type { EntityDetailData } from '@/hooks/use-entity-detail'
import { propertyFieldLabel } from '@/lib/property-field-label'
import { findSection } from '@/sections'

export type EntityGraphNodeSpec = {
  id: string
  sectionId: string
  recordId: string
  label: string
  sectionTitle: string
}

export type EntityGraphEdgeSpec = {
  id: string
  source: string
  target: string
  label: string
}

export function entityGraphNodeId(sectionId: string, recordId: string): string {
  return `${sectionId}:${recordId}`
}

export function parseEntityGraphNodeId(
  nodeId: string,
): { sectionId: string; recordId: string } | null {
  const separator = nodeId.indexOf(':')
  if (separator <= 0) {
    return null
  }
  return {
    sectionId: nodeId.slice(0, separator),
    recordId: nodeId.slice(separator + 1),
  }
}

function isHetznerServerRecord(record: Record<string, unknown>): boolean {
  const accountId = String(record.hetzner_account_id ?? '').trim()
  return accountId.length > 0
}

function shouldSkipRelationGroup(
  groupKey: string,
  centerRecord: Record<string, unknown>,
  centerSectionId: string,
): boolean {
  if (centerSectionId !== 'servers') {
    return false
  }
  if (groupKey === 'server-access:server_id') {
    return true
  }
  if (
    groupKey === 'hetzner-invoice-items:server_id' &&
    !isHetznerServerRecord(centerRecord)
  ) {
    return true
  }
  return false
}

function linkedEntityLabel(
  sectionId: string,
  record: Record<string, unknown>,
): string {
  const section = findSection(sectionId)
  if (!section) {
    return recordTitle(record)
  }

  if (sectionId === 'tags') {
    return String(record.name ?? recordTitle(record))
  }

  const matchingField = Object.keys(record).find((key) => {
    const config = relationConfigForField(key)
    return config?.path === section.path
  })

  if (matchingField) {
    const config = relationConfigForField(matchingField)
    if (config) {
      return relationLabel(record, config.labelFields)
    }
  }

  return recordTitle(record)
}

export function graphNeighborsFromDetail(
  centerSectionId: string,
  centerRecordId: string,
  detail: EntityDetailData,
): { nodes: EntityGraphNodeSpec[]; edges: EntityGraphEdgeSpec[] } {
  const centerNodeId = entityGraphNodeId(centerSectionId, centerRecordId)
  const centerSection = findSection(centerSectionId)
  const nodes = new Map<string, EntityGraphNodeSpec>()
  const edges = new Map<string, EntityGraphEdgeSpec>()

  nodes.set(centerNodeId, {
    id: centerNodeId,
    sectionId: centerSectionId,
    recordId: centerRecordId,
    label: recordTitle(detail.record),
    sectionTitle: centerSection?.title ?? centerSectionId,
  })

  for (const relation of detail.forwardRelations) {
    if (!relation.record) {
      continue
    }

    const targetId = entityGraphNodeId(relation.sectionId, relation.recordId)
    const targetSection = findSection(relation.sectionId)
    nodes.set(targetId, {
      id: targetId,
      sectionId: relation.sectionId,
      recordId: relation.recordId,
      label: linkedEntityLabel(relation.sectionId, relation.record),
      sectionTitle: targetSection?.title ?? relation.sectionId,
    })

    const edgeId = `${centerNodeId}->${targetId}:${relation.field}`
    edges.set(edgeId, {
      id: edgeId,
      source: centerNodeId,
      target: targetId,
      label: propertyFieldLabel(relation.field),
    })
  }

  for (const group of detail.relationGroups) {
    if (shouldSkipRelationGroup(group.key, detail.record, centerSectionId)) {
      continue
    }

    for (const item of group.items) {
      const targetId = entityGraphNodeId(item.sectionId, item.recordId)
      const targetSection = findSection(item.sectionId)
      nodes.set(targetId, {
        id: targetId,
        sectionId: item.sectionId,
        recordId: item.recordId,
        label: linkedEntityLabel(item.sectionId, item.record),
        sectionTitle: targetSection?.title ?? item.sectionId,
      })

      const edgeId = `${targetId}->${centerNodeId}:${group.key}`
      edges.set(edgeId, {
        id: edgeId,
        source: targetId,
        target: centerNodeId,
        label: group.label,
      })
    }
  }

  for (const tag of detail.tags) {
    const tagId = entityGraphNodeId('tags', String(tag.id))
    nodes.set(tagId, {
      id: tagId,
      sectionId: 'tags',
      recordId: String(tag.id),
      label: String(tag.name ?? tag.id),
      sectionTitle: 'Tags',
    })

    const edgeId = `${centerNodeId}->${tagId}:tag`
    edges.set(edgeId, {
      id: edgeId,
      source: centerNodeId,
      target: tagId,
      label: 'Tag',
    })
  }

  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()],
  }
}

export function positionsAroundPoint(
  center: { x: number; y: number },
  count: number,
  radius: number,
  startAngle = -Math.PI / 2,
): Array<{ x: number; y: number }> {
  if (count <= 0) {
    return []
  }
  return Array.from({ length: count }, (_, index) => {
    const angle = startAngle + ((Math.PI * 2) / count) * index
    return {
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    }
  })
}