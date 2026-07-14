import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { IconDatabaseImport } from '@tabler/icons-react'

import { formatCellValue, recordTitle, relationLabel } from '@/form-builder/values'
import { useEntityDetail } from '@/hooks/use-entity-detail'
import { useOvhAccountStats } from '@/hooks/use-ovh-account-stats'
import { useOvhAccountSync } from '@/hooks/use-ovh-account-sync'
import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { EntityRelationLink } from '@/components/entity-relation-link'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import { EntityPageShell } from '@/components/entity-page-shell'
import { EntityPropertiesList } from '@/components/entity-properties-list'
import { OvhAccountStatusCard } from '@/components/ovh-account-status-card'
import { OvhServerAddButton } from '@/components/ovh-server-add-button'
import { RelationAddButton } from '@/components/relation-add-button'
import { SecretValue } from '@/components/secret-value'
import { TagCell } from '@/components/tag-cell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { OvhBrandIcon, ovhBrandColor } from '@/lib/ovh-brand'
import { brandForProviderSection } from '@/lib/provider-section-brand'
import {
  formatOvhKeyExpiryLabel,
  ovhKeyExpiryStatus,
} from '@/lib/ovh-key-expiry'
import { isSensitiveField } from '@/lib/sensitive-fields'
import { iconForSectionId } from '@/lib/section-icons'
import { findSection, type Section } from '@/sections'

type OvhAccountDetailPageProps = {
  section: Section
  recordId: string
}

const SERVERS_GROUP_KEY = 'servers:ovh_account_id'
const INVOICES_GROUP_KEY = 'server-invoices:ovh_account_id:through'

export function OvhAccountDetailPage({
  section,
  recordId,
}: OvhAccountDetailPageProps) {
  const queryClient = useQueryClient()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)
  const { sync, isSyncing, syncingAccountId } = useOvhAccountSync()
  const { stats: accountStats, isLoading: accountStatsLoading } =
    useOvhAccountStats(recordId, Boolean(recordId))

  const refreshRelations = React.useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ['entity-detail', section.id, recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['ovh-account-stats-servers', recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['ovh-account-stats-invoices', recordId],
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
  const endpoint = record
    ? String(record.endpoint ?? '').trim() || undefined
    : undefined
  const consumerKeyExpiresAt = record?.consumer_key_expires_at
  const keyExpiryStatus = ovhKeyExpiryStatus(consumerKeyExpiresAt)

  const serversGroup = React.useMemo(
    () => data?.relationGroups.find((group) => group.key === SERVERS_GROUP_KEY),
    [data?.relationGroups],
  )

  const invoicesGroup = React.useMemo(
    () => data?.relationGroups.find((group) => group.key === INVOICES_GROUP_KEY),
    [data?.relationGroups],
  )

  const ServersIcon = iconForSectionId('servers')
  const InvoicesIcon = iconForSectionId('server-invoices')
  const invoicesSection = findSection('server-invoices')
  const syncingThisAccount = syncingAccountId === recordId
  const ovhBrand = brandForProviderSection('ovh-accounts')
  const projectRelation = data?.forwardRelations.find(
    (relation) => relation.field === 'project_id',
  )

  return (
    <EntityPageShell
      section={section}
      recordId={recordId}
      title={title}
      subtitle={accountName ?? endpoint}
      icon={ServersIcon}
      headerIcon={<OvhBrandIcon size="lg" />}
      iconClassName={ovhBrand?.iconShellClass}
      headerClassName={ovhBrand?.headerGradientClass}
      isLoading={isLoading}
      error={error}
      headerExtra={
        record ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={Boolean(record.is_active) ? 'default' : 'secondary'}
              style={
                Boolean(record.is_active)
                  ? { backgroundColor: `${ovhBrandColor}e6` }
                  : undefined
              }
            >
              {Boolean(record.is_active) ? 'Active' : 'Inactive'}
            </Badge>
            {consumerKeyExpiresAt ? (
              <Badge
                variant={
                  keyExpiryStatus === 'expired'
                    ? 'destructive'
                    : keyExpiryStatus === 'soon'
                      ? 'secondary'
                      : 'outline'
                }
              >
                {keyExpiryStatus === 'expired'
                  ? `Key expired ${formatOvhKeyExpiryLabel(consumerKeyExpiresAt)}`
                  : `Key expires ${formatOvhKeyExpiryLabel(consumerKeyExpiresAt)}`}
              </Badge>
            ) : null}
            {projectRelation?.record ? (
              <EntityRelationPropertyLink
                sectionId="projects"
                recordId={projectRelation.recordId}
              >
                {relationLabel(projectRelation.record, ['name'])}
              </EntityRelationPropertyLink>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSyncing}
              onClick={() => sync(recordId)}
            >
              <IconDatabaseImport className="size-4" />
              {syncingThisAccount ? 'Syncing…' : 'Sync from OVH'}
            </Button>
            <OvhServerAddButton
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
          <OvhAccountStatusCard
            stats={accountStats}
            isLoading={accountStatsLoading}
          />

          {record && data ? (
            <>
              <EntityPropertiesList
                fields={data.properties}
                record={record}
                renderValue={({ field, value }) =>
                  isSensitiveField(field) ? (
                    <SecretValue value={value} />
                  ) : field === 'is_active' ? (
                    <Badge variant={value ? 'default' : 'secondary'}>
                      {value ? 'Yes' : 'No'}
                    </Badge>
                  ) : field === 'consumer_key_expires_at' ? (
                    <span
                      className={
                        ovhKeyExpiryStatus(value) === 'expired'
                          ? 'font-medium text-destructive'
                          : ovhKeyExpiryStatus(value) === 'soon'
                            ? 'font-medium text-amber-600 dark:text-amber-400'
                            : 'font-medium'
                      }
                    >
                      {formatCellValue(field, value)}
                    </span>
                  ) : (
                    <span className="font-medium">
                      {formatCellValue(field, value)}
                    </span>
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
                    <OvhServerAddButton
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
                  <span className="text-xs tabular-nums">
                    {invoicesGroup?.items.length ?? 0}
                  </span>
                  {invoicesSection && invoicesGroup?.create ? (
                    <div className="ml-auto">
                      <RelationAddButton
                        section={invoicesSection}
                        variant="inline"
                        initialValues={
                          invoicesGroup.create.prefillField &&
                          invoicesGroup.create.prefillValue
                            ? {
                                [invoicesGroup.create.prefillField]:
                                  invoicesGroup.create.prefillValue,
                              }
                            : undefined
                        }
                        onCreated={refreshRelations}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {(invoicesGroup?.items.length ?? 0) === 0 ? (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      No invoices yet. Sync from OVH to import billing history
                      for linked servers.
                    </p>
                  ) : null}
                  {invoicesGroup?.items.map((item) => (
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