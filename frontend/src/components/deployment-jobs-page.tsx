import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  IconCircleCheck,
  IconLoader2,
  IconOctagon,
  IconRocket,
} from '@tabler/icons-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  isActiveJobStatus,
  type BackgroundJob,
  type BackgroundJobStatus,
} from '@/lib/background-jobs-api'
import { findDeployApp } from '@/lib/deploy-apps'
import {
  deploymentAppId,
  deploymentJobRoute,
  deploymentTargetLabel,
  fetchDeploymentJobs,
} from '@/lib/deployment-api'
import { cn } from '@/lib/utils'

function formatRelativeTime(iso: string) {
  const timestamp = Date.parse(iso)
  if (Number.isNaN(timestamp)) {
    return 'just now'
  }

  const seconds = Math.round((timestamp - Date.now()) / 1000)
  const ranges: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
    ['second', 1],
  ]

  const formatter = new Intl.RelativeTimeFormat(undefined, {
    numeric: 'auto',
  })

  for (const [unit, secondsInUnit] of ranges) {
    const delta = Math.trunc(seconds / secondsInUnit)
    if (Math.abs(delta) >= 1 || unit === 'second') {
      return formatter.format(delta, unit)
    }
  }

  return 'just now'
}

function statusLabel(status: BackgroundJobStatus): string {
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

function StatusIcon({ status }: { status: BackgroundJobStatus }) {
  if (isActiveJobStatus(status)) {
    return (
      <IconLoader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
    )
  }
  if (status === 'completed') {
    return (
      <IconCircleCheck className="size-4 shrink-0 text-green-600 dark:text-green-500" />
    )
  }
  if (status === 'failed') {
    return <IconOctagon className="size-4 shrink-0 text-destructive" />
  }
  return <IconRocket className="size-4 shrink-0 text-muted-foreground" />
}

function DeploymentJobRow({ job }: { job: BackgroundJob }) {
  const route = deploymentJobRoute(job)
  const appId = deploymentAppId(job)
  const app = appId ? findDeployApp(appId) : undefined
  const target = deploymentTargetLabel(job)
  const active = isActiveJobStatus(job.status)

  return (
    <Link
      to={route.to}
      params={route.params}
      className={cn(
        'flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/40',
        active && 'bg-muted/20',
      )}
    >
      <StatusIcon status={job.status} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {app ? (
            <Badge
              variant="outline"
              className="text-[10px]"
              style={{
                borderColor: `${app.color}44`,
                backgroundColor: `${app.color}14`,
                color: app.color,
              }}
            >
              {app.label}
            </Badge>
          ) : null}
          <p
            className={cn(
              'truncate text-sm',
              active ? 'font-medium text-foreground' : 'text-foreground/90',
            )}
          >
            {job.title}
          </p>
          <span className="ml-auto shrink-0 text-[10px] uppercase tracking-wide text-muted-foreground">
            {statusLabel(job.status)}
          </span>
        </div>
        {job.message ? (
          <p className="truncate text-xs text-muted-foreground">{job.message}</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
          {target ? <span className="font-mono">{target}</span> : null}
          {target ? <span className="text-muted-foreground/50">·</span> : null}
          <span>{formatRelativeTime(job.updated_at)}</span>
        </div>
      </div>
    </Link>
  )
}

export function DeploymentJobsPage() {
  const deploymentsQuery = useQuery({
    queryKey: ['deployment-jobs'],
    queryFn: () => fetchDeploymentJobs(),
    refetchInterval: (query) => {
      const jobs = query.state.data
      if (!jobs) {
        return 5_000
      }
      return jobs.some((job) => isActiveJobStatus(job.status)) ? 3_000 : 15_000
    },
  })

  const deployments = deploymentsQuery.data ?? []

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">Deployment jobs</h2>
          <p className="text-sm text-muted-foreground">
            Provisioning history with live logs for running jobs.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 shrink-0"
          onClick={() => void deploymentsQuery.refetch()}
        >
          Refresh
        </Button>
      </div>

      {deployments.length === 0 ? (
        <div className="rounded-xl border border-dashed px-4 py-12 text-center">
          <p className="text-sm text-muted-foreground">No deployment jobs yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Start a deploy from the hub to track progress here.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-4">
            <Link to="/deploy">Go to Deploy</Link>
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="divide-y">
            {deployments.map((job) => (
              <DeploymentJobRow key={job.id} job={job} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}