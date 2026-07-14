import * as React from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  IconCrown,
  IconLoader2,
  IconRefresh,
  IconUserPlus,
  IconUsers,
} from '@tabler/icons-react'

import { ServerAccessActionDialog } from '@/components/server-access-action-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  listBedrudUsers,
  promoteBedrudUser,
  type BedrudSshCredentials,
  type BedrudUser,
} from '@/lib/bedrud-admin-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { notify } from '@/lib/notifications'
import { cn } from '@/lib/utils'

type BedrudUsersModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  jobId: string
  serverId: string
  serverRecord: Record<string, unknown>
  serverLabel: string
  appColor?: string
  serverUnavailable?: boolean
}

export function BedrudUsersModal({
  open,
  onOpenChange,
  jobId,
  serverId,
  serverRecord,
  serverLabel,
  appColor,
  serverUnavailable = false,
}: BedrudUsersModalProps) {
  const [accessDialogOpen, setAccessDialogOpen] = React.useState(false)
  const [credentials, setCredentials] =
    React.useState<BedrudSshCredentials | null>(null)
  const [users, setUsers] = React.useState<BedrudUser[]>([])
  const [loaded, setLoaded] = React.useState(false)
  const [promoteEmail, setPromoteEmail] = React.useState('')
  const wasLoadingRef = React.useRef(false)

  React.useEffect(() => {
    if (!open) {
      setAccessDialogOpen(false)
      setPromoteEmail('')
    }
  }, [open])

  const listMutation = useMutation({
    mutationFn: (creds: BedrudSshCredentials) => listBedrudUsers(jobId, creds),
    onSuccess: (data, creds) => {
      setCredentials(creds)
      setUsers(data.users)
      setLoaded(true)
      notify.success(
        data.total === 0
          ? 'No Bedrud users found — register via the web UI first'
          : `Loaded ${data.total} Bedrud user${data.total === 1 ? '' : 's'}`,
      )
    },
    onError: (error) => {
      notify.error(
        formatApiErrorMessage(error) || 'Failed to list Bedrud users',
      )
    },
  })

  const promoteMutation = useMutation({
    mutationFn: ({
      email,
      creds,
    }: {
      email: string
      creds: BedrudSshCredentials
    }) => promoteBedrudUser(jobId, email, creds),
    onSuccess: (data, variables) => {
      notify.success(data.message || `Promoted ${data.email} to admin`)
      setUsers((current) => {
        const emailLower = variables.email.toLowerCase()
        const exists = current.some(
          (user) => user.email.toLowerCase() === emailLower,
        )
        if (exists) {
          return current.map((user) =>
            user.email.toLowerCase() === emailLower
              ? { ...user, is_admin: true }
              : user,
          )
        }
        return [
          ...current,
          { email: variables.email, is_admin: true, name: null },
        ]
      })
      setPromoteEmail('')
      if (credentials) {
        listMutation.mutate(credentials)
      }
    },
    onError: (error) => {
      notify.error(
        formatApiErrorMessage(error) || 'Failed to promote Bedrud user',
      )
    },
  })

  React.useEffect(() => {
    if (listMutation.isPending) {
      wasLoadingRef.current = true
      return
    }
    if (
      wasLoadingRef.current &&
      !listMutation.isError &&
      accessDialogOpen
    ) {
      setAccessDialogOpen(false)
      wasLoadingRef.current = false
    }
  }, [accessDialogOpen, listMutation.isError, listMutation.isPending])

  const handlePromote = (email: string) => {
    const trimmed = email.trim()
    if (!trimmed || !trimmed.includes('@')) {
      notify.error('Enter a valid email address')
      return
    }
    if (!credentials) {
      notify.error('Load users first so SelfOS can reuse SSH credentials')
      setAccessDialogOpen(true)
      return
    }
    promoteMutation.mutate({ email: trimmed, creds: credentials })
  }

  const busy = listMutation.isPending || promoteMutation.isPending
  const listError = listMutation.isError
    ? formatApiErrorMessage(listMutation.error) || 'Failed to list users'
    : null

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[min(90vh,40rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="space-y-1 border-b border-border/60 px-5 py-4 pr-12 text-left">
            <DialogTitle className="flex items-center gap-2">
              <IconUsers
                className="size-4 shrink-0"
                style={appColor ? { color: appColor } : undefined}
              />
              Bedrud users &amp; admins
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              List accounts with{' '}
              <code className="rounded bg-muted px-1 font-mono text-[11px]">
                bedrud user list
              </code>{' '}
              and promote with{' '}
              <code className="rounded bg-muted px-1 font-mono text-[11px]">
                bedrud user promote --email
              </code>{' '}
              over SSH. Register in the web UI first, then promote.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {listError ? (
              <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {listError}
              </div>
            ) : null}

            <div className="space-y-2 rounded-lg border border-border/70 bg-muted/15 p-3">
              <div className="grid gap-1.5 sm:grid-cols-[1fr_auto] sm:items-end">
                <div className="grid gap-1.5">
                  <Label htmlFor="bedrud-promote-email">
                    Promote email to admin
                  </Label>
                  <Input
                    id="bedrud-promote-email"
                    type="email"
                    value={promoteEmail}
                    onChange={(event) => setPromoteEmail(event.target.value)}
                    placeholder="user@example.com"
                    disabled={busy || serverUnavailable}
                    autoComplete="off"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5"
                  style={
                    appColor ? { backgroundColor: appColor } : undefined
                  }
                  disabled={
                    busy || serverUnavailable || !promoteEmail.trim()
                  }
                  onClick={() => handlePromote(promoteEmail)}
                >
                  {promoteMutation.isPending ? (
                    <IconLoader2 className="size-4 animate-spin" />
                  ) : (
                    <IconCrown className="size-4" />
                  )}
                  Make admin
                </Button>
              </div>
              {!credentials ? (
                <p className="text-[11px] text-muted-foreground">
                  Load users once to unlock promote without re-entering SSH
                  each time (same session).
                </p>
              ) : null}
            </div>

            {loaded ? (
              users.length === 0 ? (
                <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                  No users on this Bedrud instance yet. Open the site, register
                  an account, then reload and promote that email.
                </div>
              ) : (
                <ScrollArea className="max-h-56 rounded-lg border border-border/70">
                  <ul className="divide-y divide-border/60">
                    {users.map((user) => (
                      <li
                        key={user.id ?? user.email}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {user.email}
                          </p>
                          {user.name ? (
                            <p className="truncate text-xs text-muted-foreground">
                              {user.name}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {user.is_admin ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                'gap-1 border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-400',
                              )}
                            >
                              <IconCrown className="size-3" />
                              Admin
                            </Badge>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 text-xs"
                              disabled={busy || serverUnavailable}
                              onClick={() => handlePromote(user.email)}
                            >
                              <IconUserPlus className="size-3.5" />
                              Make admin
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </ScrollArea>
              )
            ) : (
              <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                Load users from the server to see emails and promote admins.
              </div>
            )}
          </div>

          <DialogFooter className="border-t border-border/60 px-5 py-3 sm:justify-between">
            <p className="text-[11px] text-muted-foreground">
              {loaded
                ? `${users.length} user${users.length === 1 ? '' : 's'}`
                : serverLabel}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={busy || serverUnavailable}
                onClick={() => setAccessDialogOpen(true)}
              >
                {listMutation.isPending ? (
                  <IconLoader2 className="size-4 animate-spin" />
                ) : (
                  <IconRefresh className="size-4" />
                )}
                {listMutation.isPending
                  ? 'Loading…'
                  : loaded
                    ? 'Reload users'
                    : 'Load users'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ServerAccessActionDialog
        open={accessDialogOpen}
        onOpenChange={setAccessDialogOpen}
        mode="bedrud-users"
        serverId={serverId}
        serverRecord={serverRecord}
        serverLabel={serverLabel}
        onSshConnect={() => {}}
        onIntrospectStart={(creds) => {
          listMutation.mutate(creds)
        }}
        running={listMutation.isPending}
        externalError={listError}
      />
    </>
  )
}

/** @deprecated Use BedrudUsersModal */
export const BedrudUsersSection = BedrudUsersModal
