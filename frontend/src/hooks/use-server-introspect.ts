import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { notify } from '@/lib/notifications'

import {
  fetchIntrospectJob,
  startServerIntrospect,
  type IntrospectJob,
} from '@/lib/server-introspect-api'

function isTerminalStatus(status: IntrospectJob['status']): boolean {
  return status === 'completed' || status === 'failed'
}

export function useServerIntrospect(serverId: string) {
  const queryClient = useQueryClient()
  const [jobId, setJobId] = React.useState<string | null>(null)

  const jobQuery = useQuery({
    queryKey: ['introspect-job', jobId],
    queryFn: () => fetchIntrospectJob(jobId!),
    enabled: jobId !== null,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (!status || isTerminalStatus(status)) {
        return false
      }
      return 1_000
    },
  })

  const notifiedJobIdRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    const job = jobQuery.data
    if (!job || !isTerminalStatus(job.status)) {
      return
    }
    if (notifiedJobIdRef.current === job.id) {
      return
    }
    notifiedJobIdRef.current = job.id

    void queryClient.invalidateQueries({
      queryKey: ['entity-detail', 'servers', serverId],
    })
    void queryClient.invalidateQueries({
      queryKey: ['entity-record', 'servers', serverId],
    })

    if (job.status === 'completed') {
      const summary = job.summary
      notify.success(
        summary
          ? `Synced ${summary.systemd_units} units and ${summary.discovered_services} services`
          : 'Server metadata synced',
      )
    } else if (job.message) {
      notify.error(job.message)
    }
  }, [jobQuery.data, queryClient, serverId])

  const startMutation = useMutation({
    mutationFn: (credentials: { password?: string; private_key?: string }) =>
      startServerIntrospect(serverId, credentials),
    onSuccess: (response) => {
      setJobId(response.job_id)
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : 'Failed to start server sync'
      notify.error(message)
    },
  })

  const running =
    startMutation.isPending ||
    (jobQuery.data?.status !== undefined &&
      !isTerminalStatus(jobQuery.data.status))

  const reset = React.useCallback(() => {
    setJobId(null)
  }, [])

  return {
    startIntrospect: startMutation.mutate,
    running,
    job: jobQuery.data,
    reset,
  }
}