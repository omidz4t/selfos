import * as React from 'react'

import { BlobDetailPage } from '@/components/entity-detail-views/blob-detail-page'
import { CloudflareAccountDetailPage } from '@/components/entity-detail-views/cloudflare-account-detail-page'
import { PorkbunAccountDetailPage } from '@/components/entity-detail-views/porkbun-account-detail-page'
import { HetznerAccountDetailPage } from '@/components/entity-detail-views/hetzner-account-detail-page'
import { HetznerInvoiceDetailPage } from '@/components/entity-detail-views/hetzner-invoice-detail-page'
import { LinodeAccountDetailPage } from '@/components/entity-detail-views/linode-account-detail-page'
import { AzureAccountDetailPage } from '@/components/entity-detail-views/azure-account-detail-page'
import { ArvanAccountDetailPage } from '@/components/entity-detail-views/arvan-account-detail-page'
import { OvhAccountDetailPage } from '@/components/entity-detail-views/ovh-account-detail-page'
import { ExchangeRateDetailPage } from '@/components/entity-detail-views/exchange-rate-detail-page'
import { DomainActivityDetailPage } from '@/components/entity-detail-views/domain-activity-detail-page'
import { DomainDetailPage } from '@/components/entity-detail-views/domain-detail-page'
import { ServerActivityDetailPage } from '@/components/entity-detail-views/server-activity-detail-page'
import { EntityDetailPage } from '@/components/entity-detail-page'
import { useEntityRecord } from '@/hooks/use-entity-detail'
import { useEntityEditRegistration } from '@/hooks/use-entity-edit-mode'
import type { Section } from '@/sections'

type EntityDetailViewProps = {
  section: Section
  recordId: string
}

function EntityDetailEditScope({
  section,
  recordId,
  children,
}: EntityDetailViewProps & {
  children: React.ReactNode
}) {
  const { data: record } = useEntityRecord(section.id, recordId)
  useEntityEditRegistration(section, recordId, record)
  return <>{children}</>
}

export function EntityDetailView({ section, recordId }: EntityDetailViewProps) {
  let page: React.ReactNode

  if (section.id === 'cloudflare-accounts') {
    page = <CloudflareAccountDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'porkbun-accounts') {
    page = <PorkbunAccountDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'linode-accounts') {
    page = <LinodeAccountDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'hetzner-accounts') {
    page = <HetznerAccountDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'ovh-accounts') {
    page = <OvhAccountDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'arvan-accounts') {
    page = <ArvanAccountDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'azure-accounts') {
    page = <AzureAccountDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'hetzner-invoices') {
    page = <HetznerInvoiceDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'exchange-rates') {
    page = <ExchangeRateDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'domains') {
    page = <DomainDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'domain-activities') {
    page = <DomainActivityDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'server-activities') {
    page = <ServerActivityDetailPage section={section} recordId={recordId} />
  } else if (section.id === 'blobs') {
    page = <BlobDetailPage section={section} recordId={recordId} />
  } else {
    page = <EntityDetailPage section={section} recordId={recordId} />
  }

  return (
    <EntityDetailEditScope section={section} recordId={recordId}>
      {page}
    </EntityDetailEditScope>
  )
}