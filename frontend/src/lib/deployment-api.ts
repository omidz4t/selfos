import { apiGet, apiPost } from '@/lib/api'

import { isServerUnavailable } from '@/lib/server-status'
import type { ServerDnsDeleteCandidate } from '@/lib/server-delete-dns-api'
import {
  fetchBackgroundJobs,
  isActiveJobStatus,
  type BackgroundJob,
} from '@/lib/background-jobs-api'
import { findDeployApp, type DeployAppOption } from '@/lib/deploy-apps'
import type { RelayDeployConfig } from '@/lib/relay-deploy-config'

export type DeployAppId = 'madmail' | 'bedrud' | 'relay'

export type DeploymentJobStatus = 'pending' | 'running' | 'completed' | 'failed'

export type DeploymentJobSummary = {
  app: string
  server_id: string
  server_label: string
  ipv4?: string | null
  app_domain?: string | null
  dns_record_created: boolean
}

export type DeploymentJob = {
  id: string
  status: DeploymentJobStatus
  message?: string | null
  summary?: DeploymentJobSummary | null
  started_at: string
  finished_at?: string | null
}

export type StartDeploymentInput = {
  app: DeployAppId
  linode_account_id: string
  region: string
  instance_type: string
  label: string
  image: string
  root_pass: string
  authorized_ssh_key_ids: number[]
  tags: string[]
  use_domain: boolean
  domain_id?: string
  dns_host?: string
  app_domain?: string
  acme_email: string
  lang?: string
  /** GitHub release tag for Bedrud (e.g. nightly-20260711). */
  bedrud_version?: string
  relay_config?: RelayDeployConfig
}

export type StartDeploymentResponse = {
  job_id: string
  status: string
}

export type BedrudRelease = {
  tag: string
  name: string
  prerelease: boolean
  published_at?: string | null
  has_amd64: boolean
  has_arm64: boolean
  /** GitHub download count for server linux tarballs (amd64 + arm64). */
  download_count: number
}

export type BedrudReleasesResponse = {
  releases: BedrudRelease[]
}

export function startDeployment(input: StartDeploymentInput) {
  return apiPost<StartDeploymentResponse>('/api/v1/deployments', input)
}

export function fetchBedrudReleases() {
  return apiGet<BedrudReleasesResponse>('/api/v1/deployments/bedrud-releases')
}

export function fetchDeploymentJob(jobId: string) {
  return apiGet<DeploymentJob>(`/api/v1/deployment-jobs/${jobId}`)
}

export type DeleteDeploymentResponse = {
  job_id: string
  server_id: string
  dns: {
    deleted_count: number
    cloudflare_deleted_count: number
    failures: { dns_record_id: string; message: string }[]
  }
  server: {
    server_id: string
    action: 'removed' | 'marked_deleted'
    status: string
    still_deleting: boolean
  }
}

export function deleteDeployment(
  jobId: string,
  dnsRecordIds: string[] = [],
) {
  return apiPost<DeleteDeploymentResponse>(
    `/api/v1/deployment-jobs/${jobId}/delete`,
    { dns_record_ids: dnsRecordIds },
  )
}

export type ShutdownDeploymentResponse = {
  job_id: string
  server: {
    server_id: string
    status: string
    linode_instance_id: string
  }
}

export function shutdownDeployment(jobId: string) {
  return apiPost<ShutdownDeploymentResponse>(
    `/api/v1/deployment-jobs/${jobId}/shutdown`,
    {},
  )
}

export function fetchDeploymentDeleteDnsPreview(jobId: string) {
  return apiGet<ServerDnsDeleteCandidate[]>(
    `/api/v1/deployment-jobs/${jobId}/delete-dns-preview`,
  )
}

export function parseDeploymentSummary(
  summary: Record<string, unknown> | null | undefined,
): DeploymentJobSummary | null {
  if (!summary) {
    return null
  }

  const app = summary.app
  const serverId = summary.server_id
  const serverLabel = summary.server_label

  if (
    typeof app !== 'string' ||
    typeof serverId !== 'string' ||
    typeof serverLabel !== 'string'
  ) {
    return null
  }

  return {
    app,
    server_id: serverId,
    server_label: serverLabel,
    ipv4: typeof summary.ipv4 === 'string' ? summary.ipv4 : null,
    app_domain:
      typeof summary.app_domain === 'string' ? summary.app_domain : null,
    dns_record_created: summary.dns_record_created === true,
  }
}

export type DeploymentServiceContext = {
  payloadAppDomain?: string | null
  payloadDomainId?: string | null
  dnsRecords?: Record<string, unknown>[]
}

export type DeployedService = {
  jobId: string
  summary: DeploymentJobSummary
  app?: DeployAppOption
  domain: string | null
  url: string | null
  finishedAt: string
}

/** Label for servers that host Deploy → Services app instances. */
export const MANAGED_SERVICES_SERVER_LABEL = 'Managed services server'

/** True when the hosting server is off or gone — deployment cleanup is recommended. */
export function isManagedServiceDeleteCandidate(
  serverStatus: string | null | undefined,
  options?: { serverMissing?: boolean },
): boolean {
  if (options?.serverMissing) {
    return true
  }
  if (!serverStatus?.trim()) {
    return false
  }
  return isServerUnavailable(serverStatus)
}

export function deployedServicesForServer(
  serverId: string,
  services: DeployedService[],
): DeployedService[] {
  const normalizedId = serverId.trim()
  if (!normalizedId) {
    return []
  }
  return services.filter(
    (service) => service.summary.server_id.trim() === normalizedId,
  )
}

function isIpv4Address(value: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(value)
}

function dnsRecordHostname(record: Record<string, unknown>): string | null {
  const fullHostname = String(record.full_hostname ?? '').trim()
  if (fullHostname && !isIpv4Address(fullHostname)) {
    return fullHostname
  }
  return null
}

export function dnsRecordsForDeployment(
  records: Record<string, unknown>[],
  summary: DeploymentJobSummary,
): Record<string, unknown>[] {
  const ipv4 = summary.ipv4?.trim()
  return records.filter((record) => {
    const serverId = String(record.server_id ?? '')
    const value = String(record.value ?? '').trim()
    return (
      (summary.server_id && serverId === summary.server_id) ||
      (ipv4 !== undefined && ipv4 !== '' && value === ipv4)
    )
  })
}

export function resolveDeploymentDomain(
  summary: DeploymentJobSummary,
  context?: DeploymentServiceContext,
): string | null {
  const fromSummary = summary.app_domain?.trim()
  if (fromSummary) {
    return fromSummary
  }

  const fromPayload = context?.payloadAppDomain?.trim()
  if (fromPayload) {
    return fromPayload
  }

  const relatedRecords = context?.dnsRecords
    ? dnsRecordsForDeployment(context.dnsRecords, summary)
    : []

  for (const record of relatedRecords) {
    const recordType = String(record.record_type ?? '').toUpperCase()
    if (recordType && recordType !== 'A' && recordType !== 'AAAA') {
      continue
    }

    const hostname = dnsRecordHostname(record)
    if (hostname) {
      return hostname
    }
  }

  return null
}

function dnsRecordDomainId(record: Record<string, unknown>): string | null {
  const domainId = String(record.domain_id ?? '').trim()
  return domainId.length > 0 ? domainId : null
}

export function resolveDeploymentDomainId(
  summary: DeploymentJobSummary,
  context?: DeploymentServiceContext,
): string | null {
  const fromPayload = context?.payloadDomainId?.trim()
  if (fromPayload) {
    return fromPayload
  }

  const relatedRecords = context?.dnsRecords
    ? dnsRecordsForDeployment(context.dnsRecords, summary)
    : []

  for (const record of relatedRecords) {
    const domainId = dnsRecordDomainId(record)
    if (domainId) {
      return domainId
    }
  }

  return null
}

export type DeploymentDnsManagerRoute =
  | {
      to: '/domains/dns-manager/$domainId'
      params: { domainId: string }
    }
  | { to: '/domains/dns-manager' }

export function deploymentDnsManagerRoute(
  summary: DeploymentJobSummary,
  context?: DeploymentServiceContext,
): DeploymentDnsManagerRoute {
  const domainId = resolveDeploymentDomainId(summary, context)
  if (domainId) {
    return {
      to: '/domains/dns-manager/$domainId',
      params: { domainId },
    }
  }
  return { to: '/domains/dns-manager' }
}

export function deploymentServiceUrl(
  summary: DeploymentJobSummary,
  context?: DeploymentServiceContext,
): string | null {
  const domain = resolveDeploymentDomain(summary, context)
  if (domain) {
    return `https://${domain}`
  }
  if (summary.ipv4) {
    return `https://${summary.ipv4}`
  }
  return null
}

export function deploymentAppId(job: BackgroundJob): string | null {
  const fromSummary = job.summary?.app
  if (typeof fromSummary === 'string' && fromSummary.trim()) {
    return fromSummary.trim().toLowerCase()
  }
  const fromPayload = job.payload?.app
  if (typeof fromPayload === 'string' && fromPayload.trim()) {
    return fromPayload.trim().toLowerCase()
  }
  return null
}

export async function fetchDeploymentJobs(limit = 100): Promise<BackgroundJob[]> {
  const { jobs } = await fetchBackgroundJobs(limit)
  return jobs.filter((job) => job.job_type === 'deployment')
}

export async function fetchDeployedServices(
  limit = 100,
): Promise<DeployedService[]> {
  const [jobs, dnsRecords] = await Promise.all([
    fetchDeploymentJobs(limit),
    apiGet<Record<string, unknown>[]>('/api/v1/dns-records'),
  ])

  return jobs.flatMap((job) => {
    if (job.status !== 'completed') {
      return []
    }

    const summary = parseDeploymentSummary(job.summary ?? undefined)
    if (!summary) {
      return []
    }

    const payloadAppDomain = job.payload?.app_domain
    const context: DeploymentServiceContext = {
      payloadAppDomain:
        typeof payloadAppDomain === 'string' ? payloadAppDomain : null,
      dnsRecords,
    }
    const domain = resolveDeploymentDomain(summary, context)
    const appId = deploymentAppId(job)
    return [
      {
        jobId: job.id,
        summary,
        app: appId ? findDeployApp(appId) : undefined,
        domain,
        url: deploymentServiceUrl(summary, context),
        finishedAt: job.finished_at ?? job.updated_at,
      },
    ]
  })
}

export function deploymentServiceRoute(jobId: string) {
  return {
    to: '/deploy/services/$jobId' as const,
    params: { jobId },
  }
}

export function deploymentJobRoute(job: BackgroundJob) {
  if (isActiveJobStatus(job.status)) {
    return {
      to: '/deploy/jobs/$jobId' as const,
      params: { jobId: job.id },
    }
  }
  if (job.status === 'completed' && parseDeploymentSummary(job.summary ?? undefined)) {
    return deploymentServiceRoute(job.id)
  }
  return {
    to: '/deploy/jobs/$jobId/result' as const,
    params: { jobId: job.id },
  }
}

export function deploymentTargetLabel(job: BackgroundJob): string | null {
  const summary = parseDeploymentSummary(job.summary ?? undefined)
  if (!summary) {
    return null
  }

  const payloadAppDomain = job.payload?.app_domain
  const domain = resolveDeploymentDomain(summary, {
    payloadAppDomain:
      typeof payloadAppDomain === 'string' ? payloadAppDomain : null,
  })
  if (domain) {
    return domain
  }
  if (summary.ipv4) {
    return summary.ipv4
  }

  const payloadLabel = job.payload?.label
  if (typeof payloadLabel === 'string' && payloadLabel.trim()) {
    return payloadLabel.trim()
  }
  return null
}

export function deploymentAppUrl(
  summary: DeploymentJobSummary,
  context?: DeploymentServiceContext,
): string | null {
  return deploymentServiceUrl(summary, context)
}