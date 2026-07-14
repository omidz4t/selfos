import { createFileRoute } from '@tanstack/react-router'

import { SettingsPage } from '@/components/settings-page'

export const Route = createFileRoute('/settings/')({
  component: SettingsRoutePage,
})

function SettingsRoutePage() {
  return <SettingsPage />
}