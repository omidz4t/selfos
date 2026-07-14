import { Link } from '@tanstack/react-router'
import { IconArrowLeft, IconLayoutSidebar } from '@tabler/icons-react'

import { SettingsSidebarModulesSection } from '@/components/settings-sidebar-modules-section'
import { Button } from '@/components/ui/button'

export function SettingsSidebarModulesPage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-8 lg:px-6 lg:py-10">
      <header className="space-y-4">
        <Button asChild variant="ghost" size="sm" className="h-8 -ml-2 gap-1.5 px-2">
          <Link to="/settings">
            <IconArrowLeft className="size-3.5" />
            Settings
          </Link>
        </Button>
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <IconLayoutSidebar className="size-6 text-muted-foreground" />
            <h1 className="text-3xl font-bold tracking-tight">Sidebar modules</h1>
          </div>
          <p className="text-base text-muted-foreground">
            Show or hide groups and sections in the left panel to keep navigation
            simple. Pages stay reachable by URL, dashboard links, and the command
            palette (Ctrl+K).
          </p>
        </div>
      </header>

      <section className="rounded-xl border border-border/60 bg-card p-4 lg:p-5">
        <SettingsSidebarModulesSection />
      </section>
    </div>
  )
}
