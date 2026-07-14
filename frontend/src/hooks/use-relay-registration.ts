import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { formatApiErrorMessage } from '@/lib/api-error-message'
import {
  setRelayRegistration,
  syncRelayRegistration,
  type RelayRegistrationCredentials,
} from '@/lib/relay-registration-api'
import { notify } from '@/lib/notifications'

export type RelayRegistrationAction = 'sync' | 'close' | 'open'

export function useRelayRegistration(jobId: string) {
  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationFn: ({
      action,
      credentials,
    }: {
      action: RelayRegistrationAction
      credentials: RelayRegistrationCredentials
    }) => {
      if (action === 'sync') {
        return syncRelayRegistration(jobId, credentials)
      }
      return setRelayRegistration(jobId, action === 'open', credentials)
    },
    onSuccess: (response, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['background-job', jobId] })
      void queryClient.invalidateQueries({ queryKey: ['deployed-services'] })
      if (variables.action === 'sync') {
        notify.success(
          `Synced relay stats · ${response.registered_accounts} registered account${
            response.registered_accounts === 1 ? '' : 's'
          }`,
        )
      } else if (variables.action === 'close') {
        notify.success('Registration closed')
      } else {
        notify.success('Registration opened')
      }
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: ['background-job', jobId] })
      notify.error(
        formatApiErrorMessage(error) || 'Failed to update relay registration',
      )
    },
  })

  const reset = React.useCallback(() => {
    mutation.reset()
  }, [mutation])

  const actionError = mutation.isError
    ? formatApiErrorMessage(mutation.error) ||
      'Failed to update relay registration'
    : null

  return {
    runRegistrationAction: mutation.mutate,
    running: mutation.isPending,
    actionError,
    reset,
  }
}