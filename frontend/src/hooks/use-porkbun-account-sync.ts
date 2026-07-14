import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  fetchPorkbunWizardJob,
  syncPorkbunAccount,
  type PorkbunWizardJob,
} from '@/lib/porkbun-wizard-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'

function isTerminalJobStatus(status: PorkbunWizardJob['status']): boolean {
  return status === 'completed' || status === 'failed'
}

export function usePorkbunAccountSync() {
  const queryClient = useQueryClient()
  const [jobId, setJobId] = React.useState<string | null>(null)
  const [syncingAccountId, setSyncingAccountId] = React.useState<string | null>(
    null,
  )

  const invalidateSyncedData = React.useCallback(
    (accountId: string) => {
      void queryClient.invalidateQueries({ queryKey: ['section-list'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      void queryClient.invalidateQueries({ queryKey: ['porkbun-dns-domains'] })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'porkbun-accounts', accountId],
      })
      void queryClient.invalidateQueries({
        queryKey: ['porkbun-account-stats-domains', accountId],
      })
      void queryClient.invalidateQueries({
        queryKey: ['porkbun-account-stats-invoices', accountId],
      })
    },
    [queryClient],
  )

  const syncMutation = useMutation({
    mutationFn: syncPorkbunAccount,
    onSuccess: (response, accountId) => {
      setJobId(response.job_id)
      setSyncingAccountId(accountId)
    },
    onError: (error: Error) => {
      notify.error(formatApiErrorMessage(error))
    },
  })

  const jobQuery = useQuery({
    queryKey: ['porkbun-wizard-job', jobId],
    queryFn: () => fetchPorkbunWizardJob(jobId!),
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
    if (!job || !isTerminalJobStatus(job.status)) {
      return
    }

    const accountId = syncingAccountId

    if (job.status === 'completed') {
      if (accountId) {
        invalidateSyncedData(accountId)
      } else {
        void queryClient.invalidateQueries({ queryKey: ['section-list'] })
      }
      notify.success(job.message ?? 'Porkbun account synced')
    } else if (job.status === 'failed') {
      notify.error(job.message ?? 'Porkbun sync failed')
    }

    setJobId(null)
    setSyncingAccountId(null)
  }, [invalidateSyncedData, jobQuery.data, queryClient, syncingAccountId])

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