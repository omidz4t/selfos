import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  fetchLinodeWizardJob,
  syncLinodeAccount,
  type LinodeWizardJob,
} from '@/lib/linode-wizard-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'

function isTerminalJobStatus(status: LinodeWizardJob['status']): boolean {
  return status === 'completed' || status === 'failed'
}

export function useLinodeAccountSync() {
  const queryClient = useQueryClient()
  const [jobId, setJobId] = React.useState<string | null>(null)
  const [syncingAccountId, setSyncingAccountId] = React.useState<string | null>(
    null,
  )

  const invalidateSyncedData = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['section-list'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
    void queryClient.invalidateQueries({ queryKey: ['entity-detail', 'linode-accounts'] })
    void queryClient.invalidateQueries({ queryKey: ['linode-account-stats-servers'] })
    void queryClient.invalidateQueries({ queryKey: ['linode-account-stats-invoices'] })
    void queryClient.invalidateQueries({ queryKey: ['linode-account-stats-plans'] })
    void queryClient.invalidateQueries({ queryKey: ['linode-manager-accounts'] })
    void queryClient.invalidateQueries({ queryKey: ['linode-manager-instances'] })
    void queryClient.invalidateQueries({ queryKey: ['linode-manager-instance-stats'] })
    void queryClient.invalidateQueries({ queryKey: ['linode-manager-instance-transfer'] })
  }, [queryClient])

  const syncMutation = useMutation({
    mutationFn: syncLinodeAccount,
    onSuccess: (response, accountId) => {
      setJobId(response.job_id)
      setSyncingAccountId(accountId)
    },
    onError: (error: Error) => {
      notify.error(formatApiErrorMessage(error))
    },
  })

  const jobQuery = useQuery({
    queryKey: ['linode-wizard-job', jobId],
    queryFn: () => fetchLinodeWizardJob(jobId!),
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

    if (job.status === 'completed') {
      invalidateSyncedData()
      notify.success(job.message ?? 'Linode account synced')
    } else if (job.status === 'failed') {
      notify.error(job.message ?? 'Linode sync failed')
    }

    setJobId(null)
    setSyncingAccountId(null)
  }, [invalidateSyncedData, jobQuery.data])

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