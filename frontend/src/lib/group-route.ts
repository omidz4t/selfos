export function groupRoute(groupId: string) {
  return {
    to: '/groups/$groupId' as const,
    params: { groupId },
  }
}