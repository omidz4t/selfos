import {
  formatCellValue,
  recordTitle,
  relationConfigForField,
  relationLabel,
} from '@/form-builder/values'
import { BlobDownloadLink } from '@/components/blob-download-link'
import { EntityRelationPropertyLink } from '@/components/entity-relation-property-link'
import { MetadataViewer } from '@/components/metadata-viewer'
import { SecretValue } from '@/components/secret-value'
import { Badge } from '@/components/ui/badge'
import { isSensitiveField } from '@/lib/sensitive-fields'
import { OsBrandIcon } from '@/lib/os-brand-icon'
import { serverStatusLabel, serverStatusVariant } from '@/lib/server-status'
import {
  resolveExplorerAddressUrl,
  resolveExplorerTxUrl,
} from '@/lib/wallet-explorers'

export function EntityPropertyValue({
  field,
  value,
  forwardSectionId,
  forwardRecordId,
  forwardRecord,
  record,
}: {
  field: string
  value: unknown
  forwardSectionId?: string
  forwardRecordId?: string
  forwardRecord?: Record<string, unknown> | null
  record?: Record<string, unknown> | null
}) {
  if (field === 'blob_id' && forwardRecordId) {
    const label = forwardRecord
      ? relationLabel(forwardRecord, ['original_filename'])
      : forwardRecordId
    const filename =
      typeof forwardRecord?.original_filename === 'string'
        ? forwardRecord.original_filename
        : undefined

    return (
      <BlobDownloadLink blobId={forwardRecordId} filename={filename}>
        {label}
      </BlobDownloadLink>
    )
  }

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

  if (field === 'status' && value !== null && value !== undefined && value !== '') {
    const status = String(value)
    return (
      <Badge variant={serverStatusVariant(status)} className="font-medium">
        {serverStatusLabel(status)}
      </Badge>
    )
  }

  if (
    (field === 'ipv4' || field === 'ipv6') &&
    value !== null &&
    value !== undefined &&
    value !== ''
  ) {
    return (
      <span className="font-mono text-sm font-medium">
        {formatCellValue(field, value)}
      </span>
    )
  }

  if (field === 'os_name' && value !== null && value !== undefined && value !== '') {
    const osName = String(value)
    return (
      <span className="inline-flex items-center gap-1.5 font-medium">
        <OsBrandIcon osName={osName} />
        {formatCellValue(field, value)}
      </span>
    )
  }

  if (
    (field === 'metadata' ||
      field === 'extracted_data' ||
      field === 'raw_json') &&
    value !== null &&
    value !== undefined &&
    value !== ''
  ) {
    return (
      <MetadataViewer
        value={value}
        title={
          field === 'extracted_data'
            ? 'Extracted data'
            : field === 'raw_json'
              ? 'Raw JSON'
              : 'Metadata'
        }
        variant="inline"
      />
    )
  }

  if (field === 'color' && typeof value === 'string' && value.trim()) {
    return (
      <span className="inline-flex items-center gap-2">
        <span
          aria-hidden
          className="size-3 rounded-full border border-border/60"
          style={{ backgroundColor: value }}
        />
        <span className="font-medium">{value}</span>
      </span>
    )
  }

  if (isSensitiveField(field)) {
    return <SecretValue value={value} />
  }

  if (field === 'explorer_url') {
    const stored = typeof value === 'string' ? value : ''
    const network =
      typeof record?.network === 'string' ? record.network : undefined
    const address =
      typeof record?.address === 'string' ? record.address : undefined
    const txHash =
      typeof record?.tx_hash === 'string' ? record.tx_hash : undefined
    const url =
      resolveExplorerAddressUrl(network, address, stored) ??
      resolveExplorerTxUrl(network, txHash, stored)
    if (url) {
      return (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="break-all font-medium text-primary hover:underline"
        >
          {stored.trim() || url}
        </a>
      )
    }
  }

  if (value === null || value === undefined || value === '') {
    return <span className="text-muted-foreground">—</span>
  }

  if (
    typeof value === 'string' &&
    (value.startsWith('http://') || value.startsWith('https://'))
  ) {
    return (
      <a
        href={value}
        target="_blank"
        rel="noreferrer"
        className="break-all font-medium text-primary hover:underline"
      >
        {value}
      </a>
    )
  }

  return <span className="font-medium">{formatCellValue(field, value)}</span>
}