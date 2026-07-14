/**
 * Credential / secret field redaction for all MCP tool results.
 *
 * Never expose provider or service credentials (API keys, tokens, secrets,
 * API base URLs, private keys, passwords, OAuth client material, etc.).
 */

const SENSITIVE_EXACT = new Set([
  // Generic API credentials
  'api_token',
  'api_key',
  'api_secret',
  'api_base',
  'api_base_url',
  'secret_api_key',
  'secret_key',
  'access_key',
  'access_token',
  'auth_token',
  'admin_token',
  'bearer_token',
  'refresh_token',
  'token',
  'secret',
  'authorization',
  'credentials',
  'credential',
  'passphrase',
  // Passwords / hashes
  'password',
  'password_hash',
  'ssh_password_hash',
  // Keys
  'private_key',
  'ssh_private_key',
  'key_value',
  'application_key',
  'application_secret',
  'consumer_key',
  // OAuth / Azure / similar
  'client_id',
  'client_secret',
  'totp_secret',
  'webhook_secret',
  // Opaque blobs that often embed secrets
  'raw_json',
])

const SENSITIVE_SUFFIXES = [
  '_secret',
  '_hash',
  '_token',
  '_password',
  '_private_key',
  '_api_key',
  '_api_secret',
  '_api_token',
  '_api_base',
  '_api_base_url',
  '_access_key',
  '_access_token',
  '_client_secret',
  '_client_id',
  '_refresh_token',
  '_passphrase',
]

export type RedactOptions = {
  /**
   * @deprecated Always redacted. Kept for call-site compatibility; has no effect.
   * Credentials must never leave MCP, including raw_json.
   */
  includeRawJson?: boolean
}

export function isSensitiveField(field: string): boolean {
  const f = field.toLowerCase().trim()
  if (!f) {
    return false
  }
  if (SENSITIVE_EXACT.has(f)) {
    return true
  }
  for (const suffix of SENSITIVE_SUFFIXES) {
    if (f.endsWith(suffix)) {
      return true
    }
  }
  return false
}

/** Deep-redact any JSON-like value (objects, arrays, nested). */
export function redactValue(
  value: unknown,
  _options?: RedactOptions,
): unknown {
  if (value === null || value === undefined) {
    return value
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, _options))
  }
  if (typeof value === 'object') {
    return redactRecord(value as Record<string, unknown>, _options)
  }
  return value
}

export function redactRecord(
  record: Record<string, unknown>,
  options?: RedactOptions,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, val] of Object.entries(record)) {
    if (isSensitiveField(key) && val !== null && val !== undefined && val !== '') {
      out[key] = '[redacted]'
      continue
    }
    if (val !== null && typeof val === 'object') {
      out[key] = redactValue(val, options)
      continue
    }
    out[key] = val
  }
  return out
}

export function redactRecords(
  records: Record<string, unknown>[],
  options?: RedactOptions,
): Record<string, unknown>[] {
  return records.map((r) => redactRecord(r, options))
}
