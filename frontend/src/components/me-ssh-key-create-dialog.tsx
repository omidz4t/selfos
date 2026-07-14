import * as React from 'react'
import { useMutation } from '@tanstack/react-query'
import { IconKey, IconLoader2, IconUpload } from '@tabler/icons-react'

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
import { notifyImportMeLocalKeysResult } from '@/components/import-me-ssh-keys-button'
import { generateMeSshKey, syncMeLocalKeys } from '@/lib/me-api'
import { notify } from '@/lib/notifications'

type MeSshKeyCreateDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  personName?: string
  onCreated?: () => void
}

export function MeSshKeyCreateDialog({
  open,
  onOpenChange,
  personName = 'Me',
  onCreated,
}: MeSshKeyCreateDialogProps) {
  const [keyName, setKeyName] = React.useState('main-me')

  React.useEffect(() => {
    if (open) {
      setKeyName('main-me')
    }
  }, [open])

  const generateMutation = useMutation({
    mutationFn: () => generateMeSshKey(keyName),
    onSuccess: (data) => {
      notify.success(
        data.created
          ? `Generated SSH key "${data.key_name}" for ${personName}`
          : `Updated SSH key "${data.key_name}" for ${personName}`,
      )
      onCreated?.()
      onOpenChange(false)
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to generate SSH key',
      )
    },
  })

  const importMutation = useMutation({
    mutationFn: () => syncMeLocalKeys(),
    onSuccess: (data) => {
      notifyImportMeLocalKeysResult(data)
      if (data.keys.length > 0) {
        onCreated?.()
        onOpenChange(false)
      }
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to import local keys',
      )
    },
  })

  const busy = generateMutation.isPending || importMutation.isPending

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>Create SSH key for {personName}</DialogTitle>
        <DialogDescription>
          SelfOS needs a managed key owned by {personName} before provisioning
          Linode servers. Generate a new key or import from your local{' '}
          <code className="text-xs">~/.ssh</code> directory.
        </DialogDescription>

        <div className="grid gap-1.5">
          <Label htmlFor="me-key-name">Key name</Label>
          <Input
            id="me-key-name"
            value={keyName}
            onChange={(event) => setKeyName(event.target.value)}
            placeholder="main-me"
            disabled={busy}
          />
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-stretch">
          <Button
            type="button"
            className="gap-1.5"
            disabled={busy || !keyName.trim()}
            onClick={() => generateMutation.mutate()}
          >
            {generateMutation.isPending ? (
              <IconLoader2 className="size-4 animate-spin" />
            ) : (
              <IconKey className="size-4" />
            )}
            Generate key
          </Button>
          <Button
            type="button"
            variant="outline"
            className="gap-1.5"
            disabled={busy}
            onClick={() => importMutation.mutate()}
          >
            {importMutation.isPending ? (
              <IconLoader2 className="size-4 animate-spin" />
            ) : (
              <IconUpload className="size-4" />
            )}
            Import from ~/.ssh
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}