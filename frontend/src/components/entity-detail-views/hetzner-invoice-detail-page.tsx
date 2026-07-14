import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { IconReceipt } from '@tabler/icons-react'

import { relationLabel } from '@/form-builder/values'
import { useEntityDetail } from '@/hooks/use-entity-detail'
import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { BlobDownloadLink } from '@/components/blob-download-link'
import { EntityPageShell } from '@/components/entity-page-shell'
import { EntityPropertiesList } from '@/components/entity-properties-list'
import { EntityPropertyValue } from '@/components/entity-property-value'
import { HetznerInvoiceLineItems } from '@/components/hetzner-invoice-line-items'
import { TagCell } from '@/components/tag-cell'
import { Badge } from '@/components/ui/badge'

import type { Section } from '@/sections'

type HetznerInvoiceDetailPageProps = {
  section: Section
  recordId: string
}

function formatMoney(
  amount: unknown,
  currency: unknown,
): string | undefined {
  if (typeof amount !== 'number' || Number.isNaN(amount)) {
    return undefined
  }
  const code = typeof currency === 'string' && currency.trim() ? currency : 'EUR'
  return `${amount.toFixed(2)} ${code}`
}

export function HetznerInvoiceDetailPage({
  section,
  recordId,
}: HetznerInvoiceDetailPageProps) {
  const queryClient = useQueryClient()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)

  const refreshRelations = React.useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ['entity-detail', section.id, recordId],
    })
    queryClient.invalidateQueries({
      queryKey: ['hetzner-invoice-items', recordId],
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
  const invoiceNumber =
    typeof record?.invoice_number === 'string'
      ? record.invoice_number
      : recordId

  const subtitle = React.useMemo(() => {
    if (!record) {
      return undefined
    }
    const parts: string[] = []
    const invoiceDate = String(record.invoice_date ?? '').trim()
    const total = formatMoney(record.total_incl_vat, record.currency)
    if (invoiceDate) {
      parts.push(invoiceDate)
    }
    if (total) {
      parts.push(total)
    }
    return parts.length > 0 ? parts.join(' · ') : undefined
  }, [record])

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

  const blobRelation = forwardByField.get('blob_id')
  const hetznerAccountId =
    typeof record?.hetzner_account_id === 'string'
      ? record.hetzner_account_id
      : ''
  const currency =
    typeof record?.currency === 'string' && record.currency.trim()
      ? record.currency
      : 'EUR'

  return (
    <EntityPageShell
      section={section}
      recordId={recordId}
      title={invoiceNumber}
      subtitle={subtitle}
      icon={IconReceipt}
      isLoading={isLoading}
      error={error}
      headerExtra={
        record ? (
          <div className="flex flex-wrap items-center gap-2">
            {record.status ? (
              <Badge variant="outline">{String(record.status)}</Badge>
            ) : null}
            {blobRelation?.recordId ? (
              <BlobDownloadLink
                blobId={blobRelation.recordId}
                filename={
                  typeof blobRelation.record?.original_filename === 'string'
                    ? blobRelation.record.original_filename
                    : typeof record.source_filename === 'string'
                      ? record.source_filename
                      : undefined
                }
              >
                {blobRelation.record
                  ? relationLabel(blobRelation.record, ['original_filename'])
                  : 'Download PDF'}
              </BlobDownloadLink>
            ) : null}
          </div>
        ) : null
      }
    >
      {record && data ? (
        <>
          {hetznerAccountId ? (
            <HetznerInvoiceLineItems
              invoiceId={recordId}
              hetznerAccountId={hetznerAccountId}
              currency={currency}
              invoiceNumber={invoiceNumber}
              onUpdated={refreshRelations}
            />
          ) : null}

          <EntityPropertiesList
            fields={data.properties}
            record={record}
            forwardByField={forwardByField}
            skipInView={['extracted_data']}
            renderValue={({
              field,
              value,
              forwardSectionId,
              forwardRecordId,
              forwardRecord,
            }) => {
              if (field === 'blob_id' && forwardRecordId) {
                const label = forwardRecord
                  ? relationLabel(forwardRecord, ['original_filename'])
                  : forwardRecordId
                const filename =
                  typeof forwardRecord?.original_filename === 'string'
                    ? forwardRecord.original_filename
                    : typeof record.source_filename === 'string'
                      ? record.source_filename
                      : undefined

                return (
                  <BlobDownloadLink
                    blobId={forwardRecordId}
                    filename={filename}
                  >
                    {label}
                  </BlobDownloadLink>
                )
              }

              if (field === 'status' && value) {
                return <Badge variant="outline">{String(value)}</Badge>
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
        </>
      ) : null}
    </EntityPageShell>
  )
}