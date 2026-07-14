import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { formatApiErrorMessage } from '@/lib/api-error-message'
import { syncMadmailStats } from '@/lib/madmail-stats-api'
import { notify } from '@/lib/notifications'

export type MadmailSyncCredentials = {
  username?: string
  password?: string
  private_key?: string
}

export function useMadmailStatsSync(jobId: string) {
  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationFn: (credentials: MadmailSyncCredentials) =>
      syncMadmailStats(jobId, credentials),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['background-job', jobId] })
      void queryClient.invalidateQueries({ queryKey: ['deployed-services'] })
      notify.success('Madmail stats synced')
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: ['background-job', jobId] })
      notify.error(formatApiErrorMessage(error) || 'Failed to sync Madmail stats')
    },
  })

  const reset = React.useCallback(() => {
    mutation.reset()
  }, [mutation])

  const syncError = mutation.isError
    ? formatApiErrorMessage(mutation.error) || 'Failed to sync Madmail stats'
    : null

  return {
    syncStats: mutation.mutate,
    syncing: mutation.isPending,
    syncError,
    reset,
  }
}