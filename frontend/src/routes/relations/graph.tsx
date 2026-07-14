import { createFileRoute } from '@tanstack/react-router'

import { RelationGraphWorkspace } from '@/components/relation-graph-workspace'

export const Route = createFileRoute('/relations/graph')({
  component: RelationGraphPage,
})

function RelationGraphPage() {
  return <RelationGraphWorkspace />
}