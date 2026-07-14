import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  IconDatabaseImport,
  IconListDetails,
  IconServer,
} from '@tabler/icons-react'

import { formatCellValue, recordTitle, relationLabel } from '@/form-builder/values'
import { useEntityDetail } from '@/hooks/use-entity-detail'
import { useArvanAccountStats } from '@/hooks/use-arvan-account-stats'
import { useArvanAccountSync } from '@/hooks/use-arvan-account-sync'
import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { EntityRelationLink } from '@/components/entity-relation-link'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import { EntityPageShell } from '@/components/entity-page-shell'
import { EntityPropertiesList } from '@/components/entity-properties-list'
import {
  ArvanAccountStatusCard,
  emptyArvanAccountStats,
} from '@/components/arvan-account-status-card'
import { ArvanServerImportButton } from '@/components/arvan-server-import-button'
import { RelationAddButton } from '@/components/relation-add-button'
import { SecretValue } from '@/components/secret-value'
import { TagCell } from '@/components/tag-cell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArvanBrandIcon, arvanBrandColor } from '@/lib/arvan-brand'
import { isDnsManagerEligibleDomain } from '@/lib/dns-manager-path'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { brandForProviderSection } from '@/lib/provider-section-brand'
import { isSensitiveField } from '@/lib/sensitive-fields'
import { iconForSectionId } from '@/lib/section-icons'
import { findSection, type Section } from '@/sections'

type ArvanAccountDetailPageProps = {
  section: Section
  recordId: string
}

const SERVERS_GROUP_KEY = 'servers:arvan_account_id'
const DOMAINS_GROUP_KEY = 'domains:arvan_account_id'
const DNS_GROUP_KEY = 'dns-records:arvan_account_id:through'
const INVOICES_GROUP_KEY = 'server-invoices:arvan_account_id:through'

export function ArvanAccountDetailPage({
  section,
  recordId,
}: ArvanAccountDetailPageProps) {
  const queryClient = useQueryClient()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)
  const { sync, isSyncing, syncingAccountId } = useArvanAccountSync()
  const { stats, isLoading: accountStatsLoading } = useArvanAccountStats(
    recordId,
    Boolean(recordId),
  )

  const refreshRelations = React.useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ['entity-detail', section.id, recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['arvan-account-stats', recordId],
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
  const accountName = record
    ? String(record.account_name ?? '').trim() || undefined
    : undefined

  const serversGroup = React.useMemo(
    () => data?.relationGroups.find((group) => group.key === SERVERS_GROUP_KEY),
    [data?.relationGroups],
  )

  const domainsGroup = React.useMemo(
    () => data?.relationGroups.find((group) => group.key === DOMAINS_GROUP_KEY),
    [data?.relationGroups],
  )

  const dnsGroup = React.useMemo(
    () => data?.relationGroups.find((group) => group.key === DNS_GROUP_KEY),
    [data?.relationGroups],
  )

  const invoicesGroup = React.useMemo(
    () => data?.relationGroups.find((group) => group.key === INVOICES_GROUP_KEY),
    [data?.relationGroups],
  )

  const ServersIcon = iconForSectionId('servers')
  const DomainsIcon = iconForSectionId('domains')
  const InvoicesIcon = iconForSectionId('server-invoices')
  const domainsSection = findSection('domains')
  const invoicesSection = findSection('server-invoices')
  const syncingThisAccount = syncingAccountId === recordId
  const arvanBrand = brandForProviderSection('arvan-accounts')
  const projectRelation = data?.forwardRelations.find(
    (relation) => relation.field === 'project_id',
  )

  const accountStats =
    stats ??
    emptyArvanAccountStats(
      recordId,
      record ? String(record.account_email ?? '') : '',
    )

  return (
    <EntityPageShell
      section={section}
      recordId={recordId}
      title={title}
      subtitle={accountName}
      icon={ServersIcon}
      headerIcon={<ArvanBrandIcon size="lg" />}
      iconClassName={arvanBrand?.iconShellClass}
      headerClassName={arvanBrand?.headerGradientClass}
      isLoading={isLoading}
      error={error}
      headerExtra={
        record ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={Boolean(record.is_active) ? 'default' : 'secondary'}
              style={
                Boolean(record.is_active)
                  ? { backgroundColor: `${arvanBrandColor}e6` }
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
            <Button asChild variant="outline" size="sm">
              <Link
                to="/servers/arvan-manager/$accountId"
                params={{ accountId: recordId }}
              >
                <IconServer className="size-4" />
                Arvan Manager
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSyncing}
              onClick={() => sync(recordId)}
            >
              <IconDatabaseImport className="size-4" />
              {syncingThisAccount ? 'Syncing…' : 'Sync from Arvan'}
            </Button>
          </div>
        ) : null
      }
    >
      {!isLoading && !error ? (
        <>
          <ArvanAccountStatusCard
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
                  <DomainsIcon className="size-4 shrink-0" stroke={1.75} />
                  <h2 className="font-medium text-foreground">Domains</h2>
                  <span className="text-xs tabular-nums">
                    {domainsGroup?.items.length ?? 0}
                  </span>
                  {domainsSection && domainsGroup?.create ? (
                    <div className="ml-auto">
                      <RelationAddButton
                        section={domainsSection}
                        variant="inline"
                        initialValues={
                          domainsGroup.create.prefillField &&
                          domainsGroup.create.prefillValue
                            ? {
                                [domainsGroup.create.prefillField]:
                                  domainsGroup.create.prefillValue,
                              }
                            : undefined
                        }
                        onCreated={refreshRelations}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {(domainsGroup?.items.length ?? 0) === 0 ? (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      No CDN domains linked in SelfOS yet.
                      {(accountStats.cdn_domain_count ?? 0) > 0
                        ? ` Arvan CDN API reports ${accountStats.cdn_domain_count} domain(s) — use Sync from Arvan to import them.`
                        : ' Sync from Arvan imports domains returned by the Arvan CDN API.'}
                    </p>
                  ) : null}
                  {domainsGroup?.items.map((item) => {
                    const dnsCount =
                      dnsGroup?.items.filter(
                        (dns) =>
                          String(dns.record.domain_id ?? '') === item.recordId,
                      ).length ?? 0
                    const dnsEligible = isDnsManagerEligibleDomain(item.record)

                    return (
                      <div
                        key={`${item.sectionId}:${item.recordId}`}
                        className="rounded-lg border border-border/60 bg-card/50 px-3 py-2.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            {...entityRecordRoute('domains', item.recordId)}
                            className="truncate font-medium hover:text-[#00a0e9] hover:underline"
                          >
                            {recordTitle(item.record)}
                          </Link>
                          {dnsCount > 0 ? (
                            <Badge variant="outline" className="text-[10px]">
                              {dnsCount} DNS
                            </Badge>
                          ) : null}
                        </div>
                        {dnsEligible ? (
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="mt-2 h-7 border-[#00a0e9]/35 px-2 text-xs hover:bg-[#00a0e9]/10"
                          >
                            <Link
                              to="/domains/dns-manager/$domainId"
                              params={{ domainId: item.recordId }}
                            >
                              <IconListDetails className="size-3.5" />
                              DNS Manager
                            </Link>
                          </Button>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <ServersIcon className="size-4 shrink-0" stroke={1.75} />
                  <h2 className="font-medium text-foreground">Servers</h2>
                  <span className="text-xs tabular-nums">
                    {serversGroup?.items.length ?? 0}
                  </span>
                  <div className="ml-auto">
                    <ArvanServerImportButton
                      accountId={recordId}
                      accountLabel={accountName ?? title}
                      variant="inline"
                      onImported={refreshRelations}
                    />
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {(serversGroup?.items.length ?? 0) === 0 ? (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      No servers linked in SelfOS yet. Arvan quota may show
                      instance usage, but only servers returned by the Arvan API
                      are imported. Domains work the same way via the CDN API.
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
                      No invoices yet. Link server invoices to track spend for
                      servers on this account.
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