import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { IconDatabaseImport } from '@tabler/icons-react'

import { recordTitle } from '@/form-builder/values'
import { useEntityDetail } from '@/hooks/use-entity-detail'
import { useHetznerAccountStats } from '@/hooks/use-hetzner-account-stats'
import { useHetznerAccountSync } from '@/hooks/use-hetzner-account-sync'
import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { EntityRelationLink } from '@/components/entity-relation-link'
import { EntityPageShell } from '@/components/entity-page-shell'
import { EntityPropertiesList } from '@/components/entity-properties-list'
import { EntityPropertyValue } from '@/components/entity-property-value'
import { HetznerAccountStatusCard } from '@/components/hetzner-account-status-card'
import { HetznerInvoiceAddButton } from '@/components/hetzner-invoice-add-button'
import { HetznerServerAddButton } from '@/components/hetzner-server-add-button'
import { SecretValue } from '@/components/secret-value'
import { TagCell } from '@/components/tag-cell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import { isSensitiveField } from '@/lib/sensitive-fields'
import { iconForSectionId } from '@/lib/section-icons'
import type { Section } from '@/sections'

type HetznerAccountDetailPageProps = {
  section: Section
  recordId: string
}

const SERVERS_GROUP_KEY = 'servers:hetzner_account_id'
const IMPORTED_INVOICES_GROUP_KEY = 'hetzner-invoices:hetzner_account_id'
const SYNCED_INVOICES_GROUP_KEY = 'server-invoices:hetzner_account_id:through'

type AccountInvoiceItem = {
  sectionId: string
  recordId: string
  record: Record<string, unknown>
  badge?: string
  source: 'imported' | 'synced'
}

export function HetznerAccountDetailPage({
  section,
  recordId,
}: HetznerAccountDetailPageProps) {
  const queryClient = useQueryClient()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)
  const { sync, isSyncing, syncingAccountId } = useHetznerAccountSync()
  const { stats: accountStats, isLoading: accountStatsLoading } =
    useHetznerAccountStats(recordId, Boolean(recordId))

  const refreshRelations = React.useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ['entity-detail', section.id, recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['hetzner-account-stats-servers', recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['hetzner-account-stats-invoices', recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['hetzner-account-stats-plans', recordId],
    })
  }, [queryClient, recordId, section.id])

  const {
    data: tagAssignments = [],
    isLoading: assignmentsLoading,
  } = useSectionTagAssignments(section.taggableType)

  const recordAssignments = React.useMemo(
    () => tagAssignments.filter((assignment) => assignment.taggable_id === recordId),
    [recordId, tagAssignments],
  )

  const record = data?.record
  const title = record ? recordTitle(record) : section.title
  const accountLabel = record
    ? String(record.account_email ?? title)
    : title

  const accountName = record
    ? String(record.account_name ?? '').trim() || undefined
    : undefined

  const serversGroup = React.useMemo(
    () => data?.relationGroups.find((group) => group.key === SERVERS_GROUP_KEY),
    [data?.relationGroups],
  )

  const importedInvoicesGroup = React.useMemo(
    () =>
      data?.relationGroups.find((group) => group.key === IMPORTED_INVOICES_GROUP_KEY),
    [data?.relationGroups],
  )

  const syncedInvoicesGroup = React.useMemo(
    () => data?.relationGroups.find((group) => group.key === SYNCED_INVOICES_GROUP_KEY),
    [data?.relationGroups],
  )

  const ServersIcon = iconForSectionId('servers')
  const InvoicesIcon = iconForSectionId('hetzner-invoices')
  const syncingThisAccount = syncingAccountId === recordId

  const forwardByField = React.useMemo(
    () =>
      new Map(
        (data?.forwardRelations ?? []).map((relation) => [
          relation.field,
          relation,
        ]),
      ),
    [data?.forwardRelations],
  )

  const invoiceItems = React.useMemo<AccountInvoiceItem[]>(() => {
    const imported = (importedInvoicesGroup?.items ?? []).map((item) => ({
      ...item,
      source: 'imported' as const,
    }))
    const synced = (syncedInvoicesGroup?.items ?? []).map((item) => ({
      ...item,
      source: 'synced' as const,
    }))
    return [...imported, ...synced]
  }, [importedInvoicesGroup?.items, syncedInvoicesGroup?.items])

  const invoiceCount = invoiceItems.length
  const importedInvoiceCount = importedInvoicesGroup?.items.length ?? 0
  const syncedInvoiceCount = syncedInvoicesGroup?.items.length ?? 0

  return (
    <EntityPageShell
      section={section}
      recordId={recordId}
      title={title}
      subtitle={accountName}
      icon={ServersIcon}
      headerIcon={<HetznerBrandIcon size="lg" />}
      iconClassName="border border-[#d50c2d]/25 bg-[#d50c2d]/10"
      headerClassName="bg-gradient-to-br from-[#d50c2d]/14 via-muted/50 to-background"
      isLoading={isLoading}
      error={error}
      headerExtra={
        record ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={Boolean(record.is_active) ? 'default' : 'secondary'}
              style={
                Boolean(record.is_active)
                  ? { backgroundColor: `${hetznerBrandColor}e6` }
                  : undefined
              }
            >
              {Boolean(record.is_active) ? 'Active' : 'Inactive'}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSyncing}
              onClick={() => sync(recordId)}
            >
              <IconDatabaseImport className="size-4" />
              {syncingThisAccount ? 'Syncing…' : 'Sync from Hetzner'}
            </Button>
            <HetznerServerAddButton
              accountId={recordId}
              initialAccountLabel={accountLabel}
              onCompleted={refreshRelations}
              variant="outline"
            />
          </div>
        ) : null
      }
    >
      {!isLoading && !error ? (
        <>
          <HetznerAccountStatusCard
            stats={accountStats}
            isLoading={accountStatsLoading}
          />

          {record && data ? (
            <>
              <EntityPropertiesList
                fields={data.properties}
                record={record}
                forwardByField={forwardByField}
                renderValue={({
                  field,
                  value,
                  forwardSectionId,
                  forwardRecordId,
                  forwardRecord,
                }) =>
                  isSensitiveField(field) ? (
                    <SecretValue value={value} />
                  ) : field === 'is_active' ? (
                    <Badge variant={value ? 'default' : 'secondary'}>
                      {value ? 'Yes' : 'No'}
                    </Badge>
                  ) : (
                    <EntityPropertyValue
                      field={field}
                      value={value}
                      forwardSectionId={forwardSectionId}
                      forwardRecordId={forwardRecordId}
                      forwardRecord={forwardRecord}
                    />
                  )
                }
              />

              <section className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <ServersIcon className="size-4 shrink-0" stroke={1.75} />
                  <h2 className="font-medium text-foreground">Servers</h2>
                  <span className="text-xs tabular-nums">
                    {serversGroup?.items.length ?? 0}
                  </span>
                  <div className="ml-auto">
                    <HetznerServerAddButton
                      accountId={recordId}
                      initialAccountLabel={accountLabel}
                      onCompleted={refreshRelations}
                    />
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {(serversGroup?.items.length ?? 0) === 0 ? (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      No servers linked yet. Use + to deploy automatically or import
                      existing instances.
                    </p>
                  ) : null}
                  {serversGroup?.items.map((item) => (
                    <EntityRelationLink
                      key={`${item.sectionId}:${item.recordId}`}
                      sectionId={item.sectionId}
                      recordId={item.recordId}
                      record={item.record}
                      badge={item.badge}
                    />
                  ))}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <InvoicesIcon className="size-4 shrink-0" stroke={1.75} />
                  <h2 className="font-medium text-foreground">Invoices</h2>
                  <span className="text-xs tabular-nums">{invoiceCount}</span>
                  <div className="ml-auto">
                    <HetznerInvoiceAddButton
                      accountId={recordId}
                      initialAccountLabel={accountLabel}
                      onCompleted={refreshRelations}
                    />
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {invoiceCount === 0 ? (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      No invoices yet. Use + to import a PDF or enter details
                      manually. Sync from Hetzner adds monthly estimates when
                      servers are linked.
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      {importedInvoiceCount > 0 && syncedInvoiceCount > 0
                        ? `${importedInvoiceCount} imported · ${syncedInvoiceCount} synced from servers.`
                        : importedInvoiceCount > 0
                          ? 'Use + to import another PDF or enter details manually.'
                          : 'Monthly estimates from linked servers. Use + to import an official PDF invoice.'}
                    </p>
                  )}
                  {invoiceItems.map((item) => (
                    <EntityRelationLink
                      key={`${item.sectionId}:${item.recordId}`}
                      sectionId={item.sectionId}
                      recordId={item.recordId}
                      record={item.record}
                      badge={
                        item.source === 'imported'
                          ? 'Imported'
                          : item.badge ?? 'Synced'
                      }
                    />
                  ))}
                </div>
              </section>

              {section.taggableType ? (
                <section className="space-y-2">
                  <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Tags
                  </h2>
                  <TagCell
                    taggableType={section.taggableType}
                    taggableId={recordId}
                    assignments={recordAssignments}
                    assignmentsLoading={assignmentsLoading}
                  />
                </section>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </EntityPageShell>
  )
}