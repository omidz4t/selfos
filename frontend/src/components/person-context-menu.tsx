import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconCheck, IconKey } from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'

import { recordTitle } from '@/form-builder/values'
import type { Section } from '@/sections'
import { RecordTagsMenu } from '@/components/record-tags-menu'
import { copyText } from '@/lib/clipboard'
import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import { setPersonDefaultKey } from '@/lib/person-default-key-api'
import { notify } from '@/lib/notifications'
import { redactSensitiveRecord } from '@/lib/sensitive-fields'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'

type PersonContextMenuProps = {
  section: Section
  record: Record<string, unknown>
  onView?: () => void
  onOpenPage?: () => void
  assignments?: TagAssignment[]
  assignmentsLoading?: boolean
  onDefaultKeyChanged?: () => void
  children: React.ReactNode
}

function personKeyLabel(key: Record<string, unknown>): string {
  const name = String(key.key_name ?? '').trim()
  if (name) {
    return name
  }
  const keyType = String(key.key_type ?? '').trim()
  return keyType ? `${keyType} key` : 'Untitled key'
}

function isActiveKey(record: Record<string, unknown>): boolean {
  const active = record.is_active
  return active === true || active === 1 || active === '1'
}

export function PersonContextMenu({
  section,
  record,
  onView,
  onOpenPage,
  assignments,
  assignmentsLoading,
  onDefaultKeyChanged,
  children,
}: PersonContextMenuProps) {
  const queryClient = useQueryClient()
  const openPage = onOpenPage ?? onView
  const recordId =
    record.id !== undefined && record.id !== null ? String(record.id) : null
  const taggableId = entityIdFrom(record.id) ?? undefined
  const defaultKeyId =
    typeof record.default_key_id === 'string' ? record.default_key_id : null

  const keysQuery = useQuery({
    queryKey: ['person-keys', 'person', recordId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/person-keys?person_id=${encodeURIComponent(recordId!)}`,
      ),
    enabled: Boolean(recordId),
    staleTime: 30_000,
  })

  const activeKeys = React.useMemo(
    () => (keysQuery.data ?? []).filter(isActiveKey),
    [keysQuery.data],
  )

  const setDefaultMutation = useMutation({
    mutationFn: (keyId: string) => setPersonDefaultKey(recordId!, keyId),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        ['entity-detail', 'people', recordId],
        (current: { record?: Record<string, unknown> } | undefined) =>
          current?.record
            ? { ...current, record: { ...current.record, ...updated } }
            : current,
      )
      void queryClient.invalidateQueries({ queryKey: ['section-list', 'people'] })
      void queryClient.invalidateQueries({
        queryKey: ['person-keys', 'person', recordId],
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

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuLabel className="max-w-52 truncate">
          {recordTitle(record)}
        </ContextMenuLabel>
        <ContextMenuSeparator />
        {openPage ? (
          <ContextMenuItem onSelect={openPage}>Open page</ContextMenuItem>
        ) : null}
        {recordId ? (
          <ContextMenuItem onSelect={() => copyText('Record ID', recordId)}>
            Copy ID
          </ContextMenuItem>
        ) : null}
        <ContextMenuItem
          onSelect={() =>
            copyText(
              'Record JSON',
              JSON.stringify(redactSensitiveRecord(record), null, 2),
            )
          }
        >
          Copy JSON
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={() =>
            copyText(
              'Record path',
              recordId ? `/${section.id}/${recordId}` : `/${section.id}`,
            )
          }
        >
          Copy record path
        </ContextMenuItem>
        <RecordTagsMenu
          taggableType={section.taggableType}
          taggableId={taggableId}
          assignments={assignments}
          assignmentsLoading={assignmentsLoading}
        />
        {recordId ? (
          <>
            <ContextMenuSeparator />
            <ContextMenuSub>
              <ContextMenuSubTrigger>
                <IconKey className="size-4" />
                Default key
              </ContextMenuSubTrigger>
              <ContextMenuSubContent className="w-52">
                {keysQuery.isLoading ? (
                  <ContextMenuItem disabled>Loading keys…</ContextMenuItem>
                ) : activeKeys.length === 0 ? (
                  <ContextMenuItem disabled>No managed keys yet</ContextMenuItem>
                ) : (
                  activeKeys.map((key) => {
                    const keyId = String(key.id ?? '')
                    if (!keyId) {
                      return null
                    }
                    const isDefault = defaultKeyId === keyId
                    return (
                      <ContextMenuItem
                        key={keyId}
                        disabled={setDefaultMutation.isPending}
                        onSelect={() => {
                          if (isDefault) {
                            return
                          }
                          setDefaultMutation.mutate(keyId)
                        }}
                      >
                        {isDefault ? (
                          <IconCheck className="size-4 text-primary" />
                        ) : (
                          <IconKey className="size-4" />
                        )}
                        {personKeyLabel(key)}
                      </ContextMenuItem>
                    )
                  })
                )}
              </ContextMenuSubContent>
            </ContextMenuSub>
          </>
        ) : null}
      </ContextMenuContent>
    </ContextMenu>
  )
}