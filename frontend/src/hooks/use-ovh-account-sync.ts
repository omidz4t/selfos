import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  fetchOvhWizardJob,
  syncOvhAccount,
  type OvhWizardJob,
} from '@/lib/ovh-wizard-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'

function isTerminalJobStatus(status: OvhWizardJob['status']): boolean {
  return status === 'completed' || status === 'failed'
}

export function useOvhAccountSync() {
  const queryClient = useQueryClient()
  const [jobId, setJobId] = React.useState<string | null>(null)
  const [syncingAccountId, setSyncingAccountId] = React.useState<string | null>(
    null,
  )

  const invalidateSyncedData = React.useCallback(
    (accountId?: string | null) => {
      void queryClient.invalidateQueries({ queryKey: ['section-list'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'ovh-accounts'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['ovh-account-stats-servers'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['ovh-account-stats-invoices'],
      })

      if (accountId) {
        void queryClient.invalidateQueries({
          queryKey: ['entity-detail', 'ovh-accounts', accountId],
        })
        void queryClient.invalidateQueries({
          queryKey: ['ovh-account-stats-servers', accountId],
        })
        void queryClient.invalidateQueries({
          queryKey: ['ovh-account-stats-invoices', accountId],
        })
      }
    },
    [queryClient],
  )

  const syncMutation = useMutation({
    mutationFn: syncOvhAccount,
    onSuccess: (response, accountId) => {
      setJobId(response.job_id)
      setSyncingAccountId(accountId)
    },
    onError: (error: Error) => {
      notify.error(formatApiErrorMessage(error))
    },
  })

  const jobQuery = useQuery({
    queryKey: ['ovh-wizard-job', jobId],
    queryFn: () => fetchOvhWizardJob(jobId!),
    enabled: jobId !== null,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (!status || isTerminalJobStatus(status)) {
        return false
      }
      return 1_000
    },
  })

  React.useEffect(() => {
    const job = jobQuery.data
    const accountId = syncingAccountId
    if (!job || !isTerminalJobStatus(job.status)) {
      return
    }

    if (job.status === 'completed') {
      invalidateSyncedData(accountId)
      notify.success(job.message ?? 'OVH account synced')
    } else if (job.status === 'failed') {
      notify.error(job.message ?? 'OVH sync failed')
    }

    setJobId(null)
    setSyncingAccountId(null)
  }, [invalidateSyncedData, jobQuery.data, syncingAccountId])

  const sync = React.useCallback(
    (accountId: string) => {
      if (syncMutation.isPending || jobId !== null) {
        return
      }
      syncMutation.mutate(accountId)
    },
    [jobId, syncMutation],
  )

  return {
    sync,
    syncingAccountId,
    isSyncing: syncMutation.isPending || jobId !== null,
  }
}