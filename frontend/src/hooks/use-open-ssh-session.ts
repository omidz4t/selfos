import { useNavigate } from '@tanstack/react-router'
import * as React from 'react'

import { useSshSessions } from '@/hooks/use-ssh-sessions'
import type { SshConnectConfig } from '@/lib/ssh-ws'

export function useOpenSshSession() {
  const { connect } = useSshSessions()
  const navigate = useNavigate()

  return React.useCallback(
    async (label: string, config: SshConnectConfig) => {
      const sessionId = await connect(label, config)
      navigate({
        to: '/ssh/$sessionId',
        params: { sessionId },
      })
    },
    [connect, navigate],
  )
}