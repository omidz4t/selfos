import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  fetchAzureWizardJob,
  syncAzureAccount,
  type AzureWizardJob,
} from '@/lib/azure-wizard-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'

function isTerminalJobStatus(status: AzureWizardJob['status']): boolean {
  return status === 'completed' || status === 'failed'
}

export function useAzureAccountSync() {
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
        queryKey: ['entity-detail', 'azure-accounts'],
      })

      if (accountId) {
        void queryClient.invalidateQueries({
          queryKey: ['entity-detail', 'azure-accounts', accountId],
        })
      }
    },
    [queryClient],
  )

  const syncMutation = useMutation({
    mutationFn: syncAzureAccount,
    onSuccess: (response, accountId) => {
      setJobId(response.job_id)
      setSyncingAccountId(accountId)
    },
    onError: (error: Error) => {
      notify.error(formatApiErrorMessage(error))
    },
  })

  const jobQuery = useQuery({
    queryKey: ['azure-wizard-job', jobId],
    queryFn: () => fetchAzureWizardJob(jobId!),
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
      notify.success(job.message ?? 'Azure account synced')
    } else if (job.status === 'failed') {
      notify.error(job.message ?? 'Azure sync failed')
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