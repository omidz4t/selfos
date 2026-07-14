import * as React from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { IconCheck, IconCopy, IconEye, IconKey } from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import { recordTitle } from '@/form-builder/values'
import { RecordTagsMenu } from '@/components/record-tags-menu'
import { copyText } from '@/lib/clipboard'
import { entityIdFrom } from '@/lib/entity-id'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { setPersonDefaultKey } from '@/lib/person-default-key-api'
import { notify } from '@/lib/notifications'
import { redactSensitiveRecord } from '@/lib/sensitive-fields'
import { findSection } from '@/sections'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'

type PersonKeyContextMenuProps = {
  personId: string
  defaultKeyId?: string | null
  keyRecord: Record<string, unknown>
  keyRecordId: string
  assignments?: TagAssignment[]
  assignmentsLoading?: boolean
  onDefaultKeyChanged?: () => void
  children: React.ReactNode
}

function isActiveKey(record: Record<string, unknown>): boolean {
  const active = record.is_active
  return active === true || active === 1 || active === '1'
}

export function PersonKeyContextMenu({
  personId,
  defaultKeyId,
  keyRecord,
  keyRecordId,
  assignments,
  assignmentsLoading,
  onDefaultKeyChanged,
  children,
}: PersonKeyContextMenuProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const section = findSection('person-keys')
  const taggableId = entityIdFrom(keyRecord.id) ?? undefined
  const isDefault = defaultKeyId === keyRecordId
  const keyActive = isActiveKey(keyRecord)

  const setDefaultMutation = useMutation({
    mutationFn: () => setPersonDefaultKey(personId, keyRecordId),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        ['entity-detail', 'people', personId],
        (current: { record?: Record<string, unknown> } | undefined) =>
          current?.record
            ? { ...current, record: { ...current.record, ...updated } }
            : current,
      )
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'people'] })
      void queryClient.invalidateQueries({
        queryKey: ['person-keys', 'person', personId],
      })
      onDefaultKeyChanged?.()
      notify.success('Default key updated')
    },
    onError: (error) => {
      notify.error(
        error instanceof Error ? error.message : 'Failed to set default key',
      )
    },
  })

  const openKeyPage = React.useCallback(() => {
    navigate(entityRecordRoute('person-keys', keyRecordId))
  }, [keyRecordId, navigate])

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="min-w-0">{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <ContextMenuLabel className="max-w-48 truncate">
          {recordTitle(keyRecord)}
        </ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={openKeyPage}>
          <IconEye className="size-4" />
          Open page
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => copyText('Record ID', keyRecordId)}>
          <IconCopy className="size-4" />
          Copy ID
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() =>
            copyText(
              'Record JSON',
              JSON.stringify(redactSensitiveRecord(keyRecord), null, 2),
            )
          }
        >
          <IconCopy className="size-4" />
          Copy JSON
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={() => copyText('Record path', `/person-keys/${keyRecordId}`)}
        >
          <IconCopy className="size-4" />
          Copy record path
        </ContextMenuItem>
        {section?.taggableType ? (
          <RecordTagsMenu
            taggableType={section.taggableType}
            taggableId={taggableId}
            assignments={assignments}
            assignmentsLoading={assignmentsLoading}
          />
        ) : null}
        <ContextMenuSeparator />
        <ContextMenuItem
          disabled={!keyActive || setDefaultMutation.isPending}
          onSelect={() => {
            if (isDefault) {
              return
            }
            setDefaultMutation.mutate()
          }}
        >
          {isDefault ? (
            <IconCheck className="size-4 text-primary" />
          ) : (
            <IconKey className="size-4" />
          )}
          {isDefault ? 'Default key' : 'Set as default'}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}