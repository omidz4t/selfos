import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  IconChevronDown,
  IconChevronRight,
  IconDatabaseImport,
  IconGlobe,
  IconListDetails,
  IconPig,
} from '@tabler/icons-react'

import {
  formatCellValue,
  recordTitle,
  relationLabel,
} from '@/form-builder/values'
import {
  useEntityDetail,
  type LinkedEntity,
  type RelationGroupCreate,
} from '@/hooks/use-entity-detail'

import { useOptionalEntityEditMode } from '@/hooks/use-entity-edit-mode'
import { usePorkbunAccountStats } from '@/hooks/use-porkbun-account-stats'
import { usePorkbunAccountSync } from '@/hooks/use-porkbun-account-sync'
import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { EntityRelationLink } from '@/components/entity-relation-link'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import {
  EntityPageShell,
  EntityPropertyRow,
} from '@/components/entity-page-shell'
import { PorkbunAccountStatusCard } from '@/components/porkbun-account-status-card'
import { EntityPropertiesList } from '@/components/entity-properties-list'
import { TagAssignmentContextMenu } from '@/components/tag-assignment-context-menu'
import { TagCell } from '@/components/tag-cell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { RelationAddButton } from '@/components/relation-add-button'
import { SecretValue } from '@/components/secret-value'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  entityRecordRoute,
  sectionForTaggableType,
} from '@/lib/entity-record-route'
import { entityIdFrom } from '@/lib/entity-id'
import { isDnsManagerEligibleDomain } from '@/lib/dns-manager-path'
import { porkbunAccountBalance } from '@/lib/porkbun-account-balance'
import { formatPaidTillNowLabel } from '@/lib/porkbun-account-stats'

import { iconForSectionId } from '@/lib/section-icons'
import { isSensitiveField } from '@/lib/sensitive-fields'
import { findSection, type Section } from '@/sections'

type PorkbunAccountDetailPageProps = {
  section: Section
  recordId: string
}

const DOMAINS_GROUP_KEY = 'domains:porkbun_account_id'
const DNS_GROUP_KEY = 'dns-records:porkbun_account_id:through'

function dnsRecordLabel(record: Record<string, unknown>): string {
  const host = String(record.host ?? '@')
  const fullHostname = String(record.full_hostname ?? '').trim()
  if (fullHostname) {
    return fullHostname
  }
  return host === '@' ? 'apex' : host
}

function formatDateLabel(value: unknown): string | null {
  const raw = String(value ?? '').trim()
  if (!raw) {
    return null
  }
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) {
    return raw
  }
  return date.toLocaleDateString()
}

function RelationSection({
  title,
  sectionId,
  count,
  create,
  onCreated,
  children,
}: {
  title: string
  sectionId: string
  count: number
  create?: RelationGroupCreate
  onCreated: () => void
  children: React.ReactNode
}) {
  const Icon = iconForSectionId(sectionId)

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4 shrink-0" stroke={1.75} />
        <h2 className="font-medium text-foreground">{title}</h2>
        <span className="text-xs tabular-nums">{count}</span>
        {create ? (
          <div className="ml-auto">
            <RelationAddButton
              section={findSection(create.sectionId)!}
              variant="inline"
              initialValues={
                create.prefillField && create.prefillValue
                  ? { [create.prefillField]: create.prefillValue }
                  : undefined
              }
              onCreated={() => onCreated()}
            />
          </div>
        ) : null}
      </div>
      {children}
    </section>
  )
}

function DomainDnsCollapsible({
  domain,
  domainId,
  dnsItems,
  onCreated,
}: {
  domain: Record<string, unknown>
  domainId: string
  dnsItems: LinkedEntity[]
  onCreated: () => void
}) {
  const navigate = useNavigate()
  const [expanded, setExpanded] = React.useState(false)
  const dnsSection = findSection('dns-records')

  const name = recordTitle(domain)
  const status = String(domain.status ?? '').trim()
  const purchaseLabel = formatDateLabel(domain.purchase_date)
  const expiryLabel = formatDateLabel(domain.expiry_date)
  const dnsManagerEligible = isDnsManagerEligibleDomain(domain)

  return (
    <div className="rounded-lg border border-border/60 bg-card/50">
      <div className="flex items-start gap-2 px-3 py-2.5">
        <button
          type="button"
          className="mt-0.5 shrink-0 rounded-sm p-0.5 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
          aria-expanded={expanded}
          aria-label={expanded ? `Collapse ${name}` : `Expand ${name}`}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? (
            <IconChevronDown className="size-3.5" />
          ) : (
            <IconChevronRight className="size-3.5" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              {...entityRecordRoute('domains', domainId)}
              className="truncate font-medium hover:text-[#E91E8C] hover:underline"
            >
              {name}
            </Link>
            {status ? (
              <Badge variant="outline" className="text-[10px]">
                {status}
              </Badge>
            ) : null}
            <Badge
              className="bg-[#E91E8C]/90 text-[10px] hover:bg-[#E91E8C]/90"
            >
              {dnsItems.length} DNS
            </Badge>
          </div>
          <div className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
            {purchaseLabel || expiryLabel ? (
              <p>
                {purchaseLabel ? `Purchased ${purchaseLabel}` : 'Purchased'}
                {expiryLabel ? ` · expires ${expiryLabel}` : ''}
              </p>
            ) : (
              <p>Synced from Porkbun</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {dnsManagerEligible ? (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-7 border-[#E91E8C]/35 px-2 text-xs hover:bg-[#E91E8C]/10"
            >
              <Link
                to="/domains/dns-manager/$domainId"
                params={{ domainId }}
              >
                <IconListDetails className="size-3.5" />
                DNS Manager
              </Link>
            </Button>
          ) : null}
          {dnsSection ? (
            <RelationAddButton
              section={dnsSection}
              variant="inline"
              initialValues={{ domain_id: domainId }}
              onCreated={onCreated}
            />
          ) : null}
        </div>
      </div>

      {expanded ? (
        <div className="border-t px-3 py-2.5">
          {dnsItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No DNS records for this domain yet.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[72px]">Type</TableHead>
                    <TableHead>Host</TableHead>
                    <TableHead>Value</TableHead>
                    <TableHead className="w-[72px]">TTL</TableHead>
                    <TableHead className="w-[64px]">Pri</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dnsItems.map((item) => {
                    const dns = item.record
                    const priority = dns.priority
                    return (
                      <TableRow
                        key={item.recordId}
                        className="cursor-pointer"
                        onClick={() =>
                          navigate(
                            entityRecordRoute('dns-records', item.recordId),
                          )
                        }
                      >
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="font-mono text-[10px]"
                          >
                            {String(dns.record_type ?? '—')}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[180px]">
                          <div className="truncate font-medium">
                            {dnsRecordLabel(dns)}
                          </div>
                          {dns.host && String(dns.host) !== '@' ? (
                            <div className="truncate font-mono text-[10px] text-muted-foreground">
                              host: {String(dns.host)}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="max-w-[240px]">
                          <div className="truncate font-mono text-xs">
                            {String(dns.value ?? '—')}
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums text-xs text-muted-foreground">
                          {dns.ttl != null ? String(dns.ttl) : '—'}
                        </TableCell>
                        <TableCell className="tabular-nums text-xs text-muted-foreground">
                          {priority != null ? String(priority) : '—'}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

export function PorkbunAccountDetailPage({
  section,
  recordId,
}: PorkbunAccountDetailPageProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)
  const { sync, isSyncing, syncingAccountId } = usePorkbunAccountSync()
  const { stats: accountStats, isLoading: accountStatsLoading } =
    usePorkbunAccountStats(recordId, Boolean(recordId))

  const refreshRelations = React.useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ['entity-detail', section.id, recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['porkbun-account-stats-domains', recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['porkbun-account-stats-invoices', recordId],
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

  const domainsGroup = React.useMemo(
    () => data?.relationGroups.find((group) => group.key === DOMAINS_GROUP_KEY),
    [data?.relationGroups],
  )

  const dnsGroup = React.useMemo(
    () => data?.relationGroups.find((group) => group.key === DNS_GROUP_KEY),
    [data?.relationGroups],
  )

  const dnsByDomainId = React.useMemo(() => {
    const map = new Map<string, LinkedEntity[]>()
    for (const item of dnsGroup?.items ?? []) {
      const domainId =
        entityIdFrom(item.record.domain_id) ??
        entityIdFrom(item.linkRecord?.id)
      if (!domainId) {
        continue
      }
      const list = map.get(domainId) ?? []
      list.push(item)
      map.set(domainId, list)
    }
    return map
  }, [dnsGroup?.items])

  const domainRows = React.useMemo(() => {
    return (domainsGroup?.items ?? [])
      .map((item) => ({
        domainId: item.recordId,
        domain: item.record,
        dnsItems: dnsByDomainId.get(item.recordId) ?? [],
      }))
      .sort((left, right) =>
        recordTitle(left.domain).localeCompare(recordTitle(right.domain)),
      )
  }, [dnsByDomainId, domainsGroup?.items])

  const totalDnsCount = dnsGroup?.items.length ?? 0

  const otherRelationGroups = React.useMemo(
    () =>
      (data?.relationGroups ?? []).filter(
        (group) =>
          group.key !== DOMAINS_GROUP_KEY && group.key !== DNS_GROUP_KEY,
      ),
    [data?.relationGroups],
  )

  const editMode = useOptionalEntityEditMode()
  const isEditing = editMode?.isEditing ?? false

  const accountName = record?.account_name
    ? String(record.account_name).trim()
    : undefined

  const accountBalance = porkbunAccountBalance(record)

  const paidTillNowLabel = formatPaidTillNowLabel(accountStats)

  const subtitle = [
    !isEditing && record?.account_email
      ? String(record.account_email)
      : null,
    accountName ? `Name ${accountName}` : null,
    paidTillNowLabel
      ? `Paid ${paidTillNowLabel}${accountStats.paidIsEstimated ? ' (est.)' : ''}`
      : null,
    accountBalance.isSynced && accountBalance.display
      ? `Balance ${accountBalance.display}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const domainsSection = findSection('domains')
  const syncingThisAccount = syncingAccountId === recordId
  const projectRelation = data?.forwardRelations.find(
    (relation) => relation.field === 'project_id',
  )

  return (
    <EntityPageShell
      section={section}
      recordId={recordId}
      title={title}
      subtitle={subtitle || undefined}
      icon={IconPig}
      iconClassName="border border-[#E91E8C]/25 bg-[#E91E8C]/10"
      isLoading={isLoading}
      error={error}
      headerExtra={
        record ? (
          <div className="flex flex-wrap items-center gap-2">
            {record.is_active ? (
              <Badge className="bg-[#E91E8C]/15 text-foreground hover:bg-[#E91E8C]/15">
                Active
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
              className="border-[#E91E8C]/35 hover:bg-[#E91E8C]/10"
              disabled={isSyncing}
              onClick={() => sync(recordId)}
            >
              <IconDatabaseImport className="size-4" />
              {syncingThisAccount ? 'Syncing…' : 'Sync from Porkbun'}
            </Button>
          </div>
        ) : null
      }
    >
      {!isLoading && !error ? (
        <PorkbunAccountStatusCard
          stats={accountStats}
          balance={accountBalance}
          isLoading={accountStatsLoading}
        />
      ) : null}

      {record && data ? (
        <>
          <EntityPropertiesList
            fields={data.properties}
            record={record}
            skipInView={[
              'account_balance_cents',
              'account_balance_display',
              'balance_synced_at',
            ]}
            extraRows={
              <>
                <EntityPropertyRow label="Account balance">
                  <span className="font-medium tabular-nums text-foreground">
                    {accountBalance.display ?? 'Not synced yet'}
                  </span>
                </EntityPropertyRow>
                <EntityPropertyRow label="Balance (cents)">
                  <span className="font-medium tabular-nums text-foreground">
                    {accountBalance.cents ?? '—'}
                  </span>
                </EntityPropertyRow>
                <EntityPropertyRow label="Balance synced">
                  <span className="font-medium text-foreground">
                    {formatDateLabel(accountBalance.syncedAt) ?? '—'}
                  </span>
                </EntityPropertyRow>
              </>
            }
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
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <IconGlobe className="size-4 shrink-0" stroke={1.75} />
              <h2 className="font-medium text-foreground">Domains & DNS</h2>
              <span className="text-xs tabular-nums">
                {domainRows.length} domains · {totalDnsCount} records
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

            {domainRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No domains linked to this Porkbun account yet.
              </p>
            ) : (
              <div className="space-y-4">
                {domainRows.map(({ domainId, domain, dnsItems }) => (
                  <DomainDnsCollapsible
                    key={domainId}
                    domainId={domainId}
                    domain={domain}
                    dnsItems={dnsItems}
                    onCreated={refreshRelations}
                  />
                ))}
              </div>
            )}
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

          {otherRelationGroups.map((group) => (
            <RelationSection
              key={group.key}
              title={group.label}
              sectionId={group.sectionId}
              count={group.items.length}
              create={group.create}
              onCreated={refreshRelations}
            >
              <div className="grid gap-2 sm:grid-cols-2">
                {group.items.length === 0 ? (
                  <p className="text-sm text-muted-foreground sm:col-span-2">
                    No connections yet.
                  </p>
                ) : null}
                {group.items.map((item) => {
                  const link = (
                    <EntityRelationLink
                      sectionId={item.sectionId}
                      recordId={item.recordId}
                      record={item.record}
                      badge={item.badge}
                    />
                  )

                  if (!item.assignment) {
                    return (
                      <div key={`${item.sectionId}:${item.recordId}`}>
                        {link}
                      </div>
                    )
                  }

                  return (
                    <TagAssignmentContextMenu
                      key={`assignment:${item.assignment.id}`}
                      assignment={item.assignment}
                      entityRecord={item.record}
                      onOpenPage={() => {
                        const target = sectionForTaggableType(
                          item.assignment!.taggable_type,
                        )
                        if (!target) {
                          return
                        }
                        navigate(
                          entityRecordRoute(
                            target.id,
                            item.assignment!.taggable_id,
                          ),
                        )
                      }}
                    >
                      {link}
                    </TagAssignmentContextMenu>
                  )
                })}
              </div>
            </RelationSection>
          ))}
        </>
      ) : null}
    </EntityPageShell>
  )
}