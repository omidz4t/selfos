import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { IconDatabaseImport } from '@tabler/icons-react'

import { formatCellValue, recordTitle, relationLabel } from '@/form-builder/values'
import { useEntityDetail } from '@/hooks/use-entity-detail'
import { useLinodeAccountStats } from '@/hooks/use-linode-account-stats'
import { useLinodeAccountSync } from '@/hooks/use-linode-account-sync'
import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { EntityRelationLink } from '@/components/entity-relation-link'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import { EntityPageShell } from '@/components/entity-page-shell'
import { EntityPropertiesList } from '@/components/entity-properties-list'
import { LinodeAccountStatusCard } from '@/components/linode-account-status-card'
import { LinodeServerAddButton } from '@/components/linode-server-add-button'
import { RelationAddButton } from '@/components/relation-add-button'
import { SecretValue } from '@/components/secret-value'
import { TagCell } from '@/components/tag-cell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { LinodeBrandIcon, linodeBrandColor } from '@/lib/linode-brand'
import { isSensitiveField } from '@/lib/sensitive-fields'
import { iconForSectionId } from '@/lib/section-icons'
import { findSection, type Section } from '@/sections'

type LinodeAccountDetailPageProps = {
  section: Section
  recordId: string
}

const SERVERS_GROUP_KEY = 'servers:linode_account_id'
const INVOICES_GROUP_KEY = 'server-invoices:linode_account_id:through'

export function LinodeAccountDetailPage({
  section,
  recordId,
}: LinodeAccountDetailPageProps) {
  const queryClient = useQueryClient()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)
  const { sync, isSyncing, syncingAccountId } = useLinodeAccountSync()
  const { stats: accountStats, isLoading: accountStatsLoading } =
    useLinodeAccountStats(recordId, Boolean(recordId))

  const refreshRelations = React.useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ['entity-detail', section.id, recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['linode-account-stats-servers', recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['linode-account-stats-invoices', recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['linode-account-stats-plans', recordId],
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

  const username = record
    ? String(record.account_username ?? '').trim() || undefined
    : undefined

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
  const projectRelation = data?.forwardRelations.find(
    (relation) => relation.field === 'project_id',
  )

  return (
    <EntityPageShell
      section={section}
      recordId={recordId}
      title={title}
      subtitle={username}
      icon={ServersIcon}
      headerIcon={<LinodeBrandIcon size="lg" />}
      iconClassName="border border-[#00b050]/25 bg-[#00b050]/10"
      headerClassName="bg-gradient-to-br from-[#00b050]/14 via-muted/50 to-background"
      isLoading={isLoading}
      error={error}
      headerExtra={
        record ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={Boolean(record.is_active) ? 'default' : 'secondary'}
              style={
                Boolean(record.is_active)
                  ? { backgroundColor: `${linodeBrandColor}e6` }
                  : undefined
              }
            >
              {Boolean(record.is_active) ? 'Active' : 'Inactive'}
            </Badge>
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
              {syncingThisAccount ? 'Syncing…' : 'Sync from Linode'}
            </Button>
            <LinodeServerAddButton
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
          <LinodeAccountStatusCard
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
                    <LinodeServerAddButton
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
                      No invoices yet. Sync from Linode to import billing history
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