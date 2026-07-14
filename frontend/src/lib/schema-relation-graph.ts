import { incomingRelationsBySection } from '@/lib/entity-relations'
import { positionsAroundPoint } from '@/lib/entity-graph'
import { supportsEntityRecordPage } from '@/lib/entity-record-route'
import { sections } from '@/sections'

export type SchemaGraphNodeSpec = {
  id: string
  sectionId: string
  label: string
}

export type SchemaGraphEdgeSpec = {
  id: string
  source: string
  target: string
  label: string
}

const SCHEMA_CENTER = { x: 420, y: 280 }
const SCHEMA_RADIUS = 320

export function schemaGraphNodeId(sectionId: string): string {
  return `section:${sectionId}`
}

export function buildSchemaRelationGraph(): {
  nodes: SchemaGraphNodeSpec[]
  edges: SchemaGraphEdgeSpec[]
} {
  const graphSections = sections.filter((section) =>
    supportsEntityRecordPage(section.id),
  )

  const nodes = graphSections.map((section) => ({
    id: schemaGraphNodeId(section.id),
    sectionId: section.id,
    label: section.title,
  }))

  const edges = new Map<string, SchemaGraphEdgeSpec>()

  for (const [targetSectionId, relations] of Object.entries(
    incomingRelationsBySection,
  )) {
    if (!supportsEntityRecordPage(targetSectionId)) {
      continue
    }

    for (const relation of relations) {
      const sourceSectionId =
        relation.resolve?.targetSectionId ?? relation.sectionId
      if (!supportsEntityRecordPage(sourceSectionId)) {
        continue
      }

      const edgeId = `${sourceSectionId}->${targetSectionId}:${relation.filterField}`
      edges.set(edgeId, {
        id: edgeId,
        source: schemaGraphNodeId(sourceSectionId),
        target: schemaGraphNodeId(targetSectionId),
        label:
          relation.groupLabel ??
          relation.filterField.replace(/_/g, ' ').replace(/\b\w/g, (c) =>
            c.toUpperCase(),
          ),
      })
    }
  }

  return {
    nodes,
    edges: [...edges.values()],
  }
}

export function layoutSchemaGraphNodes(
  specs: SchemaGraphNodeSpec[],
): Map<string, { x: number; y: number }> {
  const positions = positionsAroundPoint(
    SCHEMA_CENTER,
    specs.length,
    SCHEMA_RADIUS,
  )
  return new Map(
    specs.map((spec, index) => [
      spec.id,
      positions[index] ?? SCHEMA_CENTER,
    ]),
  )
}