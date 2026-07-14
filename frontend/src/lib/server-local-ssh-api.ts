import { apiPost } from '@/lib/api'

export type ProbeLocalSshKeyResponse = {
  ok: boolean
  imported: boolean
  already_configured: boolean
  keys_imported_to_me: boolean
  message: string
  key_path: string
  person_id?: string | null
  username?: string | null
  server_access_id?: string | null
  person_key_id?: string | null
}

export async function probeLocalSshKey(
  serverId: string,
  options?: { personId?: string; keyPath?: string },
): Promise<ProbeLocalSshKeyResponse> {
  return apiPost<ProbeLocalSshKeyResponse>(
    `/api/v1/servers/${encodeURIComponent(serverId)}/probe-local-ssh-key`,
    {
      ...(options?.personId ? { person_id: options.personId } : {}),
      ...(options?.keyPath ? { key_path: options.keyPath } : {}),
    },
  )
}