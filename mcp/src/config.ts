/** Runtime config for the SelfOS MCP server (local-machine only by default). */

function envFlag(name: string, defaultValue: boolean): boolean {
  const raw = process.env[name]
  if (raw === undefined || raw === '') {
    return defaultValue
  }
  const normalized = raw.trim().toLowerCase()
  if (['1', 'true', 'yes', 'on'].includes(normalized)) {
    return true
  }
  if (['0', 'false', 'no', 'off'].includes(normalized)) {
    return false
  }
  return defaultValue
}

export type SelfosMcpConfig = {
  /** Base URL of the SelfOS HTTP API (no trailing slash). Always local by default. */
  apiUrl: string
  /** When false, create/update/sync tools refuse to run. */
  allowWrites: boolean
  /** When false, delete tools refuse (even with confirm). */
  allowDeletes: boolean
  /**
   * When false, database wipe/import and other highly destructive ops refuse.
   * Requires confirm=true as well.
   */
  allowDangerous: boolean
  /**
   * When false (default), refuse non-loopback API URLs and bind HTTP MCP to 127.0.0.1 only.
   */
  localOnly: boolean
  /** Host for Streamable HTTP MCP transport. */
  mcpHost: string
  /** Port for Streamable HTTP MCP transport (make dev default 8072). */
  mcpPort: number
  /** Max records returned from list tools (client-side clamp). */
  listLimitDefault: number
  listLimitMax: number
}

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]', '0.0.0.0'])

export function isLoopbackHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '')
  if (LOCAL_HOSTS.has(h) || LOCAL_HOSTS.has(hostname.trim().toLowerCase())) {
    return true
  }
  // IPv4 loopback range 127.0.0.0/8
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) {
    return true
  }
  return false
}

export function assertLocalApiUrl(apiUrl: string, localOnly: boolean): void {
  if (!localOnly) {
    return
  }
  let parsed: URL
  try {
    parsed = new URL(apiUrl)
  } catch {
    throw new Error(
      `Invalid SELFOS_API_URL \`${apiUrl}\`. Use http://127.0.0.1:8070 for local make dev.`,
    )
  }
  if (!isLoopbackHostname(parsed.hostname)) {
    throw new Error(
      `SelfOS MCP is local-only: refused API host \`${parsed.hostname}\`. ` +
        `Use http://127.0.0.1:8070 (or set SELFOS_MCP_ALLOW_REMOTE=true to override).`,
    )
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported API protocol ${parsed.protocol}`)
  }
}

export function loadConfig(): SelfosMcpConfig {
  const backendPort = process.env.BACKEND_PORT?.trim() || '8070'
  const defaultApi = `http://127.0.0.1:${backendPort}`
  const apiUrl = (
    process.env.SELFOS_API_URL ??
    process.env.BACKEND_URL ??
    defaultApi
  ).replace(/\/+$/, '')

  // Prefer local-only; allow explicit override for advanced use.
  const localOnly = !envFlag('SELFOS_MCP_ALLOW_REMOTE', false)
  assertLocalApiUrl(apiUrl, localOnly)

  const mcpPort = Number.parseInt(process.env.MCP_PORT ?? '8072', 10)
  const mcpHostRaw = (process.env.MCP_HOST ?? '127.0.0.1').trim()
  const mcpHost = localOnly ? '127.0.0.1' : mcpHostRaw || '127.0.0.1'

  if (localOnly && !isLoopbackHostname(mcpHost)) {
    throw new Error(
      `MCP_HOST must be loopback when local-only (got \`${mcpHost}\`)`,
    )
  }

  return {
    apiUrl,
    allowWrites: envFlag('SELFOS_MCP_ALLOW_WRITES', true),
    allowDeletes: envFlag('SELFOS_MCP_ALLOW_DELETES', false),
    allowDangerous: envFlag('SELFOS_MCP_ALLOW_DANGEROUS', false),
    localOnly,
    mcpHost,
    mcpPort: Number.isFinite(mcpPort) && mcpPort > 0 ? mcpPort : 8072,
    listLimitDefault: 50,
    listLimitMax: 200,
  }
}
