import { useQuery } from '@tanstack/react-query'

import {
  fetchBackgroundJob,
  isTerminalJobStatus,
  type BackgroundJob,
  type BackgroundJobStatus,
} from '@/lib/background-jobs-api'
import {
  parseDeploymentSummary,
  type DeploymentJob,
  type DeploymentJobStatus,
} from '@/lib/deployment-api'

function mapStatus(status: BackgroundJobStatus): DeploymentJobStatus {
  return status
}

function toDeploymentJob(job: BackgroundJob): DeploymentJob {
  return {
    id: job.id,
    status: mapStatus(job.status),
    message: job.message,
    summary: parseDeploymentSummary(job.summary ?? undefined),
    started_at: job.started_at,
    finished_at: job.finished_at,
  }
}

/** @deprecated Use the Jobs panel and `fetchBackgroundJobs` instead. */
export function useDeploymentJob(jobId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['deployment-job', jobId],
    queryFn: async () => toDeploymentJob(await fetchBackgroundJob(jobId!)),
    enabled: enabled && Boolean(jobId),
    refetchInterval: (query) => {
      const job = query.state.data as DeploymentJob | undefined
      if (!job || isTerminalJobStatus(job.status)) {
        return false
      }
      return 3_000
    },
  })
}