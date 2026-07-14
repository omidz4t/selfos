import * as React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { syncMeLocalKeys } from '@/lib/me-local-keys-api'
import { probeLocalSshKey } from '@/lib/server-local-ssh-api'

export function useServerPeopleAccessSync(
  sectionId: string,
  serverId: string | undefined,
) {
  const queryClient = useQueryClient()
  const attemptedRef = React.useRef<string | null>(null)

  const { mutate } = useMutation({
    mutationFn: async () => {
      if (!serverId) {
        throw new Error('server id required')
      }
      await syncMeLocalKeys()
      return probeLocalSshKey(serverId)
    },
    onSettled: (result) => {
      if (
        result?.imported ||
        result?.already_configured ||
        result?.keys_imported_to_me ||
        result?.server_access_id
      ) {
        queryClient.invalidateQueries({
          queryKey: ['entity-detail', sectionId, serverId],
        })
      }
    },
  })

  React.useEffect(() => {
    if (sectionId !== 'servers' || !serverId || attemptedRef.current === serverId) {
      return
    }
    attemptedRef.current = serverId
    mutate()
  }, [mutate, sectionId, serverId])
}