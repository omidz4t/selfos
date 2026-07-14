import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  IconCircleCheck,
  IconLoader2,
  IconOctagon,
} from '@tabler/icons-react'

import { JobLogViewer } from '@/components/job-log-viewer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  fetchBackgroundJob,
  isActiveJobStatus,
  isTerminalJobStatus,
  type BackgroundJob,
} from '@/lib/background-jobs-api'
import { findDeployApp } from '@/lib/deploy-apps'
import { formatApiErrorMessage } from '@/lib/api-error-message'
type DeploymentProgressPageProps = {
  jobId: string
}

function statusBadgeVariant(status: BackgroundJob['status']) {
  switch (status) {
    case 'completed':
      return 'default' as const
    case 'failed':
      return 'destructive' as const
    default:
      return 'secondary' as const
  }
}

function statusLabel(status: BackgroundJob['status']) {
  switch (status) {
    case 'pending':
      return 'Queued'
    case 'running':
      return 'Running'
    case 'completed':
      return 'Completed'
    case 'failed':
      return 'Failed'
    default:
      return status
  }
}

export function DeploymentProgressPage({ jobId }: DeploymentProgressPageProps) {
  const navigate = useNavigate()

  const jobQuery = useQuery({
    queryKey: ['background-job', jobId],
    queryFn: () => fetchBackgroundJob(jobId),
    refetchInterval: (query) => {
      const job = query.state.data
      if (!job || isTerminalJobStatus(job.status)) {
        return false
      }
      return 3_000
    },
  })

  const job = jobQuery.data
  const active = job ? isActiveJobStatus(job.status) : true

  React.useEffect(() => {
    if (job?.status === 'completed') {
      const timeout = window.setTimeout(() => {
        void navigate({
          to: '/deploy/services/$jobId',
          params: { jobId },
          replace: true,
        })
      }, 1_500)
      return () => window.clearTimeout(timeout)
    }
  }, [job?.status, jobId, navigate])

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
        <p className="max-w-md text-sm text-muted-foreground">
          Job <span className="font-mono text-foreground">{jobId}</span> is a{' '}
          {job.job_type} task, not a deployment.
        </p>
        <Button asChild variant="outline">
          <Link to="/deploy">Back to Deploy</Link>
        </Button>
      </div>
    )
  }

  const app =
    typeof job.payload?.app === 'string'
      ? findDeployApp(job.payload.app)
      : undefined

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <div className="shrink-0 border-b px-4 py-4 lg:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight">
                {job.title}
              </h2>
              <Badge variant={statusBadgeVariant(job.status)}>
                {statusLabel(job.status)}
              </Badge>
            </div>
            {job.message ? (
              <p className="text-sm text-muted-foreground">{job.message}</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {active
                  ? 'Provisioning server and installing the application…'
                  : 'Deployment finished.'}
              </p>
            )}
          </div>

          {job.status === 'completed' ? (
            <Button asChild className="gap-1.5">
              <Link to="/deploy/services/$jobId" params={{ jobId }}>
                <IconCircleCheck className="size-4" />
                View service
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden px-4 py-4 lg:px-6">
        <section className="flex h-full min-h-0 flex-col rounded-xl border bg-card">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
            <div className="flex items-center gap-2">
              {active ? (
                <IconLoader2 className="size-4 animate-spin text-muted-foreground" />
              ) : job.status === 'failed' ? (
                <IconOctagon className="size-4 text-destructive" />
              ) : (
                <IconCircleCheck className="size-4 text-green-600 dark:text-green-500" />
              )}
              <p className="text-sm font-medium">Live log</p>
            </div>
            {app ? (
              <span
                className="text-xs font-medium"
                style={{ color: app.color }}
              >
                {app.label}
              </span>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 p-4">
            <DeploymentLogPanel job={job} />
          </div>
        </section>
      </div>

      {job.status === 'failed' ? (
        <div className="shrink-0 border-t bg-background px-4 py-3 lg:px-6">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button asChild variant="outline">
              <Link to="/deploy">Back to Deploy</Link>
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
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function DeploymentLogPanel({ job }: { job: BackgroundJob }) {
  return (
    <div className="flex h-full min-h-[min(60vh,28rem)] flex-col">
      <JobLogViewer job={job} expanded className="min-h-0 flex-1" />
    </div>
  )
}