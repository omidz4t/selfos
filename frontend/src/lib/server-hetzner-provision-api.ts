import { apiPost } from '@/lib/api'

export type HetznerProvisionSyncResponse = {
  server_id: string
  status: string
  hetzner_status: string
  ipv4?: string | null
  still_provisioning: boolean
}

export function syncServerHetznerProvision(serverId: string) {
  return apiPost<HetznerProvisionSyncResponse>(
    `/api/v1/servers/${serverId}/hetzner-provision-sync`,
    {},
  )
}