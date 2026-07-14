/**
 * Loads the Rust WASM demo core (built by `make wasm-demo-build` into
 * `src/demo/wasm-pkg/`) and exposes REST-shaped handlers for api.ts when
 * `VITE_SELFOS_DEMO_WASM=1`.
 *
 * Must only run in the browser (not SSR). Call `ensureWasmDemo()` on boot.
 */

import { ApiError } from '@/lib/api-error'
import { isWasmDemoMode } from '@/lib/backend-config'
import { buildDemoOpenApi } from '@/demo/openapi-fixture'

type WasmModule = {
  default: (module_or_path?: unknown) => Promise<unknown>
  handle_request: (
    method: string,
    path: string,
    body?: string | null,
  ) => string
  reset_and_seed: () => void
  clear_store?: () => void
  is_ready: () => boolean
}

let wasm: WasmModule | null = null
let initPromise: Promise<void> | null = null

export { isWasmDemoMode }

export function isWasmDemoReady(): boolean {
  return wasm !== null
}

/**
 * Load + seed the WASM core. Safe to call multiple times.
 * No-op on the server (SSR).
 */
export async function ensureWasmDemo(): Promise<void> {
  if (!isWasmDemoMode()) {
    return
  }
  if (typeof window === 'undefined') {
    // SSR: never load WASM here
    return
  }
  if (!initPromise) {
    initPromise = (async () => {
      // Built by make wasm-demo-build → frontend/src/demo/wasm-pkg/
      // Vite can import modules under src/ (not under public/).
      const [mod, wasmUrlMod] = await Promise.all([
        import('./wasm-pkg/selfos_demo_core.js') as Promise<WasmModule>,
        import('./wasm-pkg/selfos_demo_core_bg.wasm?url') as Promise<{
          default: string
        }>,
      ])
      await mod.default({ module_or_path: wasmUrlMod.default })
      mod.reset_and_seed()
      wasm = mod
      ;(
        window as unknown as { __SELFOS_WASM_RESET__?: () => void }
      ).__SELFOS_WASM_RESET__ = () => {
        mod.reset_and_seed()
        window.location.reload()
      }
    })().catch((error) => {
      initPromise = null
      wasm = null
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to load WASM demo core'
      throw new ApiError(
        500,
        `${message}. Run: make dev-demo-wasm (builds WASM into src/demo/wasm-pkg, then starts UI)`,
      )
    })
  }
  await initPromise
}

function parsePathname(path: string): string {
  try {
    if (path.startsWith('http')) {
      return new URL(path).pathname
    }
  } catch {
    // ignore
  }
  const q = path.indexOf('?')
  return q >= 0 ? path.slice(0, q) : path
}

export async function wasmHandleRequest(req: {
  method: string
  path: string
  body?: unknown
  formData?: FormData
}): Promise<unknown> {
  if (typeof window === 'undefined') {
    throw new ApiError(500, 'WASM demo API is browser-only')
  }
  await ensureWasmDemo()
  if (!wasm) {
    throw new ApiError(
      500,
      'WASM module not initialized. Run make dev-demo-wasm.',
    )
  }

  const pathname = parsePathname(req.path)

  // Prefer the richer TS OpenAPI fixture for form-builder.
  if (
    req.method.toUpperCase() === 'GET' &&
    pathname === '/api-docs/openapi.json'
  ) {
    return buildDemoOpenApi()
  }

  if (req.formData) {
    throw new ApiError(
      501,
      'WASM demo: multipart/form-data is not supported (blobs upload)',
    )
  }

  const bodyJson =
    req.body === undefined || req.body === null
      ? null
      : JSON.stringify(req.body)

  const raw = wasm.handle_request(req.method, req.path, bodyJson)
  let parsed: {
    ok?: boolean
    data?: unknown
    status?: number
    message?: string
  }
  try {
    parsed = JSON.parse(raw) as typeof parsed
  } catch {
    throw new ApiError(500, 'WASM demo returned invalid JSON')
  }

  if (!parsed.ok) {
    throw new ApiError(
      typeof parsed.status === 'number' ? parsed.status : 500,
      parsed.message ?? 'WASM demo error',
    )
  }
  return parsed.data
}

export async function wasmResetAndSeed(): Promise<void> {
  await ensureWasmDemo()
  wasm?.reset_and_seed()
}

/** Empty the WASM store without reseeding. */
export async function wasmClearStore(): Promise<void> {
  await ensureWasmDemo()
  if (wasm?.clear_store) {
    wasm.clear_store()
  } else {
    // Older glue without clear_store — leave empty after reseed wipe via empty map
    wasm?.reset_and_seed()
  }
}
