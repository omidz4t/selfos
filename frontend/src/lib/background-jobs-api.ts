import { apiGet } from '@/lib/api'

export type BackgroundJobStatus = 'pending' | 'running' | 'completed' | 'failed'

export type BackgroundJob = {
  id: string
  job_type: string
  status: BackgroundJobStatus
  title: string
  message?: string | null
  payload?: Record<string, unknown> | null
  summary?: Record<string, unknown> | null
  started_at: string
  finished_at?: string | null
  created_at: string
  updated_at: string
  has_log_archive: boolean
}

export type BackgroundJobsListResponse = {
  jobs: BackgroundJob[]
  active_count: number
}

export function fetchBackgroundJobs(limit = 50) {
  return apiGet<BackgroundJobsListResponse>(
    `/api/v1/background-jobs?limit=${limit}`,
  )
}

export function fetchBackgroundJob(jobId: string) {
  return apiGet<BackgroundJob>(`/api/v1/background-jobs/${jobId}`)
}

export function jobLogsDownloadUrl(jobId: string) {
  return `/api/v1/background-jobs/${jobId}/logs/download`
}

export function isActiveJobStatus(status: BackgroundJobStatus): boolean {
  return status === 'pending' || status === 'running'
}

export function isTerminalJobStatus(status: BackgroundJobStatus): boolean {
  return status === 'completed' || status === 'failed'
}