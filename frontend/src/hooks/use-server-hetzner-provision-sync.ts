import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'
import {
  syncServerHetznerProvision,
  type HetznerProvisionSyncResponse,
} from '@/lib/server-hetzner-provision-api'

const POLL_INTERVAL_MS = 30_000

function provisionSyncErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return 'Provisioning status API is unavailable. Restart the backend (make dev-stop-all && make dev).'
  }

  return (
    formatApiErrorMessage(error) ||
    'Failed to check Hetzner provisioning status'
  )
}

export function useServerHetznerProvisionSync(
  serverId: string,
  enabled: boolean,
) {
  const queryClient = useQueryClient()
  const [lastCheckedAt, setLastCheckedAt] = React.useState<Date | null>(null)
  const previousStatusRef = React.useRef<string | null>(null)

  const invalidateServer = React.useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: ['entity-detail', 'servers', serverId],
    })
    void queryClient.invalidateQueries({
      queryKey: ['entity-record', 'servers', serverId],
    })
    void queryClient.invalidateQueries({
      queryKey: ['section-list', 'servers'],
    })
    void queryClient.invalidateQueries({
      queryKey: ['dashboard-stats'],
    })
  }, [queryClient, serverId])

  const handleSyncResult = React.useCallback(
    (result: HetznerProvisionSyncResponse) => {
      setLastCheckedAt(new Date())

      const previous = previousStatusRef.current
      previousStatusRef.current = result.status

      if (previous === 'provisioning' && !result.still_provisioning) {
        notify.success(
          result.ipv4
            ? `Hetzner server is ready · ${result.ipv4}`
            : 'Hetzner provisioning finished',
        )
      }

      void invalidateServer()
    },
    [invalidateServer],
  )

  const pollQuery = useQuery({
    queryKey: ['server-hetzner-provision-poll', serverId],
    queryFn: () => syncServerHetznerProvision(serverId),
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
    if (!enabled) {
      previousStatusRef.current = null
      setLastCheckedAt(null)
    }
  }, [enabled])

  const manualMutation = useMutation({
    mutationFn: () => syncServerHetznerProvision(serverId),
    onSuccess: (result) => {
      handleSyncResult(result)
    },
    onError: (error) => {
      notify.error(provisionSyncErrorMessage(error))
    },
  })

  const syncing = pollQuery.isFetching || manualMutation.isPending
  const lastResult = manualMutation.data ?? pollQuery.data ?? null

  return {
    syncNow: () => manualMutation.mutate(),
    syncing,
    lastResult,
    lastCheckedAt,
    pollIntervalMs: POLL_INTERVAL_MS,
    pollError: pollQuery.error ?? manualMutation.error ?? null,
  }
}