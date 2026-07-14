import {
  isDemoMode,
  isWasmDemoMode,
  resolveRequestUrl,
} from '@/lib/backend-config'
import { recordSuccessfulRequest } from '@/lib/backend-status'
import { ApiError } from '@/lib/api-error'
import { demoHandleRequest } from '@/demo/fake-backend'

export { ApiError }

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.ok) {
    recordSuccessfulRequest()
  }

  if (!response.ok) {
    let message = response.statusText
    try {
      const body = (await response.json()) as { message?: string; error?: string }
      message = body.message ?? body.error ?? message
    } catch {
      // ignore parse errors
    }
    throw new ApiError(response.status, message)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

type RequestInitBody = {
  body?: unknown
  formData?: FormData
}

async function request<T>(
  method: string,
  path: string,
  init?: RequestInitBody,
): Promise<T> {
  if (isDemoMode()) {
    const payload = {
      method,
      path,
      body: init?.body,
      formData: init?.formData,
    }
    // WASM only in the browser after boot init; SSR falls back to TS/IndexedDB handlers.
    if (isWasmDemoMode() && typeof window !== 'undefined') {
      const { wasmHandleRequest } = await import('@/demo/wasm-bridge')
      const result = await wasmHandleRequest(payload)
      recordSuccessfulRequest()
      return result as T
    }
    const result = await demoHandleRequest(payload)
    recordSuccessfulRequest()
    return result as T
  }

  const url = resolveRequestUrl(path)
  const response = await fetch(url, {
    method,
    headers: init?.formData
      ? undefined
      : init?.body !== undefined
        ? { 'Content-Type': 'application/json' }
        : undefined,
    body: init?.formData
      ? init.formData
      : init?.body !== undefined
        ? JSON.stringify(init.body)
        : undefined,
  })
  return parseResponse<T>(response)
}

export async function apiGet<T>(path: string): Promise<T> {
  return request<T>('GET', path)
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  return request<T>('POST', path, { body })
}

export async function apiPostForm<T>(path: string, body: FormData): Promise<T> {
  return request<T>('POST', path, { formData: body })
}

export async function apiPut<T>(path: string, body: unknown): Promise<T> {
  return request<T>('PUT', path, { body })
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return request<T>('PATCH', path, { body })
}

export async function apiDelete<T>(path: string): Promise<T> {
  return request<T>('DELETE', path)
}
