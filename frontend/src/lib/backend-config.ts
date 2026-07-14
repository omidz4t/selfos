/** Demo mode + request URL resolution for the universal API client. */

const DEFAULT_DEV_BACKEND = 'http://127.0.0.1:8070'

/** True when the frontend should use a fake backend (no live Rust HTTP API). */
export function isDemoMode(): boolean {
  const v = import.meta.env.VITE_SELFOS_DEMO as string | boolean | undefined
  return v === '1' || v === 'true' || v === true
}

/** True when demo REST is handled by the Rust WASM core (make dev-demo-wasm). */
export function isWasmDemoMode(): boolean {
  const v = import.meta.env.VITE_SELFOS_DEMO_WASM as string | boolean | undefined
  return v === '1' || v === 'true' || v === true
}

/**
 * Absolute backend origin for WebSockets / connection UI (live mode).
 * In demo mode this is unused for REST; still returns a stable string.
 *
 * Prefer not to render this during SSR when production same-origin would need
 * `window.location` — use after mount (see Settings) or only in client UI.
 */
export function resolveBackendUrl(): string {
  if (isDemoMode()) {
    return isWasmDemoMode() ? 'demo://wasm' : 'demo://indexeddb'
  }

  const configured = import.meta.env.VITE_BACKEND_URL as string | undefined
  if (configured?.trim()) {
    return configured.trim()
  }

  if (import.meta.env.DEV) {
    return DEFAULT_DEV_BACKEND
  }

  // Production: same origin as the UI. Available only in the browser.
  if (typeof window !== 'undefined') {
    return window.location.origin
  }
  return ''
}

/**
 * Resolve a path for live `fetch`.
 * - Absolute URLs pass through.
 * - Relative paths stay relative in dev (Vite proxy) unless we want absolute later.
 */
export function resolveRequestUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path
  }
  // Prefer relative paths so Vite proxy works; absolute only when explicitly configured
  // for non-proxy deployments (production usually same-origin).
  if (import.meta.env.PROD) {
    const base = import.meta.env.VITE_BACKEND_URL as string | undefined
    if (base?.trim()) {
      return `${base.trim().replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`
    }
  }
  return path
}

/**
 * Human-readable connection description for Settings.
 * Uses only env flags so SSR HTML matches the first client render.
 */
export function resolveConnectionMode(): string {
  if (isDemoMode()) {
    return isWasmDemoMode()
      ? 'Demo mode — REST is served by Rust WASM (selfos-demo-core) in this browser.'
      : 'Demo mode — REST is served from IndexedDB in this browser (no Rust API).'
  }

  if (import.meta.env.DEV) {
    return 'HTTP requests are proxied through the Vite dev server. WebSockets connect directly to the Rust API.'
  }

  return 'HTTP and WebSocket traffic use the same origin as this app.'
}
