import * as React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'
import {
  syncLinodeServerDelete,
  type ServerDeleteResponse,
} from '@/lib/server-delete-api'

const POLL_INTERVAL_MS = 30_000

function deleteSyncErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return 'Delete status API is unavailable. Restart the backend (make dev-stop-all && make dev).'
  }

  return formatApiErrorMessage(error) || 'Failed to check delete status'
}

export function useServerLinodeDeleteSync(
  serverId: string,
  enabled: boolean,
  onRemoved?: () => void,
) {
  const queryClient = useQueryClient()
  const [lastCheckedAt, setLastCheckedAt] = React.useState<Date | null>(null)
  const removedRef = React.useRef(false)

  const handleSyncResult = React.useCallback(
    (result: ServerDeleteResponse) => {
      setLastCheckedAt(new Date())

      if (!result.still_deleting && !removedRef.current) {
        removedRef.current = true
        void queryClient.invalidateQueries({ queryKey: ['section-list'] })
        void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
        notify.success('Server removed from SelfOS')
        onRemoved?.()
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['entity-detail', 'servers', serverId],
        })
        void queryClient.invalidateQueries({
          queryKey: ['entity-record', 'servers', serverId],
        })
      }
    },
    [onRemoved, queryClient, serverId],
  )

  const pollQuery = useQuery({
    queryKey: ['server-linode-delete-poll', serverId],
    queryFn: () => syncLinodeServerDelete(serverId),
    enabled,
    refetchInterval: enabled ? POLL_INTERVAL_MS : false,
    refetchIntervalInBackground: true,
  })

  React.useEffect(() => {
    const result = pollQuery.data
    if (!result) {
      return
    }
    handleSyncResult(result)
  }, [handleSyncResult, pollQuery.data])

  React.useEffect(() => {
    if (pollQuery.error) {
      notify.error(deleteSyncErrorMessage(pollQuery.error))
    }
  }, [pollQuery.error])

  React.useEffect(() => {
    if (!enabled) {
      removedRef.current = false
      setLastCheckedAt(null)
    }
  }, [enabled])

  return {
    syncing: pollQuery.isFetching,
    lastResult: pollQuery.data ?? null,
    lastCheckedAt,
    pollIntervalMs: POLL_INTERVAL_MS,
  }
}