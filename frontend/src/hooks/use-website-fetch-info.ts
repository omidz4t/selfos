import { useMutation, useQueryClient } from '@tanstack/react-query'
import { notify } from '@/lib/notifications'

import {
  fetchAllWebsiteInfo,
  fetchWebsiteInfo,
} from '@/lib/website-fetch-info-api'

export function useWebsiteFetchInfo() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (websiteId: string) => fetchWebsiteInfo(websiteId),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'websites'] })
      void queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'websites', response.website.id],
      })
      void queryClient.invalidateQueries({
        queryKey: ['entity-record', 'websites', response.website.id],
      })
      notify.success(`Fetched favicon for ${response.website.name}`)
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : 'Failed to fetch website favicon'
      notify.error(message)
    },
  })
}

export function useWebsiteFetchAllInfo() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (websiteIds: string[]) => fetchAllWebsiteInfo(websiteIds),
    onSuccess: ({ succeeded, failed, total }) => {
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'websites'] })
      void queryClient.invalidateQueries({ queryKey: ['entity-detail', 'websites'] })
      void queryClient.invalidateQueries({ queryKey: ['entity-record', 'websites'] })

      if (total === 0) {
        notify.info('No websites with a URL to fetch')
        return
      }

      if (failed > 0) {
        notify.warning(
          `Fetched favicons for ${succeeded} of ${total} websites`,
          failed < total ? { description: `${failed} failed` } : undefined,
        )
        return
      }

      notify.success(
        succeeded === 1
          ? 'Fetched favicon for 1 website'
          : `Fetched favicons for ${succeeded} websites`,
      )
    },
    onError: (error) => {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to fetch website favicons'
      notify.error(message)
    },
  })
}