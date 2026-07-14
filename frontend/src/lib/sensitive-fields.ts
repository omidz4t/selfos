const SENSITIVE_FIELDS = new Set([
  'api_token',
  'api_key',
  'secret_api_key',
  'api_secret',
  'totp_secret',
  'password_hash',
  'ssh_password_hash',
  'key_value',
  'application_secret',
  'consumer_key',
  'refresh_token',
  'admin_token',
])

export function isSensitiveField(field: string): boolean {
  if (SENSITIVE_FIELDS.has(field)) {
    return true
  }
  return field.endsWith('_secret') || field.endsWith('_hash')
}

export function formatSecretDisplay(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '—'
  }
  return '••••••••'
}

export function redactSensitiveRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const redacted: Record<string, unknown> = { ...record }
  for (const key of Object.keys(redacted)) {
    if (isSensitiveField(key) && redacted[key] !== null && redacted[key] !== '') {
      redacted[key] = '[redacted]'
    }
  }
  return redacted
}