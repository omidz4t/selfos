import * as React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { IconLoader2 } from '@tabler/icons-react'

import {
  AZURE_OAUTH_MESSAGE_TYPE,
  exchangeAzureOAuthCode,
} from '@/lib/azure-wizard-api'
import { azureBrandColor } from '@/lib/azure-brand'

export const Route = createFileRoute('/azure/oauth/callback')({
  component: AzureOAuthCallbackPage,
})

function AzureOAuthCallbackPage() {
  const [message, setMessage] = React.useState('Completing Microsoft sign-in…')

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')?.trim() ?? ''
    const state = params.get('state')?.trim() ?? ''
    const error = params.get('error_description') ?? params.get('error')

    if (error) {
      setMessage(error)
      postToOpener({ ok: false, error })
      return
    }

    if (!code || !state) {
      const missing = 'Missing OAuth code or state in callback URL'
      setMessage(missing)
      postToOpener({ ok: false, error: missing })
      return
    }

    void exchangeAzureOAuthCode({ code, state })
      .then((result) => {
        setMessage('Signed in — you can close this window.')
        postToOpener({ ok: true, result })
        window.setTimeout(() => window.close(), 600)
      })
      .catch((exchangeError) => {
        const text =
          exchangeError instanceof Error
            ? exchangeError.message
            : 'OAuth exchange failed'
        setMessage(text)
        postToOpener({ ok: false, error: text })
      })
  }, [])

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <IconLoader2
        className="size-8 animate-spin"
        style={{ color: azureBrandColor }}
      />
      <p className="max-w-md text-sm text-muted-foreground">{message}</p>
    </div>
  )
}

function postToOpener(payload: {
  ok: boolean
  result?: Awaited<ReturnType<typeof exchangeAzureOAuthCode>>
  error?: string
}) {
  if (!window.opener || window.opener.closed) {
    return
  }

  window.opener.postMessage(
    { type: AZURE_OAUTH_MESSAGE_TYPE, ...payload },
    window.location.origin,
  )
}