import { apiPostForm } from '@/lib/api'

export type BlobRecord = {
  id: string
  storage_path: string
  original_filename: string
  mime_type: string
  size_bytes: number
  sha256: string
  created_at: string
  updated_at: string
}

export type UploadBlobResponse = {
  blob: BlobRecord
  created: boolean
}

export function uploadBlob(file: File): Promise<UploadBlobResponse> {
  const formData = new FormData()
  formData.append('file', file, file.name)
  return apiPostForm<UploadBlobResponse>('/api/v1/blobs/upload', formData)
}

export function blobDownloadUrl(blobId: string): string {
  return `/api/v1/blobs/${blobId}/download`
}

export function formatBlobBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}