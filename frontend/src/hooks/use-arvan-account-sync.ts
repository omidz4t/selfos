import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  fetchArvanWizardJob,
  syncArvanAccount,
  type ArvanWizardJob,
} from '@/lib/arvan-wizard-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'

function isTerminalJobStatus(status: ArvanWizardJob['status']): boolean {
  return status === 'completed' || status === 'failed'
}

export function useArvanAccountSync() {
  const queryClient = useQueryClient()
  const [jobId, setJobId] = React.useState<string | null>(null)
  const [syncingAccountId, setSyncingAccountId] = React.useState<string | null>(
    null,
  )

  const invalidateSyncedData = React.useCallback(
    (accountId?: string | null) => {
      void queryClient.invalidateQueries({ queryKey: ['section-list'] })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'servers'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'domains'],
      })
      void queryClient.invalidateQueries({ queryKey: ['arvan-dns-domains'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'arvan-accounts'],
      })
      void queryClient.invalidateQueries({
        queryKey: ['arvan-account-stats'],
      })
      void queryClient.invalidateQueries({ queryKey: ['arvan-manager-accounts'] })
      void queryClient.invalidateQueries({ queryKey: ['arvan-manager-servers'] })
      void queryClient.invalidateQueries({ queryKey: ['arvan-dns-domains'] })

      if (accountId) {
        void queryClient.invalidateQueries({
          queryKey: ['entity-detail', 'arvan-accounts', accountId],
        })
        void queryClient.invalidateQueries({
          queryKey: ['entity-detail', 'servers'],
        })
        void queryClient.invalidateQueries({
          queryKey: ['arvan-account-stats', accountId],
        })
      }
    },
    [queryClient],
  )

  const syncMutation = useMutation({
    mutationFn: syncArvanAccount,
    onSuccess: (response, accountId) => {
      setJobId(response.job_id)
      setSyncingAccountId(accountId)
    },
    onError: (error: Error) => {
      notify.error(formatApiErrorMessage(error))
    },
  })

  const jobQuery = useQuery({
    queryKey: ['arvan-wizard-job', jobId],
    queryFn: () => fetchArvanWizardJob(jobId!),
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
      if (accountId) {
        void queryClient.refetchQueries({
          queryKey: ['arvan-account-stats', accountId],
        })
      }
      notify.success(job.message ?? 'Arvan account synced')
    } else if (job.status === 'failed') {
      notify.error(job.message ?? 'Arvan sync failed')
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