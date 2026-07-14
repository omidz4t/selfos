import { apiPost, apiPostForm } from '@/lib/api'

export type BedrudSshCredentials = {
  username?: string
  password?: string
  private_key?: string
}

export type BedrudUser = {
  email: string
  name?: string | null
  is_admin: boolean
  id?: string | null
}

export type BedrudUsersResponse = {
  users: BedrudUser[]
  total: number
}

export type BedrudPromoteResponse = {
  email: string
  message: string
}

export function listBedrudUsers(jobId: string, credentials: BedrudSshCredentials) {
  return apiPost<BedrudUsersResponse>(
    `/api/v1/deployment-jobs/${encodeURIComponent(jobId)}/bedrud/users`,
    credentials,
  )
}

export function promoteBedrudUser(
  jobId: string,
  email: string,
  credentials: BedrudSshCredentials,
) {
  return apiPost<BedrudPromoteResponse>(
    `/api/v1/deployment-jobs/${encodeURIComponent(jobId)}/bedrud/promote`,
    {
      email,
      ...credentials,
    },
  )
}

export type BedrudReplaceBinaryResponse = {
  remote_path: string
  bytes_uploaded: number
  filename: string
  version?: string | null
  message: string
}

export function replaceBedrudBinary(
  jobId: string,
  file: File,
  credentials: BedrudSshCredentials,
) {
  const formData = new FormData()
  formData.append('file', file, file.name || 'bedrud')
  if (credentials.username?.trim()) {
    formData.append('username', credentials.username.trim())
  }
  if (credentials.password?.trim()) {
    formData.append('password', credentials.password.trim())
  }
  if (credentials.private_key?.trim()) {
    formData.append('private_key', credentials.private_key.trim())
  }
  return apiPostForm<BedrudReplaceBinaryResponse>(
    `/api/v1/deployment-jobs/${encodeURIComponent(jobId)}/bedrud/replace-binary`,
    formData,
  )
}

export type BedrudUpdateReleaseResponse = {
  release_tag: string
  arch: string
  download_url: string
  remote_path: string
  bytes_uploaded: number
  version?: string | null
  message: string
}

/** Download a GitHub release on SelfOS and install it over SSH (replace + restart). */
export function updateBedrudFromRelease(
  jobId: string,
  version: string | null | undefined,
  credentials: BedrudSshCredentials,
) {
  return apiPost<BedrudUpdateReleaseResponse>(
    `/api/v1/deployment-jobs/${encodeURIComponent(jobId)}/bedrud/update-release`,
    {
      version: version?.trim() || undefined,
      ...credentials,
    },
  )
}

export type BedrudConfigResponse = {
  path: string
  content: string
}

export function loadBedrudConfig(
  jobId: string,
  credentials: BedrudSshCredentials,
) {
  return apiPost<BedrudConfigResponse>(
    `/api/v1/deployment-jobs/${encodeURIComponent(jobId)}/bedrud/config/load`,
    credentials,
  )
}

export function saveBedrudConfig(
  jobId: string,
  content: string,
  credentials: BedrudSshCredentials,
  restart = true,
) {
  return apiPost<BedrudConfigResponse>(
    `/api/v1/deployment-jobs/${encodeURIComponent(jobId)}/bedrud/config/save`,
    {
      content,
      restart,
      ...credentials,
    },
  )
}
