import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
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
import '@xyflow/react/dist/style.css'

import {
  fetchEntityDetailData,
  type EntityDetailData,
} from '@/hooks/use-entity-detail'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import {
  entityGraphNodeId,
  graphNeighborsFromDetail,
  parseEntityGraphNodeId,
  positionsAroundPoint,
  type EntityGraphEdgeSpec,
  type EntityGraphNodeSpec,
} from '@/lib/entity-graph'
import { iconForSectionId } from '@/lib/section-icons'
import { cn } from '@/lib/utils'

type EntityGraphNodeData = {
  sectionId: string
  recordId: string
  label: string
  sectionTitle: string
  isRoot: boolean
  expanded: boolean
  loading: boolean
}

export type EntityRelationGraphCanvasProps = {
  sectionId: string
  recordId: string
  detail: EntityDetailData
  className?: string
}

const ROOT_POSITION = { x: 420, y: 280 }
const INITIAL_RADIUS = 220
const EXPAND_RADIUS = 160

function EntityGraphNode({ data, selected }: NodeProps<Node<EntityGraphNodeData>>) {
  const Icon = iconForSectionId(data.sectionId)

  return (
    <>
      <Handle type="target" position={Position.Top} className="!h-1.5 !w-1.5 !border-0 !bg-primary/50" />
      <div
        className={cn(
          'min-w-[9.5rem] max-w-[12rem] rounded-lg border bg-card px-3 py-2 shadow-sm transition-shadow',
          data.isRoot
            ? 'border-primary/50 ring-2 ring-primary/20'
            : 'border-border/70',
          data.expanded && !data.isRoot && 'border-primary/35',
          selected && 'shadow-md ring-2 ring-primary/25',
          data.loading && 'opacity-80',
        )}
      >
        <div className="flex items-start gap-2">
          <span
            className={cn(
              'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md',
              data.isRoot ? 'bg-primary/12 text-primary' : 'bg-muted text-muted-foreground',
            )}
          >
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
            <p className="truncate text-[10px] text-muted-foreground">
              {data.sectionTitle}
            </p>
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

const nodeTypes = {
  entity: EntityGraphNode,
}

function toFlowNode(
  spec: EntityGraphNodeSpec,
  position: { x: number; y: number },
  options: {
    isRoot: boolean
    expanded: boolean
    loading: boolean
  },
): Node<EntityGraphNodeData> {
  return {
    id: spec.id,
    type: 'entity',
    position,
    data: {
      sectionId: spec.sectionId,
      recordId: spec.recordId,
      label: spec.label,
      sectionTitle: spec.sectionTitle,
      isRoot: options.isRoot,
      expanded: options.expanded,
      loading: options.loading,
    },
  }
}

function toFlowEdge(spec: EntityGraphEdgeSpec): Edge {
  return {
    id: spec.id,
    source: spec.source,
    target: spec.target,
    label: spec.label,
    animated: false,
    style: { stroke: 'var(--primary)', strokeOpacity: 0.35 },
    labelStyle: {
      fontSize: 10,
      fill: 'var(--muted-foreground)',
    },
  }
}

export function EntityRelationGraphCanvas({
  sectionId,
  recordId,
  detail,
  className,
}: EntityRelationGraphCanvasProps) {
  const queryClient = useQueryClient()
  const { openRecord } = useEntityRecordPopup()
  const { fitView } = useReactFlow()
  const rootId = entityGraphNodeId(sectionId, recordId)

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<EntityGraphNodeData>>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const expandedRef = React.useRef(new Set<string>([rootId]))
  const loadedRef = React.useRef(new Set<string>([rootId]))
  const loadingRef = React.useRef(new Set<string>())
  const nodesRef = React.useRef(nodes)
  nodesRef.current = nodes

  const syncNodeFlags = React.useCallback(() => {
    setNodes((current) =>
      current.map((node) => ({
        ...node,
        data: {
          ...node.data,
          isRoot: node.id === rootId,
          expanded: expandedRef.current.has(node.id),
          loading: loadingRef.current.has(node.id),
        },
      })),
    )
  }, [rootId, setNodes])

  const mergeGraph = React.useCallback(
    (
      centerNodeId: string,
      centerPosition: { x: number; y: number },
      specs: { nodes: EntityGraphNodeSpec[]; edges: EntityGraphEdgeSpec[] },
    ) => {
      const neighborSpecs = specs.nodes.filter((node) => node.id !== centerNodeId)
      const positions = positionsAroundPoint(
        centerPosition,
        neighborSpecs.length,
        centerNodeId === rootId ? INITIAL_RADIUS : EXPAND_RADIUS,
      )

      setNodes((current) => {
        const next = [...current]
        const existing = new Set(next.map((node) => node.id))

        for (const [index, spec] of neighborSpecs.entries()) {
          if (existing.has(spec.id)) {
            continue
          }
          const position = positions[index] ?? {
            x: centerPosition.x + index * 24,
            y: centerPosition.y + 120,
          }
          next.push(
            toFlowNode(spec, position, {
              isRoot: spec.id === rootId,
              expanded: expandedRef.current.has(spec.id),
              loading: loadingRef.current.has(spec.id),
            }),
          )
        }

        return next
      })

      setEdges((current) => {
        const next = [...current]
        const existing = new Set(next.map((edge) => edge.id))
        for (const spec of specs.edges) {
          if (!existing.has(spec.id)) {
            next.push(toFlowEdge(spec))
          }
        }
        return next
      })
    },
    [rootId, setEdges, setNodes],
  )

  React.useEffect(() => {
    expandedRef.current = new Set([rootId])
    loadedRef.current = new Set([rootId])
    loadingRef.current = new Set()

    const initial = graphNeighborsFromDetail(sectionId, recordId, detail)
    const rootSpec = initial.nodes.find((node) => node.id === rootId)
    if (!rootSpec) {
      return
    }

    const neighborSpecs = initial.nodes.filter((node) => node.id !== rootId)
    const positions = positionsAroundPoint(ROOT_POSITION, neighborSpecs.length, INITIAL_RADIUS)

    setNodes([
      toFlowNode(rootSpec, ROOT_POSITION, {
        isRoot: true,
        expanded: true,
        loading: false,
      }),
      ...neighborSpecs.map((spec, index) =>
        toFlowNode(spec, positions[index] ?? ROOT_POSITION, {
          isRoot: false,
          expanded: false,
          loading: false,
        }),
      ),
    ])
    setEdges(initial.edges.map(toFlowEdge))

    window.requestAnimationFrame(() => {
      void fitView({ padding: 0.18, duration: 240 })
    })
  }, [detail, fitView, recordId, sectionId, rootId, setEdges, setNodes])

  const expandNode = React.useCallback(
    async (nodeId: string) => {
      if (loadedRef.current.has(nodeId) || loadingRef.current.has(nodeId)) {
        expandedRef.current.add(nodeId)
        syncNodeFlags()
        return
      }

      const parsed = parseEntityGraphNodeId(nodeId)
      if (!parsed) {
        return
      }

      loadingRef.current.add(nodeId)
      syncNodeFlags()

      try {
        const nodeDetail = await queryClient.fetchQuery({
          queryKey: ['entity-detail', parsed.sectionId, parsed.recordId],
          queryFn: () => fetchEntityDetailData(parsed.sectionId, parsed.recordId),
          staleTime: 30_000,
        })

        const centerPosition =
          nodesRef.current.find((node) => node.id === nodeId)?.position ?? ROOT_POSITION
        const specs = graphNeighborsFromDetail(
          parsed.sectionId,
          parsed.recordId,
          nodeDetail,
        )

        loadedRef.current.add(nodeId)
        expandedRef.current.add(nodeId)
        mergeGraph(nodeId, centerPosition, specs)
      } catch {
        loadedRef.current.add(nodeId)
        expandedRef.current.add(nodeId)
      } finally {
        loadingRef.current.delete(nodeId)
        syncNodeFlags()
        window.requestAnimationFrame(() => {
          void fitView({ padding: 0.18, duration: 240 })
        })
      }
    },
    [fitView, mergeGraph, queryClient, syncNodeFlags],
  )

  const handleNodeClick = React.useCallback(
    (event: React.MouseEvent, node: Node<EntityGraphNodeData>) => {
      if (event.altKey) {
        openRecord(node.data.sectionId, node.data.recordId)
        return
      }
      void expandNode(node.id)
    },
    [expandNode, openRecord],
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
      minZoom={0.2}
      maxZoom={1.6}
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