import * as React from 'react'
import { IconChevronRight, IconLoader2 } from '@tabler/icons-react'
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react'

import { recordTitle } from '@/form-builder/values'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { apiGet } from '@/lib/api'
import { entityGraphNodeId, positionsAroundPoint } from '@/lib/entity-graph'
import { entityIdFrom } from '@/lib/entity-id'
import {
  buildSchemaRelationGraph,
  layoutSchemaGraphNodes,
  schemaGraphNodeId,
  type SchemaGraphEdgeSpec,
} from '@/lib/schema-relation-graph'
import { iconForSectionId } from '@/lib/section-icons'
import { cn } from '@/lib/utils'
import { findSection } from '@/sections'

type SchemaSectionNodeData = {
  kind: 'section'
  sectionId: string
  label: string
  expanded: boolean
  loading: boolean
}

type SchemaRecordNodeData = {
  kind: 'record'
  sectionId: string
  recordId: string
  label: string
  sectionTitle: string
}

type SchemaGraphNodeData = SchemaSectionNodeData | SchemaRecordNodeData

export type SchemaRelationGraphCanvasProps = {
  className?: string
  onFocusRecord?: (sectionId: string, recordId: string) => void
}

const RECORDS_PER_SECTION = 18
const RECORD_RADIUS = 130

function SchemaSectionNode({
  data,
  selected,
}: NodeProps<Node<SchemaSectionNodeData>>) {
  const Icon = iconForSectionId(data.sectionId)

  return (
    <>
      <Handle type="target" position={Position.Top} className="!h-1.5 !w-1.5 !border-0 !bg-primary/50" />
      <div
        className={cn(
          'min-w-[8.5rem] max-w-[11rem] rounded-lg border bg-card px-3 py-2 shadow-sm',
          data.expanded ? 'border-primary/40' : 'border-border/70',
          selected && 'ring-2 ring-primary/25',
          data.loading && 'opacity-80',
        )}
      >
        <div className="flex items-start gap-2">
          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            {data.loading ? (
              <IconLoader2 className="size-3.5 animate-spin" />
            ) : (
              <Icon className="size-3.5" stroke={1.75} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium text-foreground">
              {data.label}
            </p>
            <p className="text-[10px] text-muted-foreground">Entity type</p>
          </div>
          {!data.expanded && !data.loading ? (
            <IconChevronRight className="mt-0.5 size-3 shrink-0 text-muted-foreground/70" />
          ) : null}
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!h-1.5 !w-1.5 !border-0 !bg-primary/50" />
    </>
  )
}

function SchemaRecordNode({
  data,
  selected,
}: NodeProps<Node<SchemaRecordNodeData>>) {
  const Icon = iconForSectionId(data.sectionId)

  return (
    <>
      <Handle type="target" position={Position.Top} className="!h-1.5 !w-1.5 !border-0 !bg-primary/50" />
      <div
        className={cn(
          'min-w-[8rem] max-w-[10rem] rounded-md border border-border/60 bg-card/95 px-2.5 py-1.5 shadow-xs',
          selected && 'ring-2 ring-primary/20',
        )}
      >
        <div className="flex items-center gap-1.5">
          <Icon className="size-3 shrink-0 text-muted-foreground" stroke={1.75} />
          <p className="truncate text-[10px] font-medium text-foreground">
            {data.label}
          </p>
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!h-1.5 !w-1.5 !border-0 !bg-primary/50" />
    </>
  )
}

const nodeTypes = {
  schemaSection: SchemaSectionNode,
  schemaRecord: SchemaRecordNode,
}

function toSchemaEdge(spec: SchemaGraphEdgeSpec): Edge {
  return {
    id: spec.id,
    source: spec.source,
    target: spec.target,
    label: spec.label,
    style: { stroke: 'var(--muted-foreground)', strokeOpacity: 0.28 },
    labelStyle: { fontSize: 9, fill: 'var(--muted-foreground)' },
  }
}

export function SchemaRelationGraphCanvas({
  className,
  onFocusRecord,
}: SchemaRelationGraphCanvasProps) {
  const { openRecord } = useEntityRecordPopup()
  const { fitView } = useReactFlow()
  const expandedRef = React.useRef(new Set<string>())
  const loadingRef = React.useRef(new Set<string>())

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<SchemaGraphNodeData>>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const nodesRef = React.useRef(nodes)
  nodesRef.current = nodes

  const syncSectionFlags = React.useCallback(() => {
    setNodes((current) =>
      current.map((node) => {
        if (node.data.kind !== 'section') {
          return node
        }
        return {
          ...node,
          data: {
            ...node.data,
            expanded: expandedRef.current.has(node.id),
            loading: loadingRef.current.has(node.id),
          },
        }
      }),
    )
  }, [setNodes])

  React.useEffect(() => {
    const graph = buildSchemaRelationGraph()
    const positions = layoutSchemaGraphNodes(graph.nodes)

    setNodes(
      graph.nodes.map((spec) => ({
        id: spec.id,
        type: 'schemaSection',
        position: positions.get(spec.id) ?? { x: 0, y: 0 },
        data: {
          kind: 'section',
          sectionId: spec.sectionId,
          label: spec.label,
          expanded: false,
          loading: false,
        },
      })),
    )
    setEdges(graph.edges.map(toSchemaEdge))

    window.requestAnimationFrame(() => {
      void fitView({ padding: 0.12, duration: 300 })
    })
  }, [fitView, setEdges, setNodes])

  const expandSection = React.useCallback(
    async (sectionNodeId: string, sectionId: string) => {
      if (loadingRef.current.has(sectionNodeId)) {
        return
      }

      if (expandedRef.current.has(sectionNodeId)) {
        return
      }

      const section = findSection(sectionId)
      if (!section) {
        return
      }

      loadingRef.current.add(sectionNodeId)
      syncSectionFlags()

      try {
        const records = await apiGet<Record<string, unknown>[]>(section.path)
        const slice = records.slice(0, RECORDS_PER_SECTION)
        const center =
          nodesRef.current.find((node) => node.id === sectionNodeId)?.position ??
          { x: 0, y: 0 }
        const positions = positionsAroundPoint(center, slice.length, RECORD_RADIUS)

        setNodes((current) => {
          const next = [...current]
          const existing = new Set(next.map((node) => node.id))

          for (const [index, record] of slice.entries()) {
            const recordId = entityIdFrom(record.id)
            if (!recordId) {
              continue
            }
            const nodeId = entityGraphNodeId(sectionId, recordId)
            if (existing.has(nodeId)) {
              continue
            }
            next.push({
              id: nodeId,
              type: 'schemaRecord',
              position: positions[index] ?? center,
              data: {
                kind: 'record',
                sectionId,
                recordId,
                label: recordTitle(record),
                sectionTitle: section.title,
              },
            })
            existing.add(nodeId)
          }

          return next.map((node) =>
            node.id === sectionNodeId && node.data.kind === 'section'
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    expanded: true,
                    loading: false,
                  },
                }
              : node,
          )
        })

        setEdges((current) => {
          const next = [...current]
          const existing = new Set(next.map((edge) => edge.id))
          for (const record of slice) {
            const recordId = entityIdFrom(record.id)
            if (!recordId) {
              continue
            }
            const edgeId = `${sectionNodeId}->${entityGraphNodeId(sectionId, recordId)}:sample`
            if (existing.has(edgeId)) {
              continue
            }
            next.push({
              id: edgeId,
              source: sectionNodeId,
              target: entityGraphNodeId(sectionId, recordId),
              label: 'record',
              style: { stroke: 'var(--primary)', strokeOpacity: 0.22 },
              labelStyle: { fontSize: 9, fill: 'var(--muted-foreground)' },
            })
          }
          return next
        })

        expandedRef.current.add(sectionNodeId)

        window.requestAnimationFrame(() => {
          void fitView({ padding: 0.12, duration: 240 })
        })
      } finally {
        loadingRef.current.delete(sectionNodeId)
        syncSectionFlags()
      }
    },
    [setEdges, setNodes, syncSectionFlags, fitView],
  )

  const handleNodeClick = React.useCallback(
    async (event: React.MouseEvent, node: Node<SchemaGraphNodeData>) => {
      if (node.data.kind === 'section') {
        if (event.altKey) {
          return
        }
        await expandSection(node.id, node.data.sectionId)
        return
      }

      if (event.altKey) {
        openRecord(node.data.sectionId, node.data.recordId)
        return
      }

      onFocusRecord?.(node.data.sectionId, node.data.recordId)
    },
    [expandSection, onFocusRecord, openRecord],
  )

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      nodeTypes={nodeTypes}
      onNodeClick={handleNodeClick}
      fitView
      minZoom={0.15}
      maxZoom={1.5}
      proOptions={{ hideAttribution: true }}
      className={cn('bg-muted/15', className)}
    >
      <Background gap={18} size={1} color="var(--border)" />
      <MiniMap
        pannable
        zoomable
        className="!rounded-md !border !border-border/60 !bg-background/90"
      />
      <Controls showInteractive={false} className="!rounded-md !border !border-border/60 !shadow-sm" />
    </ReactFlow>
  )
}