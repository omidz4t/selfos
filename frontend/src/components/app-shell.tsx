import * as React from 'react'

import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CommandPaletteProvider } from '@/hooks/use-command-palette'
import { EntityEditModeProvider } from '@/hooks/use-entity-edit-mode'
import { EntityRecordPopupProvider } from '@/hooks/use-entity-record-popup'
import { JobsProvider } from '@/hooks/use-jobs'
import { NotificationProvider } from '@/hooks/use-notifications'
import { SectionPopupProvider } from '@/hooks/use-section-popup'

import { isDemoMode, isWasmDemoMode } from '@/lib/backend-config'

import { AppSidebar } from './app-sidebar'
import { CommandPalette } from './command-palette'
import { DemoModeBanner } from './demo-mode-banner'
import { EntityRecordPopupModal } from './entity-record-popup-modal'
import { PageContextMenu } from './page-context-menu'
import { SectionPopupModal } from './section-popup-modal'
import { SiteHeader } from './site-header'

/** Eagerly boot the Rust WASM demo core on the client when enabled. */
function useWasmDemoBoot() {
  React.useEffect(() => {
    if (!isDemoMode() || !isWasmDemoMode()) {
      return
    }
    void import('@/demo/wasm-bridge').then(({ ensureWasmDemo }) =>
      ensureWasmDemo().catch((error) => {
        console.error('[selfos-demo-wasm] failed to init:', error)
      }),
    )
  }, [])
}

export function AppShell({ children }: { children: React.ReactNode }) {
  useWasmDemoBoot()

  return (
    <NotificationProvider>
    <JobsProvider>
    <CommandPaletteProvider>
    <SectionPopupProvider>
    <EntityRecordPopupProvider>
    <EntityEditModeProvider>
    <TooltipProvider>
      <SidebarProvider
        style={
          {
            '--sidebar-width': '16rem',
            '--header-height': '3rem',
          } as React.CSSProperties
        }
      >
        <AppSidebar variant="inset" />
        <SidebarInset className="min-h-0">
          <DemoModeBanner />
          <SiteHeader />
          <PageContextMenu>{children}</PageContextMenu>
        </SidebarInset>
        <Toaster position="bottom-center" />
        <CommandPalette />
        <SectionPopupModal />
        <EntityRecordPopupModal />
      </SidebarProvider>
    </TooltipProvider>
    </EntityEditModeProvider>
    </EntityRecordPopupProvider>
    </SectionPopupProvider>
    </CommandPaletteProvider>
    </JobsProvider>
    </NotificationProvider>
  )
}