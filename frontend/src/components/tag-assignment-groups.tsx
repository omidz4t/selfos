import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { IconTag } from '@tabler/icons-react'

import type { Tag, TagAssignment } from '@/form-builder/tags'
import { fetchTags } from '@/form-builder/tags'
import type { TagAssignmentGroupBy } from '@/hooks/use-tag-assignment-group-by'
import { useTagAssignmentEntities } from '@/hooks/use-tag-assignment-entities'
import { TagAssignmentContextMenu } from '@/components/tag-assignment-context-menu'
import { normalizeAppColor } from '@/lib/app-colors'
import {
  iconForTaggableType,
  taggableTypeSortKey,
} from '@/lib/section-icons'
import { taggableTypes } from '@/relations'
import { cn } from '@/lib/utils'

type AssignmentGroup = {
  key: string
  label: string
  kind: 'entity' | 'tag'
  entityType?: string
  tag?: Tag
  items: TagAssignment[]
}

type TagAssignmentGroupsProps = {
  assignments: TagAssignment[]
  groupBy: TagAssignmentGroupBy
  search?: string
  onViewEntity?: (assignment: TagAssignment) => void
}

function assignmentMatchesSearch(
  assignment: TagAssignment,
  tag: Tag | undefined,
  entityLabel: string,
  typeLabel: string,
  search: string,
): boolean {
  const haystack = [
    tag?.name,
    tag?.description,
    entityLabel,
    typeLabel,
    assignment.taggable_type,
    String(assignment.taggable_id),
    assignment.notes,
    String(assignment.id),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  return haystack.includes(search.trim().toLowerCase())
}

function typeLabel(taggableType: string): string {
  return (
    taggableTypes.find((entry) => entry.value === taggableType)?.label ??
    taggableType.replace(/_/g, ' ')
  )
}

function buildGroups(
  assignments: TagAssignment[],
  groupBy: TagAssignmentGroupBy,
  tagMap: Map<string, Tag>,
  entityLookup: Map<string, { label: string }>,
  search: string,
): AssignmentGroup[] {
  const normalizedSearch = search.trim().toLowerCase()
  const bucket = new Map<string, AssignmentGroup>()

  for (const assignment of assignments) {
    const tag = tagMap.get(assignment.tag_id)
    const entity = entityLookup.get(
      `${assignment.taggable_type}:${assignment.taggable_id}`,
    )
    const entityTypeLabel = typeLabel(assignment.taggable_type)
    const entityLabel = entity?.label ?? `Record #${assignment.taggable_id}`

    if (
      normalizedSearch &&
      !assignmentMatchesSearch(
        assignment,
        tag,
        entityLabel,
        entityTypeLabel,
        normalizedSearch,
      )
    ) {
      continue
    }

    const key =
      groupBy === 'tag'
        ? `tag:${assignment.tag_id}`
        : `entity:${assignment.taggable_type}`

    const existing = bucket.get(key)
    if (existing) {
      existing.items.push(assignment)
      continue
    }

    bucket.set(key, {
      key,
      kind: groupBy,
      label:
        groupBy === 'tag'
          ? (tag?.name ?? `Tag #${assignment.tag_id}`)
          : entityTypeLabel,
      entityType:
        groupBy === 'entity' ? assignment.taggable_type : undefined,
      tag: groupBy === 'tag' ? tag : undefined,
      items: [assignment],
    })
  }

  const groups = [...bucket.values()]

  if (groupBy === 'tag') {
    return groups.sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }),
    )
  }

  return groups.sort(
    (a, b) =>
      taggableTypeSortKey(a.entityType ?? '') -
      taggableTypeSortKey(b.entityType ?? ''),
  )
}

export function TagAssignmentGroups({
  assignments,
  groupBy,
  search = '',
  onViewEntity,
}: TagAssignmentGroupsProps) {
  const { data: tags = [] } = useQuery({
    queryKey: ['tags'],
    queryFn: fetchTags,
    staleTime: 30_000,
  })

  const { lookup: entityLookup } = useTagAssignmentEntities(assignments)
  const tagMap = React.useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag])),
    [tags],
  )

  const groups = React.useMemo(
    () =>
      buildGroups(
        assignments,
        groupBy,
        tagMap,
        entityLookup,
        search,
      ),
    [assignments, entityLookup, groupBy, search, tagMap],
  )

  if (groups.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
        {search.trim()
          ? 'No tag assignments match your search.'
          : 'No tag assignments yet. Assign tags from any record’s tag menu.'}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {groups.map((group) => {
        const GroupIcon =
          group.kind === 'entity' && group.entityType
            ? iconForTaggableType(group.entityType)
            : IconTag
        const groupColor =
          group.kind === 'tag'
            ? normalizeAppColor(group.tag?.color ?? undefined)
            : undefined

        return (
          <section key={group.key} className="space-y-2">
            <div className="flex items-center gap-2 px-0.5 text-sm text-muted-foreground">
              {group.kind === 'tag' ? (
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: groupColor }}
                />
              ) : (
                <GroupIcon className="size-3.5 shrink-0" stroke={1.75} />
              )}
              <h3 className="font-medium text-foreground">{group.label}</h3>
              <span className="text-xs tabular-nums">{group.items.length}</span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {group.items.map((assignment) => {
                const tag = tagMap.get(assignment.tag_id)
                const entity = entityLookup.get(
                  `${assignment.taggable_type}:${assignment.taggable_id}`,
                )
                const tagColor = normalizeAppColor(tag?.color ?? undefined)
                const EntityIcon = iconForTaggableType(assignment.taggable_type)
                const entityTypeLabel = typeLabel(assignment.taggable_type)
                const card = (
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-start gap-2.5 rounded-lg border border-border/60 bg-card px-3 py-2.5 text-left transition-colors hover:bg-muted/40',
                    )}
                    onClick={() => onViewEntity?.(assignment)}
                  >
                    <EntityIcon
                      className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                      stroke={1.75}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-sm font-medium">
                        {entity?.label ?? `Record #${assignment.taggable_id}`}
                      </p>
                      {groupBy === 'entity' ? (
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            aria-hidden
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: tagColor }}
                          />
                          <span className="truncate text-xs text-muted-foreground">
                            {tag?.name ?? `Tag #${assignment.tag_id}`}
                          </span>
                        </div>
                      ) : (
                        <p className="truncate text-xs text-muted-foreground">
                          {entityTypeLabel}
                        </p>
                      )}
                    </div>
                  </button>
                )

                return (
                  <TagAssignmentContextMenu
                    key={assignment.id}
                    assignment={assignment}
                    entityRecord={entity?.record ?? null}
                    onOpenPage={
                      onViewEntity
                        ? () => onViewEntity(assignment)
                        : undefined
                    }
                  >
                    {card}
                  </TagAssignmentContextMenu>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}