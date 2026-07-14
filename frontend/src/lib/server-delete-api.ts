import { apiDelete, apiPost } from '@/lib/api'

export type ServerDeleteAction = 'removed' | 'marked_deleted'

export type ServerDeleteResponse = {
  server_id: string
  action: ServerDeleteAction
  status: string
  still_deleting: boolean
}

export function deleteLinodeServer(serverId: string) {
  return apiPost<ServerDeleteResponse>(
    `/api/v1/servers/${serverId}/linode-delete`,
    {},
  )
}

export function syncLinodeServerDelete(serverId: string) {
  return apiPost<ServerDeleteResponse>(
    `/api/v1/servers/${serverId}/linode-delete-sync`,
    {},
  )
}

export function deleteManualServer(serverId: string) {
  return apiDelete<{ deleted: boolean; id?: string }>(
    `/api/v1/servers/${serverId}`,
  )
}