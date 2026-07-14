import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  CircleCheckIcon,
  Loader2Icon,
  OctagonXIcon,
  RocketIcon,
} from 'lucide-react'

import { useJobs } from '@/hooks/use-jobs'
import {
  isActiveJobStatus,
  type BackgroundJob,
  type BackgroundJobStatus,
} from '@/lib/background-jobs-api'
import { deploymentJobRoute } from '@/lib/deployment-api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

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

function jobStatusLabel(status: BackgroundJobStatus): string {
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

function JobStatusIcon({ status }: { status: BackgroundJobStatus }) {
  if (isActiveJobStatus(status)) {
    return (
      <Loader2Icon className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
    )
  }
  if (status === 'completed') {
    return (
      <CircleCheckIcon className="size-3.5 shrink-0 text-green-600 dark:text-green-500" />
    )
  }
  if (status === 'failed') {
    return <OctagonXIcon className="size-3.5 shrink-0 text-destructive" />
  }
  return <RocketIcon className="size-3.5 shrink-0 text-muted-foreground" />
}

function sortJobsNewestFirst(jobs: BackgroundJob[]) {
  return [...jobs].sort(
    (left, right) => Date.parse(right.created_at) - Date.parse(left.created_at),
  )
}

function JobItem({
  job,
  onNavigate,
}: {
  job: BackgroundJob
  onNavigate: () => void
}) {
  const route = deploymentJobRoute(job)
  const active = isActiveJobStatus(job.status)

  return (
    <Link
      to={route.to}
      params={route.params}
      onClick={onNavigate}
      className={cn(
        'flex w-full items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/40',
        active && 'bg-muted/20',
      )}
    >
      <JobStatusIcon status={job.status} />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'text-sm',
            active ? 'font-medium text-foreground' : 'text-muted-foreground',
          )}
        >
          {jobStatusLabel(job.status)}
        </p>
        <p className="text-[11px] text-muted-foreground/80">
          {formatRelativeTime(job.created_at)}
        </p>
      </div>
    </Link>
  )
}

export function JobsSheet() {
  const { jobs, sheetOpen, setSheetOpen, refreshJobs } = useJobs()
  const sortedJobs = React.useMemo(() => sortJobsNewestFirst(jobs), [jobs])

  const closeSheet = React.useCallback(() => {
    setSheetOpen(false)
  }, [setSheetOpen])

  return (
    <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
      <SheetContent side="left" className="w-full gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b border-border/60 px-4 py-4">
          <div className="flex items-start justify-between gap-3 pr-8">
            <div>
              <SheetTitle className="text-base">Jobs</SheetTitle>
              <SheetDescription className="text-xs">
                Background tasks — newest first
              </SheetDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 shrink-0 px-2 text-xs text-muted-foreground"
              onClick={refreshJobs}
            >
              Refresh
            </Button>
          </div>
        </SheetHeader>

        {sortedJobs.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6 py-12 text-center">
            <p className="text-sm text-muted-foreground">No background jobs yet</p>
          </div>
        ) : (
          <ScrollArea className="flex-1">
            <div className="flex flex-col divide-y">
              {sortedJobs.map((job) => (
                <JobItem key={job.id} job={job} onNavigate={closeSheet} />
              ))}
            </div>
          </ScrollArea>
        )}
      </SheetContent>
    </Sheet>
  )
}