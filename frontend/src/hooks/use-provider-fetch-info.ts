import { useMutation, useQueryClient } from '@tanstack/react-query'
import { notify } from '@/lib/notifications'

import {
  fetchAllProviderInfo,
  fetchProviderInfo,
} from '@/lib/provider-fetch-info-api'

export function useProviderFetchInfo() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (providerId: string) => fetchProviderInfo(providerId),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'providers'] })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'providers', response.provider.id],
      })
      void queryClient.invalidateQueries({
        queryKey: ['entity-record', 'providers', response.provider.id],
      })
      notify.success(`Fetched info for ${response.provider.name}`)
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : 'Failed to fetch provider info'
      notify.error(message)
    },
  })
}

export function useProviderFetchAllInfo() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (providerIds: string[]) => fetchAllProviderInfo(providerIds),
    onSuccess: ({ succeeded, failed, total }) => {
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'providers'] })
      void queryClient.invalidateQueries({ queryKey: ['entity-detail', 'providers'] })
      void queryClient.invalidateQueries({ queryKey: ['entity-record', 'providers'] })

      if (total === 0) {
        notify.info('No providers with a website or API URL to fetch')
        return
      }

      if (failed > 0) {
        notify.warning(
          `Fetched info for ${succeeded} of ${total} providers`,
          failed < total
            ? { description: `${failed} failed` }
            : undefined,
        )
        return
      }

      notify.success(
        succeeded === 1
          ? 'Fetched info for 1 provider'
          : `Fetched info for ${succeeded} providers`,
      )
    },
    onError: (error) => {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to fetch provider info'
      notify.error(message)
    },
  })
}