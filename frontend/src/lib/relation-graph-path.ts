export const RELATION_GRAPH_PATH = '/relations/graph'

export function isRelationGraphPath(pathname: string): boolean {
  return (
    pathname === RELATION_GRAPH_PATH ||
    pathname.startsWith(`${RELATION_GRAPH_PATH}/`)
  )
}