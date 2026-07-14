import * as React from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconDeviceFloppy,
  IconLoader2,
  IconRefresh,
  IconSettings,
} from '@tabler/icons-react'

import { MonacoYamlEditor } from '@/components/monaco-yaml-editor'
import { ServerAccessActionDialog } from '@/components/server-access-action-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  loadBedrudConfig,
  saveBedrudConfig,
  type BedrudSshCredentials,
} from '@/lib/bedrud-admin-api'
import { apiGet } from '@/lib/api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'
import {
  introspectCredentialsFromResolvedAccess,
  resolveServerAccessList,
} from '@/lib/server-access-credentials'
import { cn } from '@/lib/utils'

type BedrudConfigModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  jobId: string
  serverId: string
  serverRecord: Record<string, unknown>
  serverLabel: string
  appColor?: string
  serverUnavailable?: boolean
}

export function BedrudConfigModal({
  open,
  onOpenChange,
  jobId,
  serverId,
  serverRecord,
  serverLabel,
  appColor,
  serverUnavailable = false,
}: BedrudConfigModalProps) {
  const [accessDialogOpen, setAccessDialogOpen] = React.useState(false)
  const [accessPurpose, setAccessPurpose] = React.useState<'load' | 'save'>(
    'load',
  )
  const [credentials, setCredentials] =
    React.useState<BedrudSshCredentials | null>(null)
  const [path, setPath] = React.useState('/etc/bedrud/config.yaml')
  const [content, setContent] = React.useState('')
  const [loaded, setLoaded] = React.useState(false)
  const [dirty, setDirty] = React.useState(false)
  const [restart, setRestart] = React.useState(true)
  const [expanded, setExpanded] = React.useState(false)
  const wasAccessBusyRef = React.useRef(false)
  const closeAfterSaveRef = React.useRef(false)
  const autoLoadAttemptedRef = React.useRef(false)
  const contentRef = React.useRef(content)
  const restartRef = React.useRef(restart)
  const credentialsRef = React.useRef(credentials)
  const loadedRef = React.useRef(loaded)
  const busyRef = React.useRef(false)

  React.useEffect(() => {
    contentRef.current = content
  }, [content])
  React.useEffect(() => {
    restartRef.current = restart
  }, [restart])
  React.useEffect(() => {
    credentialsRef.current = credentials
  }, [credentials])
  React.useEffect(() => {
    loadedRef.current = loaded
  }, [loaded])

  const accessRowsQuery = useQuery({
    queryKey: ['server-access', serverId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/server-access?server_id=${encodeURIComponent(serverId)}`,
      ),
    enabled: open,
    staleTime: 10_000,
  })

  const peopleQuery = useQuery({
    queryKey: ['relation-options', '/api/v1/people'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/people'),
    enabled: open,
    staleTime: 30_000,
  })

  const personKeysQuery = useQuery({
    queryKey: ['relation-options', '/api/v1/person-keys'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/person-keys'),
    enabled: open,
    staleTime: 30_000,
  })

  const defaultCredentials = React.useMemo((): BedrudSshCredentials | null => {
    const resolved = resolveServerAccessList(
      accessRowsQuery.data ?? [],
      serverRecord,
      peopleQuery.data ?? [],
      personKeysQuery.data ?? [],
    )
    const first = resolved[0]
    if (!first) {
      return null
    }
    return introspectCredentialsFromResolvedAccess(first)
  }, [
    accessRowsQuery.data,
    peopleQuery.data,
    personKeysQuery.data,
    serverRecord,
  ])

  const accessCatalogLoading =
    accessRowsQuery.isLoading ||
    peopleQuery.isLoading ||
    personKeysQuery.isLoading

  React.useEffect(() => {
    if (!open) {
      setAccessDialogOpen(false)
      setDirty(false)
      setExpanded(false)
      closeAfterSaveRef.current = false
      autoLoadAttemptedRef.current = false
    }
  }, [open])

  const loadMutation = useMutation({
    mutationFn: (creds: BedrudSshCredentials) => loadBedrudConfig(jobId, creds),
    onSuccess: (data, creds) => {
      setCredentials(creds)
      setPath(data.path)
      setContent(data.content)
      setLoaded(true)
      setDirty(false)
      notify.success(`Loaded config from ${data.path}`)
    },
    onError: (error) => {
      notify.error(
        formatApiErrorMessage(error) || 'Failed to load Bedrud config',
      )
    },
  })

  const saveMutation = useMutation({
    mutationFn: ({
      text,
      creds,
      doRestart,
    }: {
      text: string
      creds: BedrudSshCredentials
      doRestart: boolean
    }) => saveBedrudConfig(jobId, text, creds, doRestart),
    onSuccess: (data, variables) => {
      setCredentials(variables.creds)
      setPath(data.path)
      setContent(data.content)
      setLoaded(true)
      setDirty(false)
      notify.success(
        variables.doRestart
          ? `Saved ${data.path} and restarted bedrud`
          : `Saved ${data.path}`,
      )
      if (closeAfterSaveRef.current) {
        closeAfterSaveRef.current = false
        onOpenChange(false)
      }
    },
    onError: (error) => {
      closeAfterSaveRef.current = false
      notify.error(
        formatApiErrorMessage(error) || 'Failed to save Bedrud config',
      )
    },
  })

  const accessBusy = loadMutation.isPending || saveMutation.isPending
  busyRef.current = accessBusy || serverUnavailable

  React.useEffect(() => {
    if (accessBusy) {
      wasAccessBusyRef.current = true
      return
    }
    if (
      wasAccessBusyRef.current &&
      !loadMutation.isError &&
      !saveMutation.isError &&
      accessDialogOpen
    ) {
      setAccessDialogOpen(false)
      wasAccessBusyRef.current = false
    }
  }, [
    accessBusy,
    accessDialogOpen,
    loadMutation.isError,
    saveMutation.isError,
  ])

  // On open: auto-load config using stored credentials or the first usable server access.
  React.useEffect(() => {
    if (!open || serverUnavailable) {
      return
    }
    if (autoLoadAttemptedRef.current) {
      return
    }
    if (accessCatalogLoading) {
      return
    }
    if (loadMutation.isPending) {
      return
    }

    autoLoadAttemptedRef.current = true

    const creds = credentialsRef.current ?? defaultCredentials
    if (creds?.password || creds?.private_key) {
      loadMutation.mutate(creds)
      return
    }

    // No default access — prompt for credentials.
    setAccessPurpose('load')
    setAccessDialogOpen(true)
  }, [
    accessCatalogLoading,
    defaultCredentials,
    loadMutation,
    open,
    serverUnavailable,
  ])

  const openAccess = React.useCallback(
    (purpose: 'load' | 'save', options?: { closeAfterSave?: boolean }) => {
      setAccessPurpose(purpose)
      if (purpose === 'save') {
        closeAfterSaveRef.current = options?.closeAfterSave === true
      } else {
        closeAfterSaveRef.current = false
      }

      const fallbackCreds = defaultCredentials
      const creds = credentials ?? fallbackCreds

      if (creds && purpose === 'load') {
        loadMutation.mutate(creds)
        return
      }
      if (creds && purpose === 'save') {
        saveMutation.mutate({
          text: content,
          creds,
          doRestart: restart,
        })
        return
      }
      setAccessDialogOpen(true)
    },
    [
      content,
      credentials,
      defaultCredentials,
      loadMutation,
      restart,
      saveMutation,
    ],
  )

  const handleSaveAndClose = React.useCallback(() => {
    if (
      busyRef.current ||
      !loadedRef.current ||
      !contentRef.current.trim()
    ) {
      return
    }
    closeAfterSaveRef.current = true
    setAccessPurpose('save')
    const creds = credentialsRef.current ?? defaultCredentials
    if (creds?.password || creds?.private_key) {
      saveMutation.mutate({
        text: contentRef.current,
        creds,
        doRestart: restartRef.current,
      })
      return
    }
    setAccessDialogOpen(true)
  }, [defaultCredentials, saveMutation])

  const handleAccessCredentials = (creds: BedrudSshCredentials) => {
    setCredentials(creds)
    if (accessPurpose === 'save') {
      saveMutation.mutate({
        text: content,
        creds,
        doRestart: restart,
      })
      return
    }
    loadMutation.mutate(creds)
  }

  // Ctrl/Cmd+S → save and close (works even when Monaco has focus via capture + editor binding).
  React.useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) {
        return
      }
      if (event.key.toLowerCase() !== 's') {
        return
      }
      // Ignore when the SSH credentials dialog is on top.
      if (accessDialogOpen) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      handleSaveAndClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [accessDialogOpen, handleSaveAndClose, open])

  const busy = accessBusy
  const error = loadMutation.isError
    ? formatApiErrorMessage(loadMutation.error) || 'Load failed'
    : saveMutation.isError
      ? formatApiErrorMessage(saveMutation.error) || 'Save failed'
      : null

  // Editor fills remaining space when expanded; fixed height when not.
  const editorHeight = expanded ? '100%' : '28rem'

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className={cn(
            'flex flex-col gap-0 overflow-hidden p-0',
            expanded
              ? // True fullscreen — override DialogContent center/max-width defaults.
                '!top-0 !left-0 !h-dvh !w-screen !max-h-dvh !max-w-none !translate-x-0 !translate-y-0 !rounded-none sm:!max-w-none'
              : 'max-h-[min(92vh,48rem)] sm:max-w-3xl',
          )}
        >
          {/* Sit immediately left of Dialog close (absolute top-4 right-4). */}
          <button
            type="button"
            className="absolute top-4 right-12 z-10 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden [&_svg]:size-4"
            title={expanded ? 'Collapse editor' : 'Expand editor'}
            aria-label={expanded ? 'Collapse editor' : 'Expand editor'}
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? (
              <IconArrowsMinimize className="size-4" />
            ) : (
              <IconArrowsMaximize className="size-4" />
            )}
          </button>

          <DialogHeader className="space-y-1 border-b border-border/60 px-5 py-4 pr-20 text-left">
            <DialogTitle className="flex items-center gap-2">
              <IconSettings
                className="size-4 shrink-0"
                style={appColor ? { color: appColor } : undefined}
              />
              Edit Bedrud config
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Load{' '}
              <code className="rounded bg-muted px-1 font-mono text-[11px]">
                {path}
              </code>{' '}
              over SSH, edit YAML, then save and restart. Shortcut:{' '}
              <kbd className="rounded border bg-muted px-1 font-mono text-[10px]">
                Ctrl+S
              </kbd>{' '}
              saves and closes.
            </DialogDescription>
          </DialogHeader>

          <div className="flex min-h-0 flex-1 flex-col space-y-3 overflow-hidden px-5 py-4">
            {error ? (
              <div className="shrink-0 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            ) : null}

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <p className="truncate font-mono text-[11px] text-muted-foreground">
                {loadMutation.isPending || accessCatalogLoading
                  ? 'Loading config with default access…'
                  : loaded
                    ? path
                    : 'Config not loaded yet'}
                {dirty ? ' · unsaved changes' : ''}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={busy || serverUnavailable}
                onClick={() => openAccess('load')}
              >
                {loadMutation.isPending ? (
                  <IconLoader2 className="size-4 animate-spin" />
                ) : (
                  <IconRefresh className="size-4" />
                )}
                {loadMutation.isPending
                  ? 'Loading…'
                  : loaded
                    ? 'Reload'
                    : 'Load config'}
              </Button>
            </div>

            <MonacoYamlEditor
              active={open || expanded}
              value={content}
              onChange={(next) => {
                setContent(next)
                if (loaded) {
                  setDirty(true)
                }
              }}
              readOnly={busy || serverUnavailable || !loaded}
              height={editorHeight}
              className={cn(
                expanded ? 'min-h-0 flex-1' : 'shrink-0',
              )}
              onSaveShortcut={handleSaveAndClose}
              placeholder={
                loaded
                  ? undefined
                  : loadMutation.isPending || accessCatalogLoading
                    ? 'Loading config…'
                    : 'Waiting for SSH access…'
              }
            />

            <div className="flex shrink-0 items-center gap-2">
              <Checkbox
                id="bedrud-config-restart"
                checked={restart}
                onCheckedChange={(value) => setRestart(value === true)}
                disabled={busy}
              />
              <Label
                htmlFor="bedrud-config-restart"
                className="text-xs font-normal text-muted-foreground"
              >
                Restart bedrud after save (recommended)
              </Label>
            </div>
          </div>

          <DialogFooter className="border-t border-border/60 px-5 py-3 sm:justify-between">
            <p className="max-w-[14rem] truncate text-[11px] text-muted-foreground">
              {serverLabel}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={busy}
              >
                Close
              </Button>
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                style={appColor ? { backgroundColor: appColor } : undefined}
                disabled={
                  busy || serverUnavailable || !loaded || !content.trim()
                }
                onClick={() => openAccess('save')}
              >
                {saveMutation.isPending ? (
                  <IconLoader2 className="size-4 animate-spin" />
                ) : (
                  <IconDeviceFloppy className="size-4" />
                )}
                {saveMutation.isPending
                  ? restart
                    ? 'Saving & restarting…'
                    : 'Saving…'
                  : restart
                    ? 'Save & restart'
                    : 'Save'}
                <span className="ml-1 hidden text-[10px] opacity-70 sm:inline">
                  Ctrl+S
                </span>
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ServerAccessActionDialog
        open={accessDialogOpen}
        onOpenChange={setAccessDialogOpen}
        mode="bedrud-config"
        serverId={serverId}
        serverRecord={serverRecord}
        serverLabel={serverLabel}
        onSshConnect={() => {}}
        onIntrospectStart={handleAccessCredentials}
        running={accessBusy}
        externalError={error}
      />
    </>
  )
}
