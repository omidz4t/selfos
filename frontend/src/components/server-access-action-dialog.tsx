import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconDatabaseImport,
  IconKey,
  IconLock,
  IconTerminal2,
  IconUserPlus,
} from '@tabler/icons-react'

import { apiGet, apiPost } from '@/lib/api'
import { relationLabel } from '@/form-builder/values'
import { entityIdFrom, isEntityId } from '@/lib/entity-id'
import {
  introspectCredentialsFromResolvedAccess,
  keysForPerson,
  resolveServerAccessList,
  sshConfigFromResolvedAccess,
  type ResolvedServerAccess,
} from '@/lib/server-access-credentials'
import { formatSshCommand, type SshConnectConfig } from '@/lib/ssh-ws'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

type RelayRegistrationPurpose = 'sync' | 'close' | 'open'

type ServerAccessActionDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode:
    | 'ssh'
    | 'introspect'
    | 'madmail-sync'
    | 'bedrud-users'
    | 'bedrud-replace-binary'
    | 'bedrud-update-release'
    | 'bedrud-config'
    | 'relay-registration'
  relayRegistrationPurpose?: RelayRegistrationPurpose
  serverId: string
  serverRecord: Record<string, unknown>
  serverLabel: string
  onSshConnect: (config: SshConnectConfig) => void
  onIntrospectStart: (credentials: {
    username?: string
    password?: string
    private_key?: string
  }) => void
  running?: boolean
  externalError?: string | null
}

type AccessMethod = 'password' | 'ssh_key'
type KeyMode = 'existing' | 'new'

function formatAccessMethod(method: string): string {
  return method.replace(/_/g, ' ')
}

export function ServerAccessActionDialog({
  open,
  onOpenChange,
  mode,
  relayRegistrationPurpose = 'sync',
  serverId,
  serverRecord,
  serverLabel,
  onSshConnect,
  onIntrospectStart,
  running = false,
  externalError = null,
}: ServerAccessActionDialogProps) {
  const queryClient = useQueryClient()
  const [view, setView] = React.useState<'pick' | 'create'>('pick')
  const [selectedAccessId, setSelectedAccessId] = React.useState('')
  const [personId, setPersonId] = React.useState('')
  const [accessMethod, setAccessMethod] = React.useState<AccessMethod>('ssh_key')
  const [username, setUsername] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [keyMode, setKeyMode] = React.useState<KeyMode>('existing')
  const [keyId, setKeyId] = React.useState('')
  const [newKeyName, setNewKeyName] = React.useState('')
  const [newKeyValue, setNewKeyValue] = React.useState('')
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const defaultUsername = String(serverRecord.ssh_user ?? 'root').trim() || 'root'

  const { data: accessRows = [], isLoading: accessLoading } = useQuery({
    queryKey: ['server-access', serverId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/server-access?server_id=${encodeURIComponent(serverId)}`,
      ),
    enabled: open,
    staleTime: 10_000,
  })

  const { data: people = [], isLoading: peopleLoading } = useQuery({
    queryKey: ['relation-options', '/api/v1/people'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/people'),
    enabled: open,
    staleTime: 30_000,
  })

  const { data: personKeys = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/person-keys'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/person-keys'),
    enabled: open,
    staleTime: 30_000,
  })

  const { data: keyAccessRows = [] } = useQuery({
    queryKey: ['relation-options', '/api/v1/person-key-access'],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>('/api/v1/person-key-access'),
    enabled: open,
    staleTime: 30_000,
  })

  const resolvedAccesses = React.useMemo(
    () => resolveServerAccessList(accessRows, serverRecord, people, personKeys),
    [accessRows, people, personKeys, serverRecord],
  )

  const resolvedById = React.useMemo(
    () => new Map(resolvedAccesses.map((entry) => [entry.accessId, entry])),
    [resolvedAccesses],
  )

  const availableKeys = React.useMemo(
    () =>
      personId
        ? keysForPerson(personId, personKeys, keyAccessRows)
        : [],
    [keyAccessRows, personId, personKeys],
  )

  const resetForm = React.useCallback(() => {
    setPersonId('')
    setAccessMethod('ssh_key')
    setUsername(defaultUsername)
    setPassword('')
    setKeyMode('existing')
    setKeyId('')
    setNewKeyName('')
    setNewKeyValue('')
    setErrorMessage(null)
  }, [defaultUsername])

  React.useEffect(() => {
    if (!open) {
      setView('pick')
      setSelectedAccessId('')
      resetForm()
      return
    }

    resetForm()
    if (resolvedAccesses.length === 0) {
      setView('create')
      return
    }

    setView('pick')
    setSelectedAccessId(resolvedAccesses[0]?.accessId ?? '')
  }, [open, resetForm, resolvedAccesses])

  React.useEffect(() => {
    if (!open || view !== 'create') {
      return
    }
    setUsername((current) => current || defaultUsername)
  }, [defaultUsername, open, view])

  React.useEffect(() => {
    if (!personId) {
      setKeyId('')
      return
    }
    if (availableKeys.length === 0) {
      setKeyMode('new')
      setKeyId('')
      return
    }
    setKeyMode('existing')
    setKeyId(String(availableKeys[0]?.id ?? ''))
  }, [availableKeys, personId])

  const createMutation = useMutation({
    mutationFn: async () => {
      const selectedPersonId = personId.trim()
      if (!isEntityId(selectedPersonId)) {
        throw new Error('Select a person')
      }

      const trimmedUsername = username.trim() || defaultUsername

      let resolvedKeyId = keyId.trim()
      if (accessMethod === 'ssh_key') {
        if (keyMode === 'new') {
          const keyValue = newKeyValue.trim()
          if (!keyValue) {
            throw new Error('Private key is required')
          }
          const createdKey = await apiPost<Record<string, unknown>>(
            '/api/v1/person-keys',
            {
              person_id: selectedPersonId,
              key_name: newKeyName.trim() || 'SSH key',
              key_type: 'ssh',
              key_value: keyValue,
              is_active: true,
            },
          )
          resolvedKeyId = String(createdKey.id ?? '')
        }

        if (!isEntityId(resolvedKeyId)) {
          throw new Error('Select or create an SSH key')
        }
      }

      if (accessMethod === 'password' && !password.trim()) {
        throw new Error('Password is required')
      }

      return apiPost<Record<string, unknown>>('/api/v1/server-access', {
        server_id: serverId,
        person_id: selectedPersonId,
        access_method: accessMethod,
        username: trimmedUsername,
        ...(accessMethod === 'password'
          ? { password_hash: password.trim() }
          : { key_id: resolvedKeyId }),
      })
    },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['server-access', serverId] })
      await queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'servers', serverId],
      })
      await queryClient.invalidateQueries({ queryKey: ['relation-options'] })

      const createdId = entityIdFrom(created.id)
      const resolved = resolveServerAccessList(
        [created],
        serverRecord,
        people,
        [
          ...personKeys,
          ...(keyMode === 'new' && created.key_id
            ? [
                {
                  id: created.key_id,
                  person_id: personId,
                  key_name: newKeyName.trim() || 'SSH key',
                  key_type: 'ssh',
                  key_value: newKeyValue.trim(),
                  is_active: true,
                },
              ]
            : []),
        ],
      )[0]

      if (resolved) {
        runAction(resolved)
        return
      }

      if (createdId) {
        setSelectedAccessId(createdId)
        setView('pick')
      }
    },
    onError: (error) => {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to save server access',
      )
    },
  })

  const runAction = (access: ResolvedServerAccess) => {
    if (mode === 'ssh') {
      onSshConnect(sshConfigFromResolvedAccess(serverRecord, access))
      onOpenChange(false)
      return
    }

    onIntrospectStart(introspectCredentialsFromResolvedAccess(access))
    if (
      mode !== 'madmail-sync' &&
      mode !== 'bedrud-users' &&
      mode !== 'bedrud-replace-binary' &&
      mode !== 'bedrud-update-release' &&
      mode !== 'bedrud-config' &&
      mode !== 'relay-registration'
    ) {
      onOpenChange(false)
    }
  }

  const handlePrimary = () => {
    setErrorMessage(null)

    if (view === 'pick') {
      const selected = resolvedById.get(selectedAccessId)
      if (!selected) {
        setErrorMessage('Select a server access record with valid credentials')
        return
      }
      runAction(selected)
      return
    }

    createMutation.mutate()
  }

  const sshCommand = formatSshCommand({
    host: String(serverRecord.ipv4 ?? serverRecord.hostname ?? 'host'),
    port: Number.parseInt(String(serverRecord.ssh_port ?? ''), 10) || 22,
    username: username.trim() || defaultUsername,
  })

  const title =
    mode === 'ssh' ? (
      <>
        <IconTerminal2 className="size-4" />
        SSH Terminal
      </>
    ) : mode === 'madmail-sync' ? (
      <>
        <IconDatabaseImport className="size-4" />
        Sync Madmail stats
      </>
    ) : mode === 'bedrud-users' ? (
      <>
        <IconUserPlus className="size-4" />
        Load Bedrud users
      </>
    ) : mode === 'bedrud-replace-binary' ? (
      <>
        <IconDatabaseImport className="size-4" />
        Upload Bedrud binary
      </>
    ) : mode === 'bedrud-update-release' ? (
      <>
        <IconDatabaseImport className="size-4" />
        Update Bedrud version
      </>
    ) : mode === 'bedrud-config' ? (
      <>
        <IconDatabaseImport className="size-4" />
        Bedrud config SSH
      </>
    ) : mode === 'relay-registration' ? (
      <>
        <IconLock className="size-4" />
        {relayRegistrationPurpose === 'close'
          ? 'Close registration'
          : relayRegistrationPurpose === 'open'
            ? 'Open registration'
            : 'Sync registration status'}
      </>
    ) : (
      <>
        <IconDatabaseImport className="size-4" />
        Sync from server
      </>
    )

  const primaryLabel =
    view === 'pick'
      ? mode === 'ssh'
        ? 'Connect'
        : running
          ? 'Syncing…'
          : mode === 'madmail-sync'
            ? 'Start sync'
            : mode === 'bedrud-users'
              ? running
                ? 'Loading…'
                : 'Load users'
              : mode === 'bedrud-replace-binary'
                ? running
                  ? 'Uploading…'
                  : 'Upload & replace'
                : mode === 'bedrud-update-release'
                  ? running
                    ? 'Updating…'
                    : 'Download & update'
                  : mode === 'bedrud-config'
                    ? running
                      ? 'Working…'
                      : 'Continue'
                    : mode === 'relay-registration'
                      ? relayRegistrationPurpose === 'close'
                        ? 'Close registration'
                        : relayRegistrationPurpose === 'open'
                          ? 'Open registration'
                          : 'Start sync'
                      : 'Start sync'
      : createMutation.isPending
        ? 'Saving…'
        : mode === 'ssh'
          ? 'Save & connect'
          : mode === 'madmail-sync'
            ? 'Save & sync stats'
            : mode === 'bedrud-users'
              ? running
                ? 'Loading…'
                : 'Save & load users'
              : mode === 'bedrud-replace-binary'
                ? running
                  ? 'Uploading…'
                  : 'Save & upload'
                : mode === 'bedrud-update-release'
                  ? running
                    ? 'Updating…'
                    : 'Save & update'
                  : mode === 'bedrud-config'
                    ? running
                      ? 'Working…'
                      : 'Save & continue'
                    : mode === 'relay-registration'
                      ? relayRegistrationPurpose === 'close'
                        ? 'Save & close registration'
                        : relayRegistrationPurpose === 'open'
                          ? 'Save & open registration'
                          : 'Save & sync status'
                      : 'Save & sync'

  const primaryDisabled =
    view === 'pick'
      ? !selectedAccessId || running
      : !personId ||
        createMutation.isPending ||
        running ||
        (accessMethod === 'password'
          ? !password.trim()
          : keyMode === 'existing'
            ? !keyId
            : !newKeyValue.trim())

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="z-[60] bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px]"
        className="z-[61] gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.25)] sm:max-w-lg dark:border-white/[0.08]"
        showCloseButton
      >
        <div className="border-b border-border/60 px-5 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
            {title}
          </DialogTitle>
          <DialogDescription className="mt-1 space-y-1 text-xs text-muted-foreground">
            <span className="block font-medium text-foreground">{serverLabel}</span>
            <span className="block font-mono">{sshCommand}</span>
            <span className="block">
              {view === 'pick'
                ? 'Choose stored server access credentials.'
                : 'Create server access with a password or managed SSH key.'}
            </span>
          </DialogDescription>
        </div>

        <div className="space-y-4 px-5 py-5">
          {view === 'pick' ? (
            <>
              {accessLoading ? (
                <p className="text-sm text-muted-foreground">Loading access…</p>
              ) : resolvedAccesses.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No usable server access found. Add credentials below.
                </p>
              ) : (
                <div className="grid gap-1.5">
                  <Label>Server access</Label>
                  <div className="grid gap-2">
                    {resolvedAccesses.map((entry) => (
                      <button
                        key={entry.accessId}
                        type="button"
                        onClick={() => setSelectedAccessId(entry.accessId)}
                        className={cn(
                          'rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                          selectedAccessId === entry.accessId
                            ? 'border-primary/55 bg-muted/40'
                            : 'border-border/60 hover:bg-muted/30',
                        )}
                      >
                        <span className="block font-medium">{entry.label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {entry.username} · {formatAccessMethod(entry.accessMethod)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => {
                  setView('create')
                  setErrorMessage(null)
                }}
              >
                <IconUserPlus className="size-3.5" />
                Add server access
              </Button>
            </>
          ) : (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="access-person">Person</Label>
                <Select
                  value={personId || undefined}
                  onValueChange={setPersonId}
                  disabled={peopleLoading}
                >
                  <SelectTrigger id="access-person" className="w-full">
                    <SelectValue
                      placeholder={
                        peopleLoading ? 'Loading people…' : 'Select a person'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent position="popper" className="z-[100]">
                    {people.map((person) => {
                      const id = String(person.id ?? '')
                      return (
                        <SelectItem key={id} value={id}>
                          {relationLabel(person, ['full_name', 'email'])}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="access-method">Access method</Label>
                <Select
                  value={accessMethod}
                  onValueChange={(value) =>
                    setAccessMethod(value as AccessMethod)
                  }
                >
                  <SelectTrigger id="access-method" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" className="z-[100]">
                    <SelectItem value="ssh_key">SSH key</SelectItem>
                    <SelectItem value="password">Password</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="access-username">SSH username</Label>
                <Input
                  id="access-username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder={defaultUsername}
                />
              </div>

              {accessMethod === 'password' ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="access-password">Password</Label>
                  <Input
                    id="access-password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </div>
              ) : (
                <div className="space-y-3 rounded-lg border border-border/60 p-3">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <IconKey className="size-4" />
                    Managed key
                  </div>

                  {availableKeys.length > 0 ? (
                    <div className="grid gap-1.5">
                      <Label htmlFor="access-key">Existing key</Label>
                      <Select
                        value={keyMode === 'existing' ? keyId || undefined : undefined}
                        onValueChange={(value) => {
                          setKeyMode('existing')
                          setKeyId(value)
                        }}
                      >
                        <SelectTrigger id="access-key" className="w-full">
                          <SelectValue placeholder="Select a key" />
                        </SelectTrigger>
                        <SelectContent position="popper" className="z-[100]">
                          {availableKeys.map((key) => {
                            const id = String(key.id ?? '')
                            return (
                              <SelectItem key={id} value={id}>
                                {relationLabel(key, ['key_name', 'key_type'])}
                              </SelectItem>
                            )
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      setKeyMode('new')
                      setKeyId('')
                    }}
                  >
                    {availableKeys.length > 0
                      ? 'Or create a new key'
                      : 'Create a new key'}
                  </Button>

                  {keyMode === 'new' || availableKeys.length === 0 ? (
                    <div className="space-y-3">
                      <div className="grid gap-1.5">
                        <Label htmlFor="new-key-name">Key name</Label>
                        <Input
                          id="new-key-name"
                          value={newKeyName}
                          onChange={(event) => setNewKeyName(event.target.value)}
                          placeholder="Laptop SSH key"
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor="new-key-value">Private key</Label>
                        <Textarea
                          id="new-key-value"
                          value={newKeyValue}
                          onChange={(event) => setNewKeyValue(event.target.value)}
                          placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                          className="min-h-28 font-mono text-xs"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </>
          )}

          {errorMessage || externalError ? (
            <p className="text-sm text-destructive">
              {errorMessage ?? externalError}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-muted/20 px-5 py-3">
          {view === 'create' && resolvedAccesses.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              className="h-8 px-3 text-[13px]"
              onClick={() => {
                setView('pick')
                setErrorMessage(null)
              }}
              disabled={createMutation.isPending || running}
            >
              Back
            </Button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-8 px-3 text-[13px]"
              onClick={() => onOpenChange(false)}
              disabled={createMutation.isPending || running}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="h-8 px-4 text-[13px]"
              disabled={primaryDisabled}
              onClick={handlePrimary}
            >
              {primaryLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}