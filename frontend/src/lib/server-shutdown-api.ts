import { apiPost } from '@/lib/api'

export type ServerShutdownResponse = {
  server_id: string
  status: string
  linode_instance_id: string
}

export function shutdownLinodeServer(serverId: string) {
  return apiPost<ServerShutdownResponse>(
    `/api/v1/servers/${serverId}/linode-shutdown`,
    {},
  )
}