import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  IconCircleCheck,
  IconExternalLink,
  IconOctagon,
  IconServer,
  IconWorld,
} from '@tabler/icons-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  fetchBackgroundJob,
  isActiveJobStatus,
  jobLogsDownloadUrl,
} from '@/lib/background-jobs-api'
import { apiGet } from '@/lib/api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { findDeployApp } from '@/lib/deploy-apps'
import {
  deploymentAppUrl,
  deploymentDnsManagerRoute,
  parseDeploymentSummary,
} from '@/lib/deployment-api'
import { cn } from '@/lib/utils'

type DeploymentResultPageProps = {
  jobId: string
}

function ResultCard({
  title,
  children,
  className,
}: {
  title: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'space-y-3 rounded-xl border bg-card p-4 lg:p-5',
        className,
      )}
    >
      <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
      {children}
    </section>
  )
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{children}</span>
    </div>
  )
}

export function DeploymentResultPage({ jobId }: DeploymentResultPageProps) {
  const navigate = useNavigate()

  const jobQuery = useQuery({
    queryKey: ['background-job', jobId],
    queryFn: () => fetchBackgroundJob(jobId),
  })

  const job = jobQuery.data
  const summary = job ? parseDeploymentSummary(job.summary ?? undefined) : null

  const { data: dnsRecords = [] } = useQuery({
    queryKey: ['dns-records', 'server', summary?.server_id],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/dns-records?server_id=${summary!.server_id}`,
      ),
    enabled: Boolean(summary?.server_id),
    staleTime: 60_000,
  })

  const serviceContext = React.useMemo(() => {
    if (!job || !summary) {
      return undefined
    }
    const payloadAppDomain = job.payload?.app_domain
    const payloadDomainId = job.payload?.domain_id
    return {
      payloadAppDomain:
        typeof payloadAppDomain === 'string' ? payloadAppDomain : null,
      payloadDomainId:
        typeof payloadDomainId === 'string' ? payloadDomainId : null,
      dnsRecords,
    }
  }, [dnsRecords, job, summary])

  const dnsManagerRoute = summary
    ? deploymentDnsManagerRoute(summary, serviceContext)
    : null

  React.useEffect(() => {
    if (job && isActiveJobStatus(job.status)) {
      void navigate({
        to: '/deploy/jobs/$jobId',
        params: { jobId },
        replace: true,
      })
    }
  }, [job, jobId, navigate])

  if (jobQuery.isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 py-24 text-sm text-muted-foreground">
        Loading deployment…
      </div>
    )
  }

  if (jobQuery.isError || !job) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <h1 className="text-lg font-semibold">Deployment not found</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          {formatApiErrorMessage(jobQuery.error) ||
            'This job id does not exist or could not be loaded.'}
        </p>
        <Button asChild variant="outline">
          <Link to="/deploy">Back to Deploy</Link>
        </Button>
      </div>
    )
  }

  if (job.job_type !== 'deployment') {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <h1 className="text-lg font-semibold">Not a deployment job</h1>
        <Button asChild variant="outline">
          <Link to="/deploy">Back to Deploy</Link>
        </Button>
      </div>
    )
  }

  if (isActiveJobStatus(job.status)) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 py-24 text-sm text-muted-foreground">
        Redirecting to progress…
      </div>
    )
  }

  const app = summary ? findDeployApp(summary.app) : undefined
  const appUrl = summary ? deploymentAppUrl(summary) : null
  const succeeded = job.status === 'completed'

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <div className="shrink-0 border-b px-4 py-4 lg:px-6">
        <div className="space-y-1">
          <Link
            to="/deploy"
            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            ← Back to Deploy
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            {succeeded ? (
              <IconCircleCheck className="size-5 text-green-600 dark:text-green-500" />
            ) : (
              <IconOctagon className="size-5 text-destructive" />
            )}
            <h2 className="text-lg font-semibold tracking-tight">
              {succeeded ? 'Deployment complete' : 'Deployment failed'}
            </h2>
            {app ? (
              <Badge
                variant="outline"
                style={{
                  borderColor: `${app.color}44`,
                  backgroundColor: `${app.color}14`,
                  color: app.color,
                }}
              >
                {app.label}
              </Badge>
            ) : null}
          </div>
          {job.message ? (
            <p className="text-sm text-muted-foreground">{job.message}</p>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-4 lg:px-6">
        {succeeded && summary ? (
          <div className="mx-auto grid max-w-3xl gap-4">
            <ResultCard title="Application">
              <div className="space-y-2">
                <DetailRow label="App">{summary.app}</DetailRow>
                {appUrl ? (
                  <DetailRow label="URL">
                    <a
                      href={appUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      {appUrl.replace(/^https:\/\//, '')}
                      <IconExternalLink className="size-3.5" />
                    </a>
                  </DetailRow>
                ) : null}
              </div>
              {appUrl ? (
                <Button asChild className="w-full gap-1.5 sm:w-auto">
                  <a href={appUrl} target="_blank" rel="noreferrer">
                    <IconExternalLink className="size-4" />
                    Open {app?.label ?? summary.app}
                  </a>
                </Button>
              ) : null}
            </ResultCard>

            <ResultCard title="Server">
              <div className="space-y-2">
                <DetailRow label="Name">{summary.server_label}</DetailRow>
                {summary.ipv4 ? (
                  <DetailRow label="IPv4">
                    <span className="font-mono text-xs">{summary.ipv4}</span>
                  </DetailRow>
                ) : null}
              </div>
              <Button asChild variant="outline" className="gap-1.5">
                <Link
                  to="/$sectionId/$recordId"
                  params={{
                    sectionId: 'servers',
                    recordId: summary.server_id,
                  }}
                >
                  <IconServer className="size-4" />
                  Open server record
                </Link>
              </Button>
            </ResultCard>

            {summary.app_domain ? (
              <ResultCard title="Domain & TLS">
                <div className="space-y-2">
                  <DetailRow label="Hostname">
                    <span className="font-mono text-xs">{summary.app_domain}</span>
                  </DetailRow>
                  <DetailRow label="DNS A record">
                    {summary.dns_record_created ? 'Created' : 'Already existed'}
                  </DetailRow>
                </div>
                {dnsManagerRoute ? (
                  <Button asChild variant="outline" className="gap-1.5">
                    <Link {...dnsManagerRoute}>
                      <IconWorld className="size-4" />
                      DNS Manager
                    </Link>
                  </Button>
                ) : null}
              </ResultCard>
            ) : (
              <ResultCard title="TLS">
                <p className="text-sm text-muted-foreground">
                  Installed with IP-based Let&apos;s Encrypt certificate on{' '}
                  {summary.ipv4 ?? 'the server'}.
                </p>
              </ResultCard>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-lg space-y-4 text-center">
            <p className="text-sm text-muted-foreground">
              {job.message || 'The deployment did not complete successfully.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button asChild variant="outline">
                <Link to="/deploy/jobs/$jobId" params={{ jobId }}>
                  View logs
                </Link>
              </Button>
              {app ? (
                <Button
                  asChild
                  style={{ backgroundColor: app.color }}
                  className="hover:opacity-90"
                >
                  <Link to="/deploy/$appId" params={{ appId: app.id }}>
                    Try again
                  </Link>
                </Button>
              ) : (
                <Button asChild>
                  <Link to="/deploy">Back to Deploy</Link>
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t bg-background px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/deploy/jobs/$jobId" params={{ jobId }}>
                View logs
              </Link>
            </Button>
            {job.has_log_archive ? (
              <Button asChild variant="ghost" size="sm">
                <a href={jobLogsDownloadUrl(job.id)} download>
                  Download logs
                </a>
              </Button>
            ) : null}
          </div>
          {app ? (
            <Button
              asChild
              size="sm"
              className="hover:opacity-90"
              style={{ backgroundColor: app.color }}
            >
              <Link to="/deploy/$appId" params={{ appId: app.id }}>
                Deploy another
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}