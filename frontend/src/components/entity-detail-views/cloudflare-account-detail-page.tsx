import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  IconBrandCloudflare,
  IconChevronDown,
  IconChevronRight,
  IconDatabaseImport,
  IconGlobe,
  IconListDetails,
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
import { useCloudflareAccountSync } from '@/hooks/use-cloudflare-account-sync'
import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { EntityRelationLink } from '@/components/entity-relation-link'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import { EntityPageShell } from '@/components/entity-page-shell'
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
import {
  cloudflareDomainProvenance,
  formatProvenanceDate,
  summarizeCloudflareDomains,
} from '@/lib/cloudflare-domain-provenance'

import { iconForSectionId } from '@/lib/section-icons'
import { isSensitiveField } from '@/lib/sensitive-fields'
import { findSection, type Section } from '@/sections'

type CloudflareAccountDetailPageProps = {
  section: Section
  recordId: string
}

const DOMAINS_GROUP_KEY = 'domains:cloudflare_account_id'
const DNS_GROUP_KEY = 'dns-records:cloudflare_account_id:through'

function dnsRecordLabel(record: Record<string, unknown>): string {
  const host = String(record.host ?? '@')
  const fullHostname = String(record.full_hostname ?? '').trim()
  if (fullHostname) {
    return fullHostname
  }
  return host === '@' ? 'apex' : host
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
  const zoneId = String(domain.cloudflare_zone_id ?? '').trim()
  const dnsManagerEligible = isDnsManagerEligibleDomain(domain)
  const provenance = cloudflareDomainProvenance(domain)
  const purchaseLabel = formatProvenanceDate(provenance.purchaseDate)
  const expiryLabel = formatProvenanceDate(provenance.expiryDate)
  const updatedLabel = formatProvenanceDate(provenance.updatedAt)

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
              className="truncate font-medium hover:text-[#f38020] hover:underline"
            >
              {name}
            </Link>
            {provenance.purchased ? (
              <Badge
                variant="secondary"
                className="text-[10px]"
              >
                Purchased
              </Badge>
            ) : null}
            {provenance.zone ? (
              <Badge variant="outline" className="text-[10px]">
                Zone
              </Badge>
            ) : null}
            {provenance.updatedFromCloudflare ? (
              <Badge
                variant="outline"
                className="border-sky-500/30 bg-sky-500/10 text-[10px] text-sky-700 dark:text-sky-300"
              >
                Updated
              </Badge>
            ) : null}
            {status ? (
              <Badge variant="outline" className="text-[10px]">
                {status}
              </Badge>
            ) : null}
            {zoneId ? (
              <Badge variant="secondary" className="font-mono text-[10px]">
                {zoneId.slice(0, 8)}…
              </Badge>
            ) : null}
            <Badge
              className="bg-[#f38020]/90 text-[10px] hover:bg-[#f38020]/90"
            >
              {dnsItems.length} DNS
            </Badge>
          </div>
          <div className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
            {provenance.purchased ? (
              <p>
                Bought from Cloudflare Registrar
                {purchaseLabel ? ` · purchased ${purchaseLabel}` : ''}
                {expiryLabel ? ` · expires ${expiryLabel}` : ''}
              </p>
            ) : null}
            {provenance.zone ? (
              <p>
                Zone synced from Cloudflare
                {provenance.updatedFromCloudflare && updatedLabel
                  ? ` · last updated ${updatedLabel}`
                  : ''}
              </p>
            ) : provenance.updatedFromCloudflare && updatedLabel ? (
              <p>Updated from Cloudflare · {updatedLabel}</p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {dnsManagerEligible ? (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-7 border-[#f38020]/35 px-2 text-xs hover:bg-[#f38020]/10"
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
                    <TableHead className="w-[80px]">Proxied</TableHead>
                    <TableHead className="w-[64px]">Pri</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dnsItems.map((item) => {
                    const dns = item.record
                    const proxied = Boolean(dns.proxied)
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
                        <TableCell>
                          {proxied ? (
                            <Badge className="bg-[#f38020]/90 text-[10px] hover:bg-[#f38020]/90">
                              Proxied
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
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

export function CloudflareAccountDetailPage({
  section,
  recordId,
}: CloudflareAccountDetailPageProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)
  const { sync, isSyncing, syncingAccountId } = useCloudflareAccountSync()

  const refreshRelations = React.useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ['entity-detail', section.id, recordId],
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

  const domainProvenanceSummary = React.useMemo(
    () =>
      summarizeCloudflareDomains(
        domainRows.map((row) => row.domain),
      ),
    [domainRows],
  )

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

  const accountId = record?.account_id
    ? String(record.account_id).trim()
    : undefined

  const subtitle = [
    !isEditing && record?.account_email
      ? String(record.account_email)
      : null,
    accountId ? `Account ${accountId.slice(0, 8)}…` : null,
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
      icon={IconBrandCloudflare}
      iconClassName="border border-[#f38020]/25 bg-[#f38020]/10"
      isLoading={isLoading}
      error={error}
      headerExtra={
        record ? (
          <div className="flex flex-wrap items-center gap-2">
            {record.is_active ? (
              <Badge className="bg-[#f38020]/15 text-foreground hover:bg-[#f38020]/15">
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
              className="border-[#f38020]/35 hover:bg-[#f38020]/10"
              disabled={isSyncing}
              onClick={() => sync(recordId)}
            >
              <IconDatabaseImport className="size-4" />
              {syncingThisAccount ? 'Syncing…' : 'Sync from Cloudflare'}
            </Button>
          </div>
        ) : null
      }
    >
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
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <IconGlobe className="size-4 shrink-0" stroke={1.75} />
              <h2 className="font-medium text-foreground">Domains & DNS</h2>
              <span className="text-xs tabular-nums">
                {domainRows.length} domains · {totalDnsCount} records
              </span>
              {domainProvenanceSummary.purchased > 0 ? (
                <Badge variant="secondary" className="text-[10px]">
                  {domainProvenanceSummary.purchased} purchased
                </Badge>
              ) : null}
              {domainProvenanceSummary.zones > 0 ? (
                <Badge variant="outline" className="text-[10px]">
                  {domainProvenanceSummary.zones} zones
                </Badge>
              ) : null}
              {domainProvenanceSummary.updated > 0 ? (
                <Badge
                  variant="outline"
                  className="border-sky-500/30 bg-sky-500/10 text-[10px] text-sky-700 dark:text-sky-300"
                >
                  {domainProvenanceSummary.updated} updated
                </Badge>
              ) : null}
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
                No domains linked to this Cloudflare account yet.
              </p>
            ) : (
              <div className="space-y-4">
                {domainProvenanceSummary.purchased > 0 ? (
                  <div className="space-y-2">
                    <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Purchased from Cloudflare
                    </h3>
                    {domainRows
                      .filter(({ domain }) =>
                        cloudflareDomainProvenance(domain).purchased,
                      )
                      .map(({ domainId, domain, dnsItems }) => (
                        <DomainDnsCollapsible
                          key={domainId}
                          domainId={domainId}
                          domain={domain}
                          dnsItems={dnsItems}
                          onCreated={refreshRelations}
                        />
                      ))}
                  </div>
                ) : null}

                {domainRows.some(({ domain }) => {
                  const provenance = cloudflareDomainProvenance(domain)
                  return provenance.zone && !provenance.purchased
                }) ? (
                  <div className="space-y-2">
                    <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Zones synced from Cloudflare
                    </h3>
                    {domainRows
                      .filter(({ domain }) => {
                        const provenance = cloudflareDomainProvenance(domain)
                        return provenance.zone && !provenance.purchased
                      })
                      .map(({ domainId, domain, dnsItems }) => (
                        <DomainDnsCollapsible
                          key={`zone:${domainId}`}
                          domainId={domainId}
                          domain={domain}
                          dnsItems={dnsItems}
                          onCreated={refreshRelations}
                        />
                      ))}
                  </div>
                ) : null}

                {domainRows.some(({ domain }) => {
                  const provenance = cloudflareDomainProvenance(domain)
                  return !provenance.purchased && !provenance.zone
                }) ? (
                  <div className="space-y-2">
                    <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Other linked domains
                    </h3>
                    {domainRows
                      .filter(({ domain }) => {
                        const provenance = cloudflareDomainProvenance(domain)
                        return !provenance.purchased && !provenance.zone
                      })
                      .map(({ domainId, domain, dnsItems }) => (
                        <DomainDnsCollapsible
                          key={`other:${domainId}`}
                          domainId={domainId}
                          domain={domain}
                          dnsItems={dnsItems}
                          onCreated={refreshRelations}
                        />
                      ))}
                  </div>
                ) : null}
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