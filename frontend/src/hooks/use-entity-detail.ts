import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import {
  incomingRelationsBySection,
  type IncomingRelation,
} from '@/lib/entity-relations'
import {
  relationConfigForField,
  recordDetailKeys,
} from '@/form-builder/values'
import type { Tag, TagAssignment } from '@/form-builder/tags'
import { fetchTags } from '@/form-builder/tags'
import { findSection, findSectionByPath, type Section } from '@/sections'
import { sectionForTaggableType } from '@/lib/entity-record-route'
import { entityIdFrom } from '@/lib/entity-id'
import { isRelationField } from '@/relations'

export type LinkedEntity = {
  sectionId: string
  recordId: string
  record: Record<string, unknown>
  badge?: string
  linkRecord?: Record<string, unknown>
  assignment?: TagAssignment
}

export type RelationGroupCreate = {
  sectionId: string
  prefillField?: string
  prefillValue?: string
  /** Extra create form values (merged with prefillField/prefillValue). */
  prefill?: Record<string, string>
}

export type RelationGroup = {
  key: string
  sectionId: string
  label: string
  items: LinkedEntity[]
  create?: RelationGroupCreate
}

export type ForwardRelation = {
  field: string
  label: string
  sectionId: string
  recordId: string
  record: Record<string, unknown> | null
}

export type EntityDetailData = {
  record: Record<string, unknown>
  properties: string[]
  forwardRelations: ForwardRelation[]
  relationGroups: RelationGroup[]
  tags: Tag[]
  tagAssignments: TagAssignment[]
}

async function fetchThroughRelationGroup(
  relation: IncomingRelation & {
    through: NonNullable<IncomingRelation['through']>
  },
  recordId: string,
): Promise<{ items: LinkedEntity[]; create?: RelationGroupCreate }> {
  const joinSection = findSection(relation.through.joinSectionId)
  const targetSection = findSection(relation.sectionId)
  if (!joinSection || !targetSection) {
    return { items: [] }
  }

  const joinRows = await apiGet<Record<string, unknown>[]>(
    `${joinSection.path}?${relation.through.joinFilterField}=${recordId}`,
  )

  const joinIdField = relation.through.joinIdField ?? 'id'

  const joinById = new Map(
    joinRows.flatMap((row) => {
      const id = entityIdFrom(row[joinIdField])
      return id ? [[id, row] as const] : []
    }),
  )
  const accountIds = [...joinById.keys()]
  if (accountIds.length === 0) {
    return { items: [] }
  }

  const serverBatches = await Promise.all(
    accountIds.map((accountId) =>
      apiGet<Record<string, unknown>[]>(
        `${targetSection.path}?${relation.through.targetFilterField}=${accountId}`,
      ),
    ),
  )

  const seen = new Set<string>()
  const items: LinkedEntity[] = []

  for (let index = 0; index < accountIds.length; index += 1) {
    const accountId = accountIds[index]!
    const joinRow = joinById.get(accountId)
    const badge =
      relation.through.badgeField && joinRow
        ? String(joinRow[relation.through.badgeField] ?? '').trim() || undefined
        : undefined

    for (const server of serverBatches[index] ?? []) {
      const serverId = entityIdFrom(server.id)
      if (!serverId || seen.has(serverId)) {
        continue
      }
      seen.add(serverId)
      items.push({
        sectionId: targetSection.id,
        recordId: serverId,
        record: server,
        badge,
        linkRecord: joinRow,
      })
    }
  }

  const create: RelationGroupCreate | undefined =
    accountIds.length === 1
      ? {
          sectionId: targetSection.id,
          prefillField: relation.through.targetFilterField,
          prefillValue: accountIds[0]!,
        }
      : accountIds.length > 1
        ? { sectionId: targetSection.id }
        : undefined

  return { items, create }
}

async function fetchRelationGroup(
  relationSection: Section,
  filterField: string,
  recordId: string,
  resolve?: {
    targetSectionId: string
    idField: string
    roleField?: string
  },
): Promise<LinkedEntity[]> {
  const rows = await apiGet<Record<string, unknown>[]>(
    `${relationSection.path}?${filterField}=${recordId}`,
  )

  if (!resolve) {
    return rows.flatMap((row) => {
      const id = entityIdFrom(row.id)
      if (!id) {
        return []
      }
      return [
        {
          sectionId: relationSection.id,
          recordId: id,
          record: row,
        },
      ]
    })
  }

  const targetSection = findSection(resolve.targetSectionId)
  if (!targetSection) {
    return []
  }

  const targets = await apiGet<Record<string, unknown>[]>(targetSection.path)
  const targetMap = new Map(
    targets.flatMap((row) => {
      const id = entityIdFrom(row.id)
      return id ? [[id, row] as const] : []
    }),
  )

  return rows.flatMap((row) => {
    const targetId = entityIdFrom(row[resolve.idField])
    const target = targetId ? targetMap.get(targetId) : undefined
    if (!target || !targetId) {
      return []
    }

    const badge = resolve.roleField
      ? String(row[resolve.roleField] ?? '').trim() || undefined
      : undefined

    return [
      {
        sectionId: targetSection.id,
        recordId: targetId,
        record: target,
        badge,
        linkRecord: row,
      },
    ]
  })
}

async function fetchTagAssignmentsForEntity(
  taggableType: string,
  recordId: string,
): Promise<TagAssignment[]> {
  return apiGet<TagAssignment[]>(
    `/api/v1/tag-assignments?taggable_type=${encodeURIComponent(taggableType)}&taggable_id=${recordId}`,
  )
}

async function fetchTagAssignmentEntities(
  assignments: TagAssignment[],
): Promise<LinkedEntity[]> {
  const byType = new Map<string, TagAssignment[]>()

  for (const assignment of assignments) {
    const list = byType.get(assignment.taggable_type) ?? []
    list.push(assignment)
    byType.set(assignment.taggable_type, list)
  }

  const linked: LinkedEntity[] = []

  for (const [taggableType, typeAssignments] of byType) {
    const section = sectionForTaggableType(taggableType)
    if (!section) {
      continue
    }

    const rows = await apiGet<Record<string, unknown>[]>(section.path)
    const rowMap = new Map(
      rows.flatMap((row) => {
        const id = entityIdFrom(row.id)
        return id ? [[id, row] as const] : []
      }),
    )

    for (const assignment of typeAssignments) {
      const record = rowMap.get(assignment.taggable_id)
      if (!record) {
        continue
      }
      linked.push({
        sectionId: section.id,
        recordId: assignment.taggable_id,
        record,
        assignment,
      })
    }
  }

  return linked
}

export async function fetchEntityDetailData(
  sectionId: string,
  recordId: string,
): Promise<EntityDetailData> {
  const section = findSection(sectionId)
  if (!section) {
    throw new Error('Section not found')
  }

  const record = await apiGet<Record<string, unknown>>(
    `${section.path}/${recordId}`,
  )

      const properties = recordDetailKeys(record).filter(
        (key) => key !== 'id',
      )

      const forwardRelations: ForwardRelation[] = []
      const forwardQueries: Array<Promise<void>> = []

      for (const key of properties) {
        if (!key.endsWith('_id') || !isRelationField(key)) {
          continue
        }

        const rawId = record[key]
        const relatedId =
          typeof rawId === 'string' ? rawId : String(rawId ?? '')
        const parsedRelatedId = entityIdFrom(relatedId)
        if (!parsedRelatedId) {
          continue
        }

        const config = relationConfigForField(key)
        const targetSection = config ? findSectionByPath(config.path) : undefined
        if (!config || !targetSection) {
          continue
        }

        forwardQueries.push(
          apiGet<Record<string, unknown>>(`${targetSection.path}/${parsedRelatedId}`)
            .then((relatedRecord) => {
              forwardRelations.push({
                field: key,
                label: key.replace(/_/g, ' '),
                sectionId: targetSection.id,
                recordId: parsedRelatedId,
                record: relatedRecord,
              })
            })
            .catch(() => {
              forwardRelations.push({
                field: key,
                label: key.replace(/_/g, ' '),
                sectionId: targetSection.id,
                recordId: parsedRelatedId,
                record: null,
              })
            }),
        )
      }

      await Promise.all(forwardQueries)

      const incoming = incomingRelationsBySection[sectionId] ?? []
      const relationGroups: RelationGroup[] = []

      if (sectionId === 'tags') {
        const assignments = await apiGet<TagAssignment[]>(
          `/api/v1/tag-assignments?tag_id=${recordId}`,
        )
        const entities = await fetchTagAssignmentEntities(assignments)
        relationGroups.push({
          key: 'tagged-entities',
          sectionId: 'tag-assignments',
          label: 'Tagged records',
          items: entities,
          create: {
            sectionId: 'tag-assignments',
            prefillField: 'tag_id',
            prefillValue: recordId,
          },
        })
      } else {
        const groupResults = await Promise.all(
          incoming.map(async (relation) => {
            const relationSection = findSection(relation.sectionId)
            if (!relationSection) {
              return null
            }

            if (relation.through) {
              const throughResult = await fetchThroughRelationGroup(
                relation as IncomingRelation & {
                  through: NonNullable<IncomingRelation['through']>
                },
                recordId,
              )

              return {
                key: `${relation.sectionId}:${relation.filterField}:through`,
                sectionId: relation.sectionId,
                label:
                  relation.groupLabel ??
                  findSection(relation.sectionId)?.title ??
                  relationSection.title,
                items: throughResult.items,
                create: throughResult.create,
              }
            }

            const items = await fetchRelationGroup(
              relationSection,
              relation.filterField,
              recordId,
              relation.resolve,
            )

            return {
              key: `${relation.sectionId}:${relation.filterField}`,
              sectionId: relation.resolve?.targetSectionId ?? relation.sectionId,
              label:
                relation.groupLabel ??
                (relation.resolve
                  ? findSection(relation.resolve.targetSectionId)?.title ??
                    relationSection.title
                  : relationSection.title),
              items,
              create: {
                sectionId: relation.sectionId,
                prefillField: relation.filterField,
                prefillValue: recordId,
                prefill: {
                  [relation.filterField]: recordId,
                  // Carry person owner onto child finance rows when present.
                  ...(typeof record.person_id === 'string' &&
                  record.person_id.trim()
                    ? { person_id: record.person_id.trim() }
                    : {}),
                },
              },
            }
          }),
        )

        for (const group of groupResults) {
          if (group) {
            relationGroups.push(group)
          }
        }
      }

      let tags: Tag[] = []
      let tagAssignments: TagAssignment[] = []

      if (section.taggableType) {
        tagAssignments = await fetchTagAssignmentsForEntity(
          section.taggableType,
          recordId,
        )
        const allTags = await fetchTags()
        const tagMap = new Map(allTags.map((tag) => [tag.id, tag]))
        tags = tagAssignments
          .map((assignment) => tagMap.get(assignment.tag_id))
          .filter((tag): tag is Tag => tag !== undefined)
      }

  return {
    record,
    properties,
    forwardRelations,
    relationGroups,
    tags,
    tagAssignments,
  }
}

export function useEntityDetail(sectionId: string, recordId: string) {
  const section = findSection(sectionId)

  return useQuery({
    queryKey: ['entity-detail', sectionId, recordId],
    enabled: Boolean(section) && Boolean(recordId),
    staleTime: 30_000,
    queryFn: () => fetchEntityDetailData(sectionId, recordId),
  })
}

export function useEntityRecord(
  sectionId: string,
  recordId: string,
  enabled = true,
) {
  const section = findSection(sectionId)

  return useQuery({
    queryKey: ['entity-record', sectionId, recordId],
    enabled: enabled && Boolean(section) && Boolean(recordId),
    queryFn: () =>
      apiGet<Record<string, unknown>>(`${section!.path}/${recordId}`),
    staleTime: 60_000,
  })
}