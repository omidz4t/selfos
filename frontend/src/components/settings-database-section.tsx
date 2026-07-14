import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconAlertTriangle,
  IconDatabaseImport,
  IconDownload,
  IconLoader2,
  IconTrash,
} from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  databaseExportUrl,
  fetchDatabaseInfo,
  formatDatabaseBytes,
  importDatabase,
  wipeDatabase,
} from '@/lib/database-admin-api'
import { notify } from '@/lib/notifications'

const WIPE_CONFIRM_PHRASE = 'DELETE ALL DATA'

function SettingsRow({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-2 py-3 text-sm first:pt-0 last:pb-0 sm:grid-cols-[180px_1fr] sm:items-start sm:gap-4">
      <span className="text-muted-foreground">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function SettingsDatabaseSection() {
  const queryClient = useQueryClient()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [pendingFile, setPendingFile] = React.useState<File | null>(null)
  const [importConfirmOpen, setImportConfirmOpen] = React.useState(false)
  const [wipeConfirmOpen, setWipeConfirmOpen] = React.useState(false)
  const [wipeConfirmText, setWipeConfirmText] = React.useState('')

  const infoQuery = useQuery({
    queryKey: ['database-info'],
    queryFn: fetchDatabaseInfo,
    staleTime: 30_000,
  })

  const importMutation = useMutation({
    mutationFn: (file: File) => importDatabase(file),
    onSuccess: (result) => {
      setImportConfirmOpen(false)
      setPendingFile(null)
      notify.success(result.message)
      void queryClient.invalidateQueries({ queryKey: ['database-info'] })
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to import database',
      )
    },
  })

  const wipeMutation = useMutation({
    mutationFn: () => wipeDatabase(),
    onSuccess: (result) => {
      setWipeConfirmOpen(false)
      setWipeConfirmText('')
      notify.success(result.message)
      // Clear cached entity lists so the UI reflects the empty database.
      void queryClient.invalidateQueries()
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to delete database data',
      )
    },
  })

  const info = infoQuery.data
  const busy = importMutation.isPending || wipeMutation.isPending
  const wipeConfirmed = wipeConfirmText.trim() === WIPE_CONFIRM_PHRASE

  function handleFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!file) {
      return
    }
    setPendingFile(file)
    setImportConfirmOpen(true)
  }

  return (
    <>
      <div className="divide-y divide-border/60">
        <SettingsRow label="Database file">
          {infoQuery.isLoading ? (
            <span className="text-muted-foreground">Loading…</span>
          ) : infoQuery.isError ? (
            <span className="text-destructive">
              {infoQuery.error instanceof Error
                ? infoQuery.error.message
                : 'Could not load database info'}
            </span>
          ) : (
            <p className="font-mono text-xs break-all">{info?.path ?? '—'}</p>
          )}
        </SettingsRow>
        <SettingsRow label="File size">
          <p>{info ? formatDatabaseBytes(info.size_bytes) : '—'}</p>
        </SettingsRow>
        <SettingsRow label="Export">
          <div className="space-y-2">
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <a href={databaseExportUrl()} download>
                <IconDownload className="size-4" />
                Download database
              </a>
            </Button>
            <p className="text-xs text-muted-foreground">
              Downloads a consistent SQLite snapshot of the current SelfOS
              database.
            </p>
          </div>
        </SettingsRow>
        <SettingsRow label="Import">
          <div className="space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".db,.sqlite,.sqlite3,application/octet-stream"
              className="hidden"
              onChange={handleFileSelected}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={busy || infoQuery.isError}
              onClick={() => fileInputRef.current?.click()}
            >
              {importMutation.isPending ? (
                <IconLoader2 className="size-4 animate-spin" />
              ) : (
                <IconDatabaseImport className="size-4" />
              )}
              Import database…
            </Button>
            <p className="text-xs text-muted-foreground">
              Replaces the live database file with an uploaded SQLite backup
              (supports multi‑MB exports). A pre-import copy is saved beside the
              database file. The API reloads automatically; reconnect SSH
              sessions if they were open.
            </p>
          </div>
        </SettingsRow>
        <SettingsRow label="Delete all data">
          <div className="space-y-2">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="gap-1.5"
              disabled={busy || infoQuery.isError}
              onClick={() => {
                setWipeConfirmText('')
                setWipeConfirmOpen(true)
              }}
            >
              {wipeMutation.isPending ? (
                <IconLoader2 className="size-4 animate-spin" />
              ) : (
                <IconTrash className="size-4" />
              )}
              Delete all database data…
            </Button>
            <p className="text-xs text-muted-foreground">
              Removes every row from the local SelfOS SQLite database. Does{' '}
              <span className="font-medium text-foreground">not</span> delete
              cloud resources (servers, domains, DNS records, provider accounts
              at the provider). A pre-wipe backup is saved beside the database
              file.
            </p>
          </div>
        </SettingsRow>
      </div>

      <Dialog open={importConfirmOpen} onOpenChange={setImportConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>Import database?</DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                This will replace the current SelfOS database with{' '}
                <span className="font-medium text-foreground">
                  {pendingFile?.name ?? 'the selected file'}
                </span>
                .
              </p>
              <p>
                A backup of the current database is written next to the live
                file before import. The API reloads the new file automatically.
              </p>
            </div>
          </DialogDescription>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setImportConfirmOpen(false)
                setPendingFile(null)
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy || !pendingFile}
              onClick={() => {
                if (pendingFile) {
                  importMutation.mutate(pendingFile)
                }
              }}
            >
              {importMutation.isPending ? (
                <>
                  <IconLoader2 className="size-4 animate-spin" />
                  Importing…
                </>
              ) : (
                'Import and replace'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={wipeConfirmOpen}
        onOpenChange={(open) => {
          setWipeConfirmOpen(open)
          if (!open) {
            setWipeConfirmText('')
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogTitle className="flex items-center gap-2">
            <IconAlertTriangle className="size-5 text-destructive" />
            Delete all database data?
          </DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                This permanently deletes{' '}
                <span className="font-medium text-foreground">
                  all local SelfOS records
                </span>{' '}
                (servers, accounts, domains, tags, jobs, etc.) from the
                database.
              </p>
              <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-xs leading-relaxed text-foreground">
                <IconAlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
                <p>
                  Remote resources are <strong>not</strong> deleted — only this
                  app&apos;s SQLite data. Your Linode/Hetzner/Cloudflare
                  infrastructure stays as-is. A backup is written next to the
                  database file first.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="wipe-confirm">
                  Type{' '}
                  <span className="font-mono font-medium text-foreground">
                    {WIPE_CONFIRM_PHRASE}
                  </span>{' '}
                  to confirm
                </Label>
                <Input
                  id="wipe-confirm"
                  value={wipeConfirmText}
                  onChange={(event) => setWipeConfirmText(event.target.value)}
                  placeholder={WIPE_CONFIRM_PHRASE}
                  autoComplete="off"
                  disabled={wipeMutation.isPending}
                />
              </div>
            </div>
          </DialogDescription>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={wipeMutation.isPending}
              onClick={() => {
                setWipeConfirmOpen(false)
                setWipeConfirmText('')
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!wipeConfirmed || wipeMutation.isPending}
              onClick={() => wipeMutation.mutate()}
            >
              {wipeMutation.isPending ? (
                <>
                  <IconLoader2 className="size-4 animate-spin" />
                  Deleting…
                </>
              ) : (
                <>
                  <IconTrash className="size-4" />
                  Delete all data
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}