import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { useArvanDnsDomains } from '@/hooks/use-arvan-dns'
import { useCloudflareDnsDomains } from '@/hooks/use-cloudflare-dns'
import { useArvanManagerAccounts } from '@/hooks/use-arvan-manager'
import { useLinodeManagerAccounts } from '@/hooks/use-linode-manager'
import { usePorkbunDnsDomains } from '@/hooks/use-porkbun-dns'
import { mergeDnsManagerDomains } from '@/lib/dns-manager-domain'
import { buildBreadcrumbs, type AppBreadcrumb } from '@/lib/breadcrumbs'
import {
  fetchBackgroundJob,
  type BackgroundJob,
} from '@/lib/background-jobs-api'
import { parseDeploymentSummary } from '@/lib/deployment-api'
import { recordTitle } from '@/form-builder/values'
import { useEntityRecord } from '@/hooks/use-entity-detail'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

type SiteBreadcrumbProps = {
  pathname: string
}

function LinodeAccountBreadcrumbPage({
  accountId,
  fallbackLabel,
}: {
  accountId: string
  fallbackLabel: string
}) {
  const { data: accounts = [] } = useLinodeManagerAccounts()
  const account = accounts.find((entry) => entry.id === accountId)
  const label = account?.account_email ?? fallbackLabel

  return (
    <BreadcrumbPage className="truncate font-medium">{label}</BreadcrumbPage>
  )
}

function ArvanAccountBreadcrumbPage({
  accountId,
  fallbackLabel,
}: {
  accountId: string
  fallbackLabel: string
}) {
  const { data: accounts = [] } = useArvanManagerAccounts()
  const account = accounts.find((entry) => entry.id === accountId)
  const label = account?.account_email ?? fallbackLabel

  return (
    <BreadcrumbPage className="truncate font-medium">{label}</BreadcrumbPage>
  )
}

function DnsDomainBreadcrumbPage({
  domainId,
  fallbackLabel,
}: {
  domainId: string
  fallbackLabel: string
}) {
  const { data: cloudflareDomains = [] } = useCloudflareDnsDomains()
  const { data: porkbunDomains = [] } = usePorkbunDnsDomains()
  const { data: arvanDomains = [] } = useArvanDnsDomains()
  const domains = React.useMemo(
    () => mergeDnsManagerDomains(cloudflareDomains, porkbunDomains, arvanDomains),
    [cloudflareDomains, porkbunDomains, arvanDomains],
  )
  const domain = domains.find((entry) => entry.id === domainId)
  const label = domain?.name ?? fallbackLabel

  return (
    <BreadcrumbPage className="truncate font-medium">{label}</BreadcrumbPage>
  )
}

function DeployServiceBreadcrumbPage({
  jobId,
  fallbackLabel,
}: {
  jobId: string
  fallbackLabel: string
}) {
  const { data: job } = useQuery({
    queryKey: ['background-job', jobId],
    queryFn: () => fetchBackgroundJob(jobId),
    staleTime: 60_000,
  })

  const label = deployServiceBreadcrumbLabel(job) ?? fallbackLabel

  return (
    <BreadcrumbPage className="truncate font-medium">{label}</BreadcrumbPage>
  )
}

function deployServiceBreadcrumbLabel(job: BackgroundJob | undefined) {
  const summary = parseDeploymentSummary(job?.summary ?? undefined)
  if (!summary) {
    return null
  }
  if (summary.server_label.trim()) {
    return summary.server_label
  }
  if (summary.app_domain) {
    return summary.app_domain
  }
  if (summary.ipv4) {
    return summary.ipv4
  }
  return null
}

function EntityBreadcrumbPage({
  sectionId,
  recordId,
  fallbackLabel,
}: {
  sectionId: string
  recordId: string
  fallbackLabel: string
}) {
  const { data: record } = useEntityRecord(sectionId, recordId)
  const label = record ? recordTitle(record) : fallbackLabel

  return (
    <BreadcrumbPage className="truncate font-medium">{label}</BreadcrumbPage>
  )
}

function BreadcrumbCrumb({
  crumb,
  isLast,
}: {
  crumb: AppBreadcrumb
  isLast: boolean
}) {
  if (crumb.kind === 'dns-domain') {
    return (
      <DnsDomainBreadcrumbPage
        domainId={crumb.domainId}
        fallbackLabel={crumb.fallbackLabel}
      />
    )
  }

  if (crumb.kind === 'linode-account') {
    return (
      <LinodeAccountBreadcrumbPage
        accountId={crumb.accountId}
        fallbackLabel={crumb.fallbackLabel}
      />
    )
  }

  if (crumb.kind === 'arvan-account') {
    return (
      <ArvanAccountBreadcrumbPage
        accountId={crumb.accountId}
        fallbackLabel={crumb.fallbackLabel}
      />
    )
  }

  if (crumb.kind === 'deploy-service') {
    if (!isLast) {
      return (
        <BreadcrumbLink asChild>
          <Link
            to="/deploy/services/$jobId"
            params={{ jobId: crumb.jobId }}
            className="truncate"
          >
            {crumb.fallbackLabel}
          </Link>
        </BreadcrumbLink>
      )
    }

    return (
      <DeployServiceBreadcrumbPage
        jobId={crumb.jobId}
        fallbackLabel={crumb.fallbackLabel}
      />
    )
  }

  if (crumb.kind === 'entity-page') {
    if (!isLast) {
      return (
        <BreadcrumbLink asChild>
          <Link
            to="/$sectionId/$recordId"
            params={{
              sectionId: crumb.sectionId,
              recordId: crumb.recordId,
            }}
            className="truncate"
          >
            {crumb.fallbackLabel}
          </Link>
        </BreadcrumbLink>
      )
    }

    return (
      <EntityBreadcrumbPage
        sectionId={crumb.sectionId}
        recordId={crumb.recordId}
        fallbackLabel={crumb.fallbackLabel}
      />
    )
  }

  if (crumb.kind === 'page') {
    return (
      <BreadcrumbPage className="truncate font-medium">
        {crumb.label}
      </BreadcrumbPage>
    )
  }

  if (isLast) {
    return (
      <BreadcrumbPage className="truncate font-medium">
        {breadcrumbLabel(crumb)}
      </BreadcrumbPage>
    )
  }

  if (crumb.kind === 'link' && crumb.to === '/') {
    return (
      <BreadcrumbLink asChild>
        <Link to="/" className="truncate">
          {crumb.label}
        </Link>
      </BreadcrumbLink>
    )
  }

  if (crumb.kind === 'link' && crumb.to === '/ssh') {
    return (
      <BreadcrumbLink asChild>
        <Link to="/ssh" className="truncate">
          {crumb.label}
        </Link>
      </BreadcrumbLink>
    )
  }

  if (crumb.kind === 'link' && crumb.to === '/deploy') {
    return (
      <BreadcrumbLink asChild>
        <Link to="/deploy" className="truncate">
          {crumb.label}
        </Link>
      </BreadcrumbLink>
    )
  }

  if (crumb.kind === 'link' && crumb.to === '/deploy/services') {
    return (
      <BreadcrumbLink asChild>
        <Link to="/deploy/services" className="truncate">
          {crumb.label}
        </Link>
      </BreadcrumbLink>
    )
  }

  if (crumb.kind === 'link' && crumb.to === '/$sectionId') {
    return (
      <BreadcrumbLink asChild>
        <Link
          to="/$sectionId"
          params={{ sectionId: crumb.sectionId }}
          className="truncate"
        >
          {crumb.label}
        </Link>
      </BreadcrumbLink>
    )
  }

  if (crumb.kind === 'link' && crumb.to === '/groups/$groupId') {
    return (
      <BreadcrumbLink asChild>
        <Link
          to="/groups/$groupId"
          params={{ groupId: crumb.groupId }}
          className="truncate"
        >
          {crumb.label}
        </Link>
      </BreadcrumbLink>
    )
  }

  return (
    <BreadcrumbPage className="truncate font-medium">
      {breadcrumbLabel(crumb)}
    </BreadcrumbPage>
  )
}

function breadcrumbLabel(crumb: AppBreadcrumb): string {
  if (crumb.kind === 'page' || crumb.kind === 'link') {
    return crumb.label
  }
  if (
    crumb.kind === 'entity-page' ||
    crumb.kind === 'dns-domain' ||
    crumb.kind === 'linode-account' ||
    crumb.kind === 'arvan-account' ||
    crumb.kind === 'deploy-service'
  ) {
    return crumb.fallbackLabel
  }
  return 'Page'
}

function crumbKey(crumb: AppBreadcrumb, index: number): string {
  if (crumb.kind === 'entity-page') {
    return `entity:${crumb.sectionId}:${crumb.recordId}`
  }
  if (crumb.kind === 'page') {
    return `page:${crumb.label}:${index}`
  }
  if (crumb.kind === 'dns-domain') {
    return `dns-domain:${crumb.domainId}`
  }
  if (crumb.kind === 'linode-account') {
    return `linode-account:${crumb.accountId}`
  }
  if (crumb.kind === 'arvan-account') {
    return `arvan-account:${crumb.accountId}`
  }
  if (crumb.kind === 'deploy-service') {
    return `deploy-service:${crumb.jobId}`
  }
  if (crumb.kind === 'link') {
    return `link:${crumb.to}:${crumb.label}:${index}`
  }
  return `crumb:${index}`
}

export function SiteBreadcrumb({ pathname }: SiteBreadcrumbProps) {
  const crumbs = buildBreadcrumbs(pathname)

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList>
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1

          return (
            <React.Fragment key={crumbKey(crumb, index)}>
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbCrumb crumb={crumb} isLast={isLast} />
              </BreadcrumbItem>
              {!isLast ? <BreadcrumbSeparator /> : null}
            </React.Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}