import * as React from 'react'
import { IconDatabase, IconDownload } from '@tabler/icons-react'

import { useEntityDetail } from '@/hooks/use-entity-detail'
import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { blobDownloadUrl, formatBlobBytes } from '@/lib/blob-upload-api'
import { EntityPageShell } from '@/components/entity-page-shell'
import { EntityPropertiesList } from '@/components/entity-properties-list'
import { TagCell } from '@/components/tag-cell'
import { Button } from '@/components/ui/button'

import type { Section } from '@/sections'

type BlobDetailPageProps = {
  section: Section
  recordId: string
}

export function BlobDetailPage({ section, recordId }: BlobDetailPageProps) {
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
  const filename =
    typeof record?.original_filename === 'string'
      ? record.original_filename
      : recordId
  const sizeBytes =
    typeof record?.size_bytes === 'number' ? record.size_bytes : null
  const mimeType =
    typeof record?.mime_type === 'string' ? record.mime_type : null

  const subtitle = [mimeType, sizeBytes !== null ? formatBlobBytes(sizeBytes) : null]
    .filter(Boolean)
    .join(' · ')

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

  return (
    <EntityPageShell
      section={section}
      recordId={recordId}
      title={filename}
      subtitle={subtitle || undefined}
      icon={IconDatabase}
      isLoading={isLoading}
      error={error}
      headerExtra={
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button asChild variant="outline" size="sm">
            <a href={blobDownloadUrl(recordId)} download={filename}>
              <IconDownload className="size-4" />
              Download
            </a>
          </Button>
          {section.taggableType ? (
            <TagCell
              taggableType={section.taggableType}
              taggableId={recordId}
              assignments={recordAssignments}
              assignmentsLoading={assignmentsLoading}
            />
          ) : null}
        </div>
      }
    >
      {record && data ? (
        <EntityPropertiesList
          title="Details"
          fields={data.properties}
          record={record}
          forwardByField={forwardByField}
        />
      ) : null}
    </EntityPageShell>
  )
}