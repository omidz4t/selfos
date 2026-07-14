import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { IconActivity, IconGlobe } from '@tabler/icons-react'

import { apiGet } from '@/lib/api'
import { entityIdFrom, isEntityId } from '@/lib/entity-id'

import { useEntityDetail } from '@/hooks/use-entity-detail'

import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { EntityRelationLink } from '@/components/entity-relation-link'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import { MetadataViewer } from '@/components/metadata-viewer'
import { formatActionType } from '@/lib/format-action-type'
import { EntityPageShell } from '@/components/entity-page-shell'
import { EntityPropertiesList } from '@/components/entity-properties-list'
import { EntityPropertyValue } from '@/components/entity-property-value'
import { TagCell } from '@/components/tag-cell'
import { Badge } from '@/components/ui/badge'
import { entityRecordRoute } from '@/lib/entity-record-route'
import type { Section } from '@/sections'

type DomainActivityDetailPageProps = {
  section: Section
  recordId: string
}

export function DomainActivityDetailPage({
  section,
  recordId,
}: DomainActivityDetailPageProps) {
  const navigate = useNavigate()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)

  const {
    data: tagAssignments = [],
    isLoading: assignmentsLoading,
  } = useSectionTagAssignments(section.taggableType)

  const recordAssignments = React.useMemo(
    () => tagAssignments.filter((assignment) => assignment.taggable_id === recordId),
    [recordId, tagAssignments],
  )

  const record = data?.record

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

  const domainRelation = data?.forwardRelations.find(
    (relation) => relation.field === 'domain_id',
  )
  const domainId = domainRelation?.recordId

  const { data: siblingActivities = [] } = useQuery({
    queryKey: ['domain-activities', 'domain', domainId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/domain-activities?domain_id=${domainId}`,
      ),
    enabled: domainId !== undefined && isEntityId(domainId),
    staleTime: 30_000,
  })

  const relatedActivities = siblingActivities.filter(
    (activity) => entityIdFrom(activity.id) !== recordId,
  )

  const actionType = formatActionType(record?.action_type)
  const description = String(record?.description ?? '').trim()

  return (
    <EntityPageShell
      section={section}
      recordId={recordId}
      title={actionType}
      subtitle={description || undefined}
      icon={IconActivity}
      isLoading={isLoading}
      error={error}
      headerExtra={
        domainRelation?.record ? (
          <Link
            {...entityRecordRoute('domains', domainRelation.recordId)}
            className="inline-flex max-w-full items-center gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-sm transition-colors hover:border-primary/35 hover:bg-muted/40"
          >
            <IconGlobe className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate font-medium">
              {String(domainRelation.record.name ?? `Domain #${domainRelation.recordId}`)}
            </span>
            <Badge variant="outline" className="ml-1 shrink-0 text-[10px]">
              Domain
            </Badge>
          </Link>
        ) : null
      }
    >
      {record && data ? (
        <>
          {description ? (
            <section className="space-y-2">
              <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Notes
              </h2>
              <p className="text-base leading-relaxed text-foreground text-pretty whitespace-pre-wrap">
                {description}
              </p>
            </section>
          ) : null}

          <MetadataViewer value={record.metadata} />

          <EntityPropertiesList
            fields={data.properties}
            record={record}
            forwardByField={forwardByField}
            renderValue={({ field, value, forwardSectionId, forwardRecordId, forwardRecord }) => {
              if (field === 'action_type') {
                return <Badge variant="secondary">{actionType}</Badge>
              }

              if (field === 'domain_id' && domainRelation?.record) {
                return (
                  <EntityRelationPropertyLink
                    sectionId="domains"
                    recordId={domainRelation.recordId}
                  >
                    {String(
                      domainRelation.record.name ??
                        `Domain #${domainRelation.recordId}`,
                    )}
                  </EntityRelationPropertyLink>
                )
              }

              return (
                <EntityPropertyValue
                  field={field}
                  value={value}
                  forwardSectionId={forwardSectionId}
                  forwardRecordId={forwardRecordId}
                  forwardRecord={forwardRecord}
                />
              )
            }}
          />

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

          {relatedActivities.length > 0 ? (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <IconActivity className="size-4 shrink-0" stroke={1.75} />
                <h2 className="font-medium text-foreground">
                  Other domain activities
                </h2>
                <span className="text-xs tabular-nums">
                  {relatedActivities.length}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {relatedActivities.map((activity) => {
                  const id = entityIdFrom(activity.id)
                  if (!id) {
                    return null
                  }

                  return (
                    <button
                      key={id}
                      type="button"
                      className="rounded-lg border border-border/60 bg-card px-3 py-2.5 text-left transition-colors hover:bg-muted/40"
                      onClick={() =>
                        navigate(entityRecordRoute('domain-activities', id))
                      }
                    >
                      <p className="truncate text-sm font-medium">
                        {formatActionType(activity.action_type)}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {String(activity.description ?? 'No description')}
                      </p>
                    </button>
                  )
                })}
              </div>
            </section>
          ) : null}

          {domainRelation?.record ? (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <IconGlobe className="size-4 shrink-0" stroke={1.75} />
                <h2 className="font-medium text-foreground">Domain</h2>
              </div>
              <EntityRelationLink
                sectionId="domains"
                recordId={domainRelation.recordId}
                record={domainRelation.record}
              />
            </section>
          ) : null}
        </>
      ) : null}
    </EntityPageShell>
  )
}