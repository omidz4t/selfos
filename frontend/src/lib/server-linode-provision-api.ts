import { apiPost } from '@/lib/api'

export type LinodeProvisionSyncResponse = {
  server_id: string
  status: string
  linode_status: string
  ipv4?: string | null
  still_provisioning: boolean
}

export function syncServerLinodeProvision(serverId: string) {
  return apiPost<LinodeProvisionSyncResponse>(
    `/api/v1/servers/${serverId}/linode-provision-sync`,
    {},
  )
}