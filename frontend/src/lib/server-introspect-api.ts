import { apiGet, apiPost } from '@/lib/api'

export type IntrospectJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'

export type IntrospectJobSummary = {
  hostname?: string | null
  os_name?: string | null
  os_version?: string | null
  cpu_cores?: number | null
  ram_gb?: number | null
  storage_gb?: number | null
  systemd_units: number
  discovered_services: number
}

export type IntrospectJob = {
  id: string
  server_id: string
  status: IntrospectJobStatus
  message?: string | null
  summary?: IntrospectJobSummary | null
  started_at: string
  finished_at?: string | null
}

export type StartIntrospectResponse = {
  job_id: string
  server_id: string
  status: string
}

export async function startServerIntrospect(
  serverId: string,
  credentials: { password?: string; private_key?: string },
): Promise<StartIntrospectResponse> {
  return apiPost<StartIntrospectResponse>(
    `/api/v1/servers/${serverId}/introspect`,
    credentials,
  )
}

export async function fetchIntrospectJob(jobId: string): Promise<IntrospectJob> {
  return apiGet<IntrospectJob>(`/api/v1/introspect-jobs/${jobId}`)
}