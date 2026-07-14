import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconKey, IconUserPlus } from '@tabler/icons-react'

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

type GrantServerAccessDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  serverId: string
  serverLabel: string
  serverRecord?: Record<string, unknown>
  onGranted?: () => void
}

type AccessMethod = 'password' | 'ssh_key'
type KeyMode = 'existing' | 'new'

export function GrantServerAccessDialog({
  open,
  onOpenChange,
  serverId,
  serverLabel,
  serverRecord,
  onGranted,
}: GrantServerAccessDialogProps) {
  const queryClient = useQueryClient()
  const [personId, setPersonId] = React.useState('')
  const [accessMethod, setAccessMethod] = React.useState<AccessMethod>('ssh_key')
  const [username, setUsername] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [keyMode, setKeyMode] = React.useState<KeyMode>('existing')
  const [keyId, setKeyId] = React.useState('')
  const [newKeyName, setNewKeyName] = React.useState('')
  const [newKeyValue, setNewKeyValue] = React.useState('')

  const defaultUsername =
    String(serverRecord?.ssh_user ?? 'root').trim() || 'root'

  const { data: people = [], isLoading } = useQuery({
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

  const availablePeople = React.useMemo(
    () =>
      people.filter((person) => entityIdFrom(person.id) !== null),
    [people],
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
  }, [defaultUsername])

  React.useEffect(() => {
    if (!open) {
      resetForm()
    }
  }, [open, resetForm])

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

  const grantMutation = useMutation({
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
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'servers', serverId],
      })
      queryClient.invalidateQueries({ queryKey: ['server-access', serverId] })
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
    personId &&
    !grantMutation.isPending &&
    availablePeople.length > 0 &&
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
            <IconUserPlus className="size-4" />
            Grant server access
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs text-muted-foreground">
            Store credentials for{' '}
            <span className="font-medium text-foreground">{serverLabel}</span>{' '}
            using a password or a SelfOS managed key.
          </DialogDescription>
        </div>

        <div className="space-y-4 px-5 py-5">
          <div className="grid gap-1.5">
            <Label htmlFor="grant-access-person">Person</Label>
            <Select
              value={personId || undefined}
              onValueChange={setPersonId}
              disabled={isLoading || availablePeople.length === 0}
            >
              <SelectTrigger id="grant-access-person" className="w-full">
                <SelectValue
                  placeholder={
                    isLoading ? 'Loading people…' : 'Select a person'
                  }
                />
              </SelectTrigger>
              <SelectContent position="popper" className="z-[100]">
                {availablePeople.map((person) => {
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
            <Label htmlFor="grant-access-method">Access method</Label>
            <Select
              value={accessMethod}
              onValueChange={(value) => setAccessMethod(value as AccessMethod)}
            >
              <SelectTrigger id="grant-access-method" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" className="z-[100]">
                <SelectItem value="ssh_key">SSH key</SelectItem>
                <SelectItem value="password">Password</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="grant-access-username">SSH username</Label>
            <Input
              id="grant-access-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder={defaultUsername}
            />
          </div>

          {accessMethod === 'password' ? (
            <div className="grid gap-1.5">
              <Label htmlFor="grant-access-password">Password</Label>
              <Input
                id="grant-access-password"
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
                  <Label htmlFor="grant-access-key">Existing key</Label>
                  <Select
                    value={keyMode === 'existing' ? keyId || undefined : undefined}
                    onValueChange={(value) => {
                      setKeyMode('existing')
                      setKeyId(value)
                    }}
                  >
                    <SelectTrigger id="grant-access-key" className="w-full">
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
                    <Label htmlFor="grant-new-key-name">Key name</Label>
                    <Input
                      id="grant-new-key-name"
                      value={newKeyName}
                      onChange={(event) => setNewKeyName(event.target.value)}
                      placeholder="Laptop SSH key"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="grant-new-key-value">Private key</Label>
                    <Textarea
                      id="grant-new-key-value"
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