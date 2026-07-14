import { useQueries, useQuery } from '@tanstack/react-query'

import { relationLabel } from '@/form-builder/values'
import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import { sectionForTaggableType } from '@/lib/entity-record-route'
import { taggableTypes } from '@/relations'

export type BlobReferenceLookup = {
  blobLabel: string
  entityLabel: string
  entitySectionId: string | null
}

function entityKey(referenceType: string, referenceId: string): string {
  return `${referenceType}:${referenceId}`
}

export function useBlobReferenceLookups(rows: Record<string, unknown>[]) {
  const referenceTypes = [
    ...new Set(
      rows
        .map((row) => String(row.reference_type ?? '').trim())
        .filter(Boolean),
    ),
  ]

  const blobQuery = useQuery({
    queryKey: ['blob-reference-blobs'],
    queryFn: () => apiGet<Record<string, unknown>[]>('/api/v1/blobs'),
    staleTime: 30_000,
  })

  const entityQueries = useQueries({
    queries: referenceTypes.map((type) => {
      const config = taggableTypes.find((entry) => entry.value === type)
      return {
        queryKey: ['blob-reference-entities', type],
        queryFn: () =>
          apiGet<Record<string, unknown>[]>(config?.path ?? '/api/v1/tags'),
        enabled: Boolean(config?.path),
        staleTime: 30_000,
      }
    }),
  })

  const blobLookup = new Map<string, string>()
  for (const row of blobQuery.data ?? []) {
    const id = entityIdFrom(row.id)
    if (!id) {
      continue
    }
    blobLookup.set(
      id,
      relationLabel(row, ['original_filename']) || 'Untitled blob',
    )
  }

  const entityLookup = new Map<
    string,
    { label: string; sectionId: string | null }
  >()

  for (const type of referenceTypes) {
    const config = taggableTypes.find((entry) => entry.value === type)
    const query = entityQueries[referenceTypes.indexOf(type)]
    const sectionId = sectionForTaggableType(type)?.id ?? null

    for (const row of query?.data ?? []) {
      const id = entityIdFrom(row.id)
      if (!id || !config) {
        continue
      }
      entityLookup.set(entityKey(type, id), {
        label: relationLabel(row, config.labelFields),
        sectionId,
      })
    }
  }

  const lookup = new Map<string, BlobReferenceLookup>()

  for (const row of rows) {
    const id = entityIdFrom(row.id)
    const blobId = entityIdFrom(row.blob_id)
    const referenceType = String(row.reference_type ?? '').trim()
    const referenceId = entityIdFrom(row.reference_id)
    if (!id || !blobId || !referenceType || !referenceId) {
      continue
    }

    const entity = entityLookup.get(entityKey(referenceType, referenceId))

    lookup.set(id, {
      blobLabel: blobLookup.get(blobId) ?? `Blob #${blobId}`,
      entityLabel: entity?.label ?? `Record #${referenceId}`,
      entitySectionId:
        entity?.sectionId ?? sectionForTaggableType(referenceType)?.id ?? null,
    })
  }

  const isLoading =
    blobQuery.isLoading || entityQueries.some((query) => query.isLoading)

  return { lookup, isLoading }
}