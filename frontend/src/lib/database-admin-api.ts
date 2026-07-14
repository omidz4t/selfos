import { apiGet, apiPost, apiPostForm } from '@/lib/api'
import { isDemoMode } from '@/lib/backend-config'

export type DatabaseInfo = {
  path: string
  size_bytes: number
  exportable: boolean
  importable: boolean
}

export type ImportDatabaseResult = {
  imported: boolean
  requires_restart: boolean
  backup_path: string
  message: string
}

export type WipeDatabaseResult = {
  wiped: boolean
  tables_cleared: number
  rows_deleted: number
  backup_path: string
  message: string
}

export function fetchDatabaseInfo() {
  return apiGet<DatabaseInfo>('/api/v1/database/info')
}

export function databaseExportUrl() {
  return '/api/v1/database/export'
}

/**
 * Upload a SQLite backup and replace the live database.
 *
 * In dev, posts **directly** to the Rust API origin so large multipart bodies
 * (~10–50+ MiB exports) are not limited/truncated by the Vite proxy.
 */
export function importDatabase(file: File) {
  const formData = new FormData()
  formData.append('file', file, file.name)

  let path = '/api/v1/database/import'
  if (import.meta.env.DEV && !isDemoMode()) {
    const base =
      (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim() ||
      'http://127.0.0.1:8070'
    path = `${base.replace(/\/$/, '')}${path}`
  }

  return apiPostForm<ImportDatabaseResult>(path, formData)
}

/** Wipe all local SelfOS DB rows. Does not delete cloud resources. */
export function wipeDatabase() {
  return apiPost<WipeDatabaseResult>('/api/v1/database/wipe', {})
}

export function formatDatabaseBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}