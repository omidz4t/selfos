import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { useRouterState } from '@tanstack/react-router'
import { IconDeviceFloppy, IconPencil, IconSearch } from '@tabler/icons-react'
import { Bell, Circle, ListTodo } from 'lucide-react'

import { BackendConnectionDialog } from '@/components/backend-connection-dialog'
import { apiGet } from '@/lib/api'
import { useCommandPalette } from '@/hooks/use-command-palette'
import { useOptionalEntityEditMode } from '@/hooks/use-entity-edit-mode'
import { parseEntityRecordPath } from '@/lib/entity-record-route'
import { useJobs } from '@/hooks/use-jobs'
import { useNotifications } from '@/hooks/use-notifications'
import { SiteBreadcrumb } from '@/components/site-breadcrumb'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'

export function SiteHeader() {
  const { setOpen } = useCommandPalette()
  const { unreadCount, setSheetOpen: setNotificationsOpen } = useNotifications()
  const { activeCount, setSheetOpen: setJobsOpen } = useJobs()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const [backendDialogOpen, setBackendDialogOpen] = React.useState(false)

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<{ status: string }>('/health'),
    refetchInterval: 15_000,
    retry: false,
  })

  const online = health?.status === 'ok'
  const entityRecord = parseEntityRecordPath(pathname)
  const editMode = useOptionalEntityEditMode()
  const registration = editMode?.registration ?? null
  const isEditing = editMode?.isEditing ?? false
  const isSaving = editMode?.isSaving ?? false
  const schema = editMode?.schema ?? null
  const startEdit = editMode?.startEdit
  const cancelEdit = editMode?.cancelEdit
  const save = editMode?.save

  const showEntityEdit =
    Boolean(entityRecord) &&
    Boolean(registration) &&
    registration?.section.id === entityRecord?.sectionId &&
    registration?.recordId === entityRecord?.recordId

  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full min-w-0 items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1 shrink-0" />
        <Separator
          orientation="vertical"
          className="mx-2 shrink-0 data-[orientation=vertical]:h-4"
        />
        <SiteBreadcrumb pathname={pathname} />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {showEntityEdit ? (
            isEditing ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2.5 text-[13px] text-muted-foreground"
                  onClick={() => cancelEdit?.()}
                  disabled={isSaving}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  className="h-8 gap-1.5 px-2.5 text-[13px]"
                  onClick={() => save?.()}
                  disabled={isSaving || !schema}
                >
                  <IconDeviceFloppy className="size-3.5" />
                  {isSaving ? 'Saving…' : 'Save'}
                  <kbd className="pointer-events-none hidden rounded border border-primary-foreground/25 bg-primary-foreground/10 px-1 py-0.5 font-sans text-[10px] sm:inline">
                    Ctrl S
                  </kbd>
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 px-2.5 text-[13px]"
                onClick={() => startEdit?.()}
                disabled={!schema}
              >
                <IconPencil className="size-3.5" />
                Edit
                <kbd className="pointer-events-none hidden rounded border bg-muted px-1 py-0.5 font-sans text-[10px] text-muted-foreground sm:inline">
                  Alt E
                </kbd>
              </Button>
            )
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="hidden h-8 w-56 justify-start gap-2 px-2.5 text-muted-foreground sm:flex"
            onClick={() => setOpen(true)}
          >
            <IconSearch className="size-4 shrink-0" />
            <span className="flex-1 text-left text-sm">Search…</span>
            <kbd className="pointer-events-none rounded border bg-muted px-1.5 py-0.5 font-sans text-[10px] text-muted-foreground">
              Ctrl K
            </kbd>
          </Button>
          <button
            type="button"
            onClick={() => setJobsOpen(true)}
            className="relative flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
            aria-label={
              activeCount > 0
                ? `Background jobs, ${activeCount} running`
                : 'Background jobs'
            }
          >
            <ListTodo className="size-4" />
            {activeCount > 0 ? (
              <span className="absolute top-1.5 right-1.5 flex min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-[9px] font-medium leading-none text-primary-foreground">
                {activeCount > 9 ? '9+' : activeCount}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="relative flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
            aria-label={
              unreadCount > 0
                ? `Notifications, ${unreadCount} unread`
                : 'Notifications'
            }
          >
            <Bell className="size-4" />
            {unreadCount > 0 ? (
              <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" />
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setBackendDialogOpen(true)}
            className={cn(
              'flex size-8 items-center justify-center rounded-md transition-colors hover:bg-muted/60',
              online ? 'text-emerald-500' : 'text-destructive',
            )}
            aria-label={
              online
                ? 'Backend connected. Show connection details.'
                : 'Backend offline. Show connection details.'
            }
          >
            <Circle className="size-3 fill-current" strokeWidth={0} />
          </button>
          <BackendConnectionDialog
            open={backendDialogOpen}
            onOpenChange={setBackendDialogOpen}
            online={online}
          />
        </div>
      </div>
    </header>
  )
}