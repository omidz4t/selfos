import { createFileRoute } from '@tanstack/react-router'

import { SettingsSidebarModulesPage } from '@/components/settings-sidebar-modules-page'

export const Route = createFileRoute('/settings/modules')({
  component: SettingsModulesRoutePage,
})

function SettingsModulesRoutePage() {
  return <SettingsSidebarModulesPage />
}
