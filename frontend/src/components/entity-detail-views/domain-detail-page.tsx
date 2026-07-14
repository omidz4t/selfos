import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  IconCloud,
  IconGlobe,
  IconListDetails,
  IconReceipt,
  IconUser,
} from '@tabler/icons-react'

import {
  formatCellValue,
  relationConfigForField,
  relationLabel,
  recordTitle,
} from '@/form-builder/values'
import { useEntityDetail, type RelationGroupCreate } from '@/hooks/use-entity-detail'
import { useOptionalEntityEditMode } from '@/hooks/use-entity-edit-mode'
import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { EntityRelationLink } from '@/components/entity-relation-link'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import { EntityPageShell } from '@/components/entity-page-shell'
import { EntityPropertiesList } from '@/components/entity-properties-list'
import { EntitySectionSetupCard } from '@/components/entity-section-setup-card'
import { TagAssignmentContextMenu } from '@/components/tag-assignment-context-menu'
import { TagCell } from '@/components/tag-cell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { RelationAddButton } from '@/components/relation-add-button'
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
import {
  CloudflareBrandIcon,
  isCloudflareDnsProvider,
} from '@/lib/cloudflare-brand'
import { isDnsManagerEligibleDomain } from '@/lib/dns-manager-path'
import {
  dnsCloudflareSetupGaps,
  ownershipSetupGaps,
  registrationSetupGaps,
  type DomainSetupGap,
} from '@/lib/domain-setup-gaps'

import { findSection, type Section } from '@/sections'

type DomainDetailPageProps = {
  section: Section
  recordId: string
}

const PROPERTY_GROUPS: { title: string; fields: string[] }[] = [
  {
    title: 'DNS & providers',
    fields: [
      'dns_provider',
      'cloudflare_account_id',
      'cloudflare_zone_id',
      'porkbun_account_id',
      'arvan_account_id',
      'nameservers',
      'status',
    ],
  },
  {
    title: 'Registration',
    fields: [
      'registrar',
      'registrar_account',
      'registrar_provider_account_id',
      'purchase_date',
      'purchase_price',
      'purchase_currency',
      'renewal_price',
      'renewal_currency',
      'expiry_date',
      'auto_renew',
      'registration_years',
      'whois_privacy',
    ],
  },
  {
    title: 'Ownership',
    fields: [
      'owner_person_id',
      'purchased_for_person_id',
      'purchased_from_website_id',
      'managed_by_website_id',
    ],
  },
  {
    title: 'Notes',
    fields: ['notes'],
  },
  {
    title: 'Record',
    fields: ['created_at', 'updated_at'],
  },
]

const SETUP_BY_GROUP: Record<
  string,
  {
    gaps: (record: Record<string, unknown>) => DomainSetupGap[]
    icon: typeof IconCloud
    tone: 'cloudflare' | 'registration' | 'ownership'
  }
> = {
  'DNS & providers': {
    gaps: dnsCloudflareSetupGaps,
    icon: IconCloud,
    tone: 'cloudflare',
  },
  Registration: {
    gaps: registrationSetupGaps,
    icon: IconReceipt,
    tone: 'registration',
  },
  Ownership: {
    gaps: ownershipSetupGaps,
    icon: IconUser,
    tone: 'ownership',
  },
}

function DomainPropertyValue({
  field,
  value,
  forwardSectionId,
  forwardRecordId,
  forwardRecord,
}: {
  field: string
  value: unknown
  forwardSectionId?: string
  forwardRecordId?: string
  forwardRecord?: Record<string, unknown> | null
}) {
  if (
    forwardSectionId &&
    forwardRecordId &&
    forwardRecord &&
    field.endsWith('_id')
  ) {
    const config = relationConfigForField(field)
    const label = config
      ? relationLabel(forwardRecord, config.labelFields)
      : recordTitle(forwardRecord)

    return (
      <EntityRelationPropertyLink
        sectionId={forwardSectionId}
        recordId={forwardRecordId}
      >
        {label}
      </EntityRelationPropertyLink>
    )
  }

  if (value === null || value === undefined || value === '') {
    return <span className="text-muted-foreground">—</span>
  }

  if (field === 'dns_provider' && isCloudflareDnsProvider(value)) {
    return <CloudflareBrandIcon size="md" />
  }

  if (field === 'cloudflare_zone_id' && typeof value === 'string') {
    return (
      <span className="font-mono text-xs font-medium">{value}</span>
    )
  }

  if (typeof value === 'boolean') {
    return (
      <Badge variant={value ? 'default' : 'secondary'} className="text-[10px]">
        {value ? 'Yes' : 'No'}
      </Badge>
    )
  }

  return <span className="font-medium">{formatCellValue(field, value)}</span>
}

function RelationSection({
  title,
  sectionId: _sectionId,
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
  const createSection = create ? findSection(create.sectionId) : undefined

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <h2 className="font-medium text-foreground">{title}</h2>
        <span className="text-xs tabular-nums">{count}</span>
        {createSection && create ? (
          <div className="ml-auto">
            <RelationAddButton
              section={createSection}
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

function dnsRecordLabel(record: Record<string, unknown>): string {
  const host = String(record.host ?? '@')
  const fullHostname = String(record.full_hostname ?? '').trim()
  if (fullHostname) {
    return fullHostname
  }
  return host === '@' ? 'apex' : host
}

export function DomainDetailPage({ section, recordId }: DomainDetailPageProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)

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
  const editMode = useOptionalEntityEditMode()
  const isEditing = editMode?.isEditing ?? false
  const startEditForField = editMode?.startEditForField

  const forwardByField = React.useMemo(() => {
    return new Map(
      (data?.forwardRelations ?? []).map((relation) => [relation.field, relation]),
    )
  }, [data?.forwardRelations])

  const dnsGroup = React.useMemo(
    () =>
      data?.relationGroups.find(
        (group) => group.key === 'dns-records:domain_id',
      ),
    [data?.relationGroups],
  )

  const otherRelationGroups = React.useMemo(
    () =>
      (data?.relationGroups ?? []).filter(
        (group) => group.key !== 'dns-records:domain_id',
      ),
    [data?.relationGroups],
  )

  const subtitle = React.useMemo(() => {
    if (!record) {
      return undefined
    }
    const parts: string[] = []
    const provider = String(record.dns_provider ?? '').trim()
    const status = String(record.status ?? '').trim()
    const zoneId = String(record.cloudflare_zone_id ?? '').trim()
    if (provider && !isCloudflareDnsProvider(provider)) {
      parts.push(provider)
    }
    if (status) {
      parts.push(status)
    }
    if (zoneId) {
      parts.push(`Zone ${zoneId.slice(0, 8)}…`)
    }
    return parts.length > 0 ? parts.join(' · ') : undefined
  }, [record])

  const cloudflareAccount = forwardByField.get('cloudflare_account_id')
  const dnsManagerEligible = record ? isDnsManagerEligibleDomain(record) : false

  return (
    <EntityPageShell
      section={section}
      recordId={recordId}
      title={title}
      subtitle={subtitle}
      icon={IconGlobe}
      isLoading={isLoading}
      error={error}
      headerExtra={
        record ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {record.status ? (
                <Badge variant="outline">{String(record.status)}</Badge>
              ) : null}
              {record.dns_provider && isCloudflareDnsProvider(record.dns_provider) ? (
                cloudflareAccount?.record ? (
                  <EntityRelationPropertyLink
                    sectionId="cloudflare-accounts"
                    recordId={cloudflareAccount.recordId}
                    leading={<CloudflareBrandIcon size="md" />}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#f38020]/30 bg-[#f38020]/10 px-2.5 py-1 text-xs font-medium transition-colors hover:border-[#f38020]/45 hover:bg-[#f38020]/15"
                  >
                    {relationLabel(cloudflareAccount.record, ['account_email'])}
                  </EntityRelationPropertyLink>
                ) : (
                  <Badge className="inline-flex items-center gap-1.5 bg-[#f38020]/15 px-2.5 hover:bg-[#f38020]/15">
                    <CloudflareBrandIcon size="md" />
                    Cloudflare
                  </Badge>
                )
              ) : record.dns_provider ? (
                <Badge variant="outline">{String(record.dns_provider)}</Badge>
              ) : null}
            </div>
            {dnsManagerEligible ? (
              <Button
                asChild
                size="sm"
                className="w-fit bg-[#f38020] text-white hover:bg-[#f38020]/90"
              >
                <Link
                  to="/domains/dns-manager/$domainId"
                  params={{ domainId: recordId }}
                >
                  <IconListDetails className="size-4" />
                  Open in DNS Manager
                </Link>
              </Button>
            ) : null}
          </div>
        ) : null
      }
    >
      {record && data ? (
        <>
          {isEditing ? (
            <EntityPropertiesList
              fields={data.properties}
              record={record}
              forwardByField={forwardByField}
              hideEmptyInView={false}
              renderValue={({
                field,
                value,
                forwardSectionId,
                forwardRecordId,
                forwardRecord,
              }) => (
                <DomainPropertyValue
                  field={field}
                  value={value}
                  forwardSectionId={forwardSectionId}
                  forwardRecordId={forwardRecordId}
                  forwardRecord={forwardRecord}
                />
              )}
            />
          ) : (
            PROPERTY_GROUPS.map((group) => {
              const setup = SETUP_BY_GROUP[group.title]
              const gaps = setup ? setup.gaps(record) : []

              return (
                <div key={group.title} className="space-y-3">
                  {setup && gaps.length > 0 ? (
                    <EntitySectionSetupCard
                      sectionTitle={group.title}
                      icon={setup.icon}
                      tone={setup.tone}
                      gaps={gaps}
                      onFix={(field) => startEditForField?.(field)}
                    />
                  ) : null}
                  <EntityPropertiesList
                    title={group.title}
                    fields={group.fields}
                    record={record}
                    forwardByField={forwardByField}
                    hideEmptyInView={false}
                    renderValue={({
                      field,
                      value,
                      forwardSectionId,
                      forwardRecordId,
                      forwardRecord,
                    }) => (
                      <DomainPropertyValue
                        field={field}
                        value={value}
                        forwardSectionId={forwardSectionId}
                        forwardRecordId={forwardRecordId}
                        forwardRecord={forwardRecord}
                      />
                    )}
                  />
                </div>
              )
            })
          )}

          <RelationSection
            title="DNS records"
            sectionId="dns-records"
            count={dnsGroup?.items.length ?? 0}
            create={dnsGroup?.create}
            onCreated={refreshRelations}
          >
            {(dnsGroup?.items.length ?? 0) === 0 ? (
              <p className="text-sm text-muted-foreground">
                No DNS records linked to this domain yet.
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
                    {dnsGroup?.items.map((item) => {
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
                            <Badge variant="outline" className="font-mono text-[10px]">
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
                              <span className="text-xs text-muted-foreground">—</span>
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
          </RelationSection>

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