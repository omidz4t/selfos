import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { dirname, basename } from 'node:path'
import type { SelfosMcpConfig } from './config.ts'
import { requireSection } from './sections.ts'
import { redactRecord, redactRecords, redactValue } from './redact.ts'

export class SelfosApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'SelfosApiError'
    this.status = status
  }
}

export type CallOptions = {
  query?: Record<string, string | number | boolean | undefined | null>
  body?: unknown
  /** Skip write/delete guards (internal). */
  skipGuards?: boolean
  /** For responses that are not JSON (binary). */
  binary?: boolean
  /** When binary, write to this path instead of returning base64 (large files). */
  saveTo?: string
  /**
   * Skip credential redaction (internal only — never expose to tools).
   * Default: all JSON responses are deep-redacted.
   */
  skipRedact?: boolean
}

export class SelfosClient {
  constructor(private readonly config: SelfosMcpConfig) {}

  get apiUrl(): string {
    return this.config.apiUrl
  }

  get allowWrites(): boolean {
    return this.config.allowWrites
  }

  get allowDeletes(): boolean {
    return this.config.allowDeletes
  }

  get allowDangerous(): boolean {
    return this.config.allowDangerous
  }

  /** Low-level call to any path under the API. */
  async call<T = unknown>(
    method: string,
    path: string,
    options: CallOptions = {},
  ): Promise<T> {
    const upper = method.toUpperCase()
    if (!options.skipGuards) {
      this.guardMethod(upper, path)
    }

    let url = path.startsWith('http')
      ? path
      : `${this.config.apiUrl}${path.startsWith('/') ? path : `/${path}`}`

    if (options.query) {
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(options.query)) {
        if (value === undefined || value === null || value === '') {
          continue
        }
        params.set(key, String(value))
      }
      const qs = params.toString()
      if (qs) {
        url += (url.includes('?') ? '&' : '?') + qs
      }
    }

    const headers: Record<string, string> = {
      Accept: options.binary ? '*/*' : 'application/json',
    }
    let payload: string | undefined
    if (options.body !== undefined && options.body !== null) {
      headers['Content-Type'] = 'application/json'
      payload = JSON.stringify(options.body)
    }

    let response: Response
    try {
      response = await fetch(url, {
        method: upper,
        headers,
        body: payload,
      })
    } catch (error) {
      throw new SelfosApiError(
        0,
        `Cannot reach SelfOS at ${this.config.apiUrl}: ${
          error instanceof Error ? error.message : String(error)
        }. Is the backend running? (make run / make dev)`,
      )
    }

    if (response.status === 204) {
      return undefined as T
    }

    if (options.binary || this.looksBinary(response)) {
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (!response.ok) {
        const text = new TextDecoder().decode(bytes)
        throw new SelfosApiError(
          response.status,
          text || response.statusText || `HTTP ${response.status}`,
        )
      }
      if (options.saveTo) {
        await mkdir(dirname(options.saveTo), { recursive: true })
        await writeFile(options.saveTo, bytes)
        return {
          saved_to: options.saveTo,
          bytes: bytes.byteLength,
          content_type: response.headers.get('content-type'),
          content_disposition: response.headers.get('content-disposition'),
        } as T
      }
      // Cap inline base64 to ~1.5MB
      if (bytes.byteLength > 1_500_000) {
        throw new SelfosApiError(
          0,
          `Binary response is ${bytes.byteLength} bytes — pass save_to to write to disk`,
        )
      }
      return {
        content_type: response.headers.get('content-type'),
        content_disposition: response.headers.get('content-disposition'),
        bytes: bytes.byteLength,
        base64: Buffer.from(bytes).toString('base64'),
      } as T
    }

    const text = await response.text()
    let data: unknown = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = text
      }
    }

    if (!response.ok) {
      const message =
        typeof data === 'object' &&
        data !== null &&
        ('message' in data || 'error' in data)
          ? String(
              (data as { message?: string; error?: string }).message ??
                (data as { error?: string }).error,
            )
          : response.statusText || `HTTP ${response.status}`
      throw new SelfosApiError(response.status, message)
    }

    // Never leak provider/service credentials through MCP tool results.
    if (options.skipRedact) {
      return data as T
    }
    return redactValue(data) as T
  }

  async uploadFile(
    path: string,
    filePath: string,
    fieldName = 'file',
    extraFields?: Record<string, string | undefined | null>,
  ): Promise<unknown> {
    this.assertWrites()
    const bytes = await readFile(filePath)
    const form = new FormData()
    form.append(
      fieldName,
      new Blob([bytes]),
      basename(filePath),
    )
    if (extraFields) {
      for (const [key, value] of Object.entries(extraFields)) {
        if (value === undefined || value === null || value === '') {
          continue
        }
        form.append(key, value)
      }
    }
    const url = `${this.config.apiUrl}${path.startsWith('/') ? path : `/${path}`}`
    let response: Response
    try {
      response = await fetch(url, { method: 'POST', body: form })
    } catch (error) {
      throw new SelfosApiError(
        0,
        `Upload failed: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    const text = await response.text()
    let data: unknown = text
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      // keep text
    }
    if (!response.ok) {
      const message =
        typeof data === 'object' &&
        data !== null &&
        ('message' in data || 'error' in data)
          ? String(
              (data as { message?: string; error?: string }).message ??
                (data as { error?: string }).error,
            )
          : response.statusText
      throw new SelfosApiError(response.status, message)
    }
    return redactValue(data)
  }

  health(): Promise<{ status?: string } & Record<string, unknown>> {
    return this.call('GET', '/health', { skipGuards: true })
  }

  search(q: string): Promise<Record<string, unknown>> {
    return this.call('GET', '/api/v1/search', { query: { q } })
  }

  async list(
    sectionId: string,
    query?: Record<string, string | number | boolean | undefined | null>,
  ): Promise<Record<string, unknown>[]> {
    const section = requireSection(sectionId)
    const rows = await this.call<Record<string, unknown>[]>('GET', section.path, {
      query,
    })
    return Array.isArray(rows) ? rows : []
  }

  async get(
    sectionId: string,
    id: string,
  ): Promise<Record<string, unknown>> {
    const section = requireSection(sectionId)
    // Support composite paths like "server_id/project_id"
    const idPath = id
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/')
    return this.call('GET', `${section.path}/${idPath}`)
  }

  async create(
    sectionId: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    this.assertWrites()
    const section = requireSection(sectionId)
    return this.call('POST', section.path, { body, skipGuards: true })
  }

  async update(
    sectionId: string,
    id: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    this.assertWrites()
    const section = requireSection(sectionId)
    const idPath = id
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/')
    return this.call('PUT', `${section.path}/${idPath}`, {
      body,
      skipGuards: true,
    })
  }

  async delete(sectionId: string, id: string): Promise<unknown> {
    this.assertDeletes()
    const section = requireSection(sectionId)
    const idPath = id
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/')
    return this.call('DELETE', `${section.path}/${idPath}`, {
      skipGuards: true,
    })
  }

  syncWallet(walletId: string): Promise<Record<string, unknown>> {
    this.assertWrites()
    return this.call(
      'POST',
      `/api/v1/wallets/${encodeURIComponent(walletId)}/sync`,
      { body: {}, skipGuards: true },
    )
  }

  ensurePersonWallet(personId: string): Promise<Record<string, unknown>> {
    this.assertWrites()
    return this.call(
      'POST',
      `/api/v1/people/${encodeURIComponent(personId)}/ensure-wallet`,
      { body: {}, skipGuards: true },
    )
  }

  syncCryptoRates(): Promise<Record<string, unknown>> {
    this.assertWrites()
    return this.call('POST', '/api/v1/exchange-rates/sync-crypto', {
      body: {},
      skipGuards: true,
    })
  }

  clampLimit(limit?: number): number {
    const n =
      typeof limit === 'number' && Number.isFinite(limit)
        ? Math.floor(limit)
        : this.config.listLimitDefault
    return Math.min(Math.max(n, 1), this.config.listLimitMax)
  }

  /** Deep-redact credentials (idempotent if call() already redacted). */
  redact(
    value: unknown,
    options?: { includeRawJson?: boolean },
  ): Record<string, unknown> | Record<string, unknown>[] | unknown {
    if (Array.isArray(value)) {
      return redactRecords(value as Record<string, unknown>[], options)
    }
    if (value && typeof value === 'object') {
      return redactRecord(value as Record<string, unknown>, options)
    }
    return redactValue(value, options)
  }

  assertWrites() {
    if (!this.config.allowWrites) {
      throw new Error(
        'Writes are disabled. Set SELFOS_MCP_ALLOW_WRITES=true to enable.',
      )
    }
  }

  assertDeletes() {
    this.assertWrites()
    if (!this.config.allowDeletes) {
      throw new Error(
        'Deletes are disabled. Set SELFOS_MCP_ALLOW_DELETES=true to enable.',
      )
    }
  }

  assertDangerous() {
    this.assertWrites()
    if (!this.config.allowDangerous) {
      throw new Error(
        'Dangerous ops disabled. Set SELFOS_MCP_ALLOW_DANGEROUS=true (wipe/import DB, etc.).',
      )
    }
  }

  private guardMethod(method: string, path: string) {
    const p = path.toLowerCase()
    const isWrite = !['GET', 'HEAD', 'OPTIONS'].includes(method)
    const isDelete =
      method === 'DELETE' ||
      p.includes('/delete') ||
      p.endsWith('/wipe') ||
      p.includes('delete-with-options') ||
      p.includes('delete-dns') ||
      p.includes('delete-domain') ||
      p.includes('/shutdown')
    // Full DB export contains all stored credentials — treat as dangerous.
    const isDangerous =
      p.includes('/database/wipe') ||
      p.includes('/database/import') ||
      p.includes('/database/export') ||
      p.includes('delete-with-options')

    if (isDangerous) {
      this.assertDangerous()
      return
    }
    if (isDelete) {
      this.assertDeletes()
      return
    }
    if (isWrite) {
      this.assertWrites()
    }
  }

  private looksBinary(response: Response): boolean {
    const ct = response.headers.get('content-type') ?? ''
    if (
      ct.includes('application/octet-stream') ||
      ct.includes('application/gzip') ||
      ct.includes('application/zip') ||
      ct.startsWith('image/') ||
      ct.startsWith('application/pdf')
    ) {
      return true
    }
    const cd = response.headers.get('content-disposition') ?? ''
    return cd.includes('attachment')
  }
}
