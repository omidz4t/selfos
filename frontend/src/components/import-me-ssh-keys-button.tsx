import { useMutation, useQueryClient } from '@tanstack/react-query'
import { IconKey, IconLoader2, IconUpload } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { syncMeLocalKeys, type SyncMeLocalKeysResponse } from '@/lib/me-api'
import { notify } from '@/lib/notifications'
import { cn } from '@/lib/utils'

export function isMePersonRecord(record: Record<string, unknown> | null | undefined): boolean {
  if (!record) {
    return false
  }
  const notes = String(record.notes ?? '').trim()
  if (notes === 'selfos:me') {
    return true
  }
  return String(record.full_name ?? '').trim().toLowerCase() === 'me'
}

export function notifyImportMeLocalKeysResult(data: SyncMeLocalKeysResponse) {
  if (data.keys.length === 0) {
    notify.error(
      'No local ~/.ssh keys found (looked for id_ed25519, id_rsa, id_ecdsa)',
    )
    return
  }

  const created = data.keys.filter((key) => key.created).length
  const existing = data.keys.length - created
  const names = data.keys.map((key) => key.key_name).join(', ')

  if (created === 0) {
    notify.success(
      `All ${data.keys.length} local key${data.keys.length === 1 ? '' : 's'} already on ${data.person_name} (${names})`,
    )
    return
  }

  if (existing === 0) {
    notify.success(
      `Imported ${created} key${created === 1 ? '' : 's'} for ${data.person_name}: ${names}`,
    )
    return
  }

  notify.success(
    `Imported ${created} new key${created === 1 ? '' : 's'} for ${data.person_name} (${existing} already present): ${names}`,
  )
}

type ImportMeSshKeysButtonProps = {
  variant?: 'default' | 'outline' | 'secondary' | 'ghost'
  size?: 'default' | 'sm' | 'lg' | 'icon'
  className?: string
  /** Invalidate person-keys / people detail after import. */
  personId?: string | null
  label?: string
  busyLabel?: string
  title?: string
  onImported?: (data: SyncMeLocalKeysResponse) => void
}

export function ImportMeSshKeysButton({
  variant = 'outline',
  size = 'default',
  className,
  personId,
  label = 'Import default keys',
  busyLabel = 'Importing…',
  title = 'Import id_ed25519 / id_rsa / id_ecdsa from ~/.ssh into Me',
  onImported,
}: ImportMeSshKeysButtonProps) {
  const queryClient = useQueryClient()

  const importMutation = useMutation({
    mutationFn: () => syncMeLocalKeys(),
    onSuccess: (data) => {
      notifyImportMeLocalKeysResult(data)
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'person-keys'] })
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'people'] })
      void queryClient.invalidateQueries({ queryKey: ['person-keys'] })
      if (personId || data.person_id) {
        const id = personId ?? data.person_id
        void queryClient.invalidateQueries({
          queryKey: ['entity-detail', 'people', id],
        })
        void queryClient.invalidateQueries({
          queryKey: ['person-keys', 'person', id],
        })
      }
      onImported?.(data)
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to import local SSH keys',
      )
    },
  })

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn('gap-1.5', className)}
      disabled={importMutation.isPending}
      title={title}
      onClick={() => importMutation.mutate()}
    >
      {importMutation.isPending ? (
        <IconLoader2 className="size-4 animate-spin" />
      ) : size === 'sm' ? (
        <IconUpload className="size-4" />
      ) : (
        <IconKey className="size-4" />
      )}
      {importMutation.isPending ? busyLabel : label}
    </Button>
  )
}
