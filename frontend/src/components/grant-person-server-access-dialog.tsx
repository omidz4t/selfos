import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconKey, IconServer } from '@tabler/icons-react'

import { apiGet, apiPost } from '@/lib/api'
import { relationLabel } from '@/form-builder/values'
import { entityIdFrom, isEntityId } from '@/lib/entity-id'
import { keysForPerson } from '@/lib/server-access-credentials'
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

type GrantPersonServerAccessDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  personId: string
  personLabel: string
  onGranted?: () => void
}

type AccessMethod = 'password' | 'ssh_key'
type KeyMode = 'existing' | 'new'

export function GrantPersonServerAccessDialog({
  open,
  onOpenChange,
  personId,
  personLabel,
  onGranted,
}: GrantPersonServerAccessDialogProps) {
  const queryClient = useQueryClient()
  const [serverId, setServerId] = React.useState('')
  const [accessMethod, setAccessMethod] = React.useState<AccessMethod>('ssh_key')
  const [username, setUsername] = React.useState('root')
  const [password, setPassword] = React.useState('')
  const [keyMode, setKeyMode] = React.useState<KeyMode>('existing')
  const [keyId, setKeyId] = React.useState('')
  const [newKeyName, setNewKeyName] = React.useState('')
  const [newKeyValue, setNewKeyValue] = React.useState('')

  const { data: servers = [], isLoading } = useQuery({
    queryKey: ['relation-options', '/api/v1/servers'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/servers'),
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

  const selectedServer = React.useMemo(
    () => servers.find((server) => String(server.id ?? '') === serverId),
    [serverId, servers],
  )

  const defaultUsername = React.useMemo(() => {
    const sshUser = String(selectedServer?.ssh_user ?? 'root').trim()
    return sshUser || 'root'
  }, [selectedServer])

  const availableServers = React.useMemo(
    () => servers.filter((server) => entityIdFrom(server.id) !== null),
    [servers],
  )

  const availableKeys = React.useMemo(
    () => keysForPerson(personId, personKeys, keyAccessRows),
    [keyAccessRows, personId, personKeys],
  )

  const resetForm = React.useCallback(() => {
    setServerId('')
    setAccessMethod('ssh_key')
    setUsername('root')
    setPassword('')
    setKeyMode('existing')
    setKeyId('')
    setNewKeyName('')
    setNewKeyValue('')
  }, [])

  React.useEffect(() => {
    if (!open) {
      resetForm()
    }
  }, [open, resetForm])

  React.useEffect(() => {
    setUsername(defaultUsername)
  }, [defaultUsername])

  React.useEffect(() => {
    if (availableKeys.length === 0) {
      setKeyMode('new')
      setKeyId('')
      return
    }
    setKeyMode('existing')
    setKeyId(String(availableKeys[0]?.id ?? ''))
  }, [availableKeys])

  const grantMutation = useMutation({
    mutationFn: async () => {
      const selectedServerId = serverId.trim()
      if (!isEntityId(selectedServerId)) {
        throw new Error('Select a server')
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
              person_id: personId,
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
        server_id: selectedServerId,
        person_id: personId,
        access_method: accessMethod,
        username: trimmedUsername,
        ...(accessMethod === 'password'
          ? { password_hash: password.trim() }
          : { key_id: resolvedKeyId }),
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'people', personId],
      })
      queryClient.invalidateQueries({ queryKey: ['server-access'] })
      queryClient.invalidateQueries({ queryKey: ['relation-options'] })
      onGranted?.()
      onOpenChange(false)
      resetForm()
    },
  })

  const errorMessage =
    grantMutation.error instanceof Error
      ? grantMutation.error.message
      : grantMutation.isError
        ? 'Failed to grant access'
        : null

  const canSubmit =
    serverId &&
    !grantMutation.isPending &&
    availableServers.length > 0 &&
    (accessMethod === 'password'
      ? password.trim().length > 0
      : keyMode === 'existing'
        ? Boolean(keyId)
        : newKeyValue.trim().length > 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="z-[60] bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px]"
        className="z-[61] gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.25)] sm:max-w-lg dark:border-white/[0.08]"
        showCloseButton
      >
        <div className="border-b border-border/60 px-5 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
            <IconServer className="size-4" />
            Grant server access
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs text-muted-foreground">
            Store credentials for{' '}
            <span className="font-medium text-foreground">{personLabel}</span>{' '}
            on a server using a password or a SelfOS managed key.
          </DialogDescription>
        </div>

        <div className="space-y-4 px-5 py-5">
          <div className="grid gap-1.5">
            <Label htmlFor="grant-person-access-server">Server</Label>
            <Select
              value={serverId || undefined}
              onValueChange={setServerId}
              disabled={isLoading || availableServers.length === 0}
            >
              <SelectTrigger id="grant-person-access-server" className="w-full">
                <SelectValue
                  placeholder={
                    isLoading ? 'Loading servers…' : 'Select a server'
                  }
                />
              </SelectTrigger>
              <SelectContent position="popper" className="z-[100]">
                {availableServers.map((server) => {
                  const id = String(server.id ?? '')
                  return (
                    <SelectItem key={id} value={id}>
                      {relationLabel(server, ['name', 'hostname'])}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="grant-person-access-method">Access method</Label>
            <Select
              value={accessMethod}
              onValueChange={(value) => setAccessMethod(value as AccessMethod)}
            >
              <SelectTrigger id="grant-person-access-method" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" className="z-[100]">
                <SelectItem value="ssh_key">SSH key</SelectItem>
                <SelectItem value="password">Password</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="grant-person-access-username">SSH username</Label>
            <Input
              id="grant-person-access-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder={defaultUsername}
            />
          </div>

          {accessMethod === 'password' ? (
            <div className="grid gap-1.5">
              <Label htmlFor="grant-person-access-password">Password</Label>
              <Input
                id="grant-person-access-password"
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
                  <Label htmlFor="grant-person-access-key">Existing key</Label>
                  <Select
                    value={keyMode === 'existing' ? keyId || undefined : undefined}
                    onValueChange={(value) => {
                      setKeyMode('existing')
                      setKeyId(value)
                    }}
                  >
                    <SelectTrigger id="grant-person-access-key" className="w-full">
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
                    <Label htmlFor="grant-person-new-key-name">Key name</Label>
                    <Input
                      id="grant-person-new-key-name"
                      value={newKeyName}
                      onChange={(event) => setNewKeyName(event.target.value)}
                      placeholder="Laptop SSH key"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="grant-person-new-key-value">Private key</Label>
                    <Textarea
                      id="grant-person-new-key-value"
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

          {errorMessage ? (
            <p className="text-sm text-destructive">{errorMessage}</p>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border/60 bg-muted/20 px-5 py-3">
          <Button
            type="button"
            variant="ghost"
            className="h-8 px-3 text-[13px]"
            onClick={() => onOpenChange(false)}
            disabled={grantMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="h-8 px-4 text-[13px]"
            disabled={!canSubmit}
            onClick={() => grantMutation.mutate()}
          >
            {grantMutation.isPending ? 'Granting…' : 'Grant access'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}