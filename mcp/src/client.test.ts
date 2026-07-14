import { describe, expect, test } from 'bun:test'
import {
  isSensitiveField,
  redactRecord,
  redactValue,
} from './redact.ts'
import { findSection, requireSection } from './sections.ts'
import { loadConfig } from './config.ts'

describe('sections', () => {
  test('finds wallets section', () => {
    const section = findSection('wallets')
    expect(section?.path).toBe('/api/v1/wallets')
    expect(section?.group).toBe('Finance')
  })

  test('finds payouts section', () => {
    const section = findSection('payouts')
    expect(section?.path).toBe('/api/v1/payouts')
    expect(section?.group).toBe('Finance')
    expect(section?.taggableType).toBe('payouts')
  })

  test('requireSection throws on unknown', () => {
    expect(() => requireSection('not-a-section')).toThrow(/Unknown section/)
  })
})

describe('redact', () => {
  test('redacts secrets and raw_json always', () => {
    const out = redactRecord({
      id: 'x',
      api_key: 'secret',
      raw_json: '{"a":1}',
      name: 'ok',
    })
    expect(out.api_key).toBe('[redacted]')
    expect(out.raw_json).toBe('[redacted]')
    expect(out.name).toBe('ok')
  })

  test('includeRawJson option cannot unmask credentials', () => {
    const out = redactRecord(
      { raw_json: '{"a":1}', api_token: 't' },
      { includeRawJson: true },
    )
    expect(out.raw_json).toBe('[redacted]')
    expect(out.api_token).toBe('[redacted]')
  })

  test('redacts all provider credential field names', () => {
    const out = redactRecord({
      id: 'acc-1',
      account_email: 'ops@example.com',
      api_token: 'cf-token',
      api_key: 'cf-key',
      secret_api_key: 'pb-secret',
      api_secret: 'old-secret',
      api_base_url: 'https://api.example.com/v4',
      application_key: 'ovh-app',
      application_secret: 'ovh-secret',
      consumer_key: 'ovh-ck',
      client_id: 'azure-client',
      client_secret: 'azure-secret',
      refresh_token: 'rt',
      totp_secret: 'otp',
      webhook_secret: 'wh',
      key_value: '-----BEGIN OPENSSH PRIVATE KEY-----',
      private_key: 'pk',
      password: 'hunter2',
      password_hash: 'hash',
      is_active: true,
    })
    expect(out.account_email).toBe('ops@example.com')
    expect(out.is_active).toBe(true)
    expect(out.id).toBe('acc-1')
    for (const key of [
      'api_token',
      'api_key',
      'secret_api_key',
      'api_secret',
      'api_base_url',
      'application_key',
      'application_secret',
      'consumer_key',
      'client_id',
      'client_secret',
      'refresh_token',
      'totp_secret',
      'webhook_secret',
      'key_value',
      'private_key',
      'password',
      'password_hash',
    ]) {
      expect(out[key]).toBe('[redacted]')
    }
  })

  test('redacts nested objects and arrays', () => {
    const out = redactValue({
      account: {
        name: 'linode',
        api_token: 'nested-secret',
        children: [{ api_key: 'child-key', label: 'a' }],
      },
      list: [{ api_base_url: 'https://secret.api' }],
    }) as Record<string, unknown>
    const account = out.account as Record<string, unknown>
    expect(account.name).toBe('linode')
    expect(account.api_token).toBe('[redacted]')
    const children = account.children as Record<string, unknown>[]
    expect(children[0].api_key).toBe('[redacted]')
    expect(children[0].label).toBe('a')
    const list = out.list as Record<string, unknown>[]
    expect(list[0].api_base_url).toBe('[redacted]')
  })

  test('suffix patterns catch custom credential fields', () => {
    expect(isSensitiveField('custom_api_token')).toBe(true)
    expect(isSensitiveField('foo_password')).toBe(true)
    expect(isSensitiveField('my_client_secret')).toBe(true)
    expect(isSensitiveField('account_email')).toBe(false)
    expect(isSensitiveField('name')).toBe(false)
    expect(isSensitiveField('project_id')).toBe(false)
  })
})

describe('config', () => {
  test('defaults api url to loopback', () => {
    const prev = process.env.SELFOS_API_URL
    const prevRemote = process.env.SELFOS_MCP_ALLOW_REMOTE
    delete process.env.SELFOS_API_URL
    delete process.env.BACKEND_URL
    delete process.env.SELFOS_MCP_ALLOW_REMOTE
    const cfg = loadConfig()
    expect(cfg.apiUrl).toBe('http://127.0.0.1:8070')
    expect(cfg.allowDeletes).toBe(false)
    expect(cfg.allowDangerous).toBe(false)
    expect(cfg.localOnly).toBe(true)
    expect(cfg.mcpHost).toBe('127.0.0.1')
    if (prev !== undefined) process.env.SELFOS_API_URL = prev
    if (prevRemote !== undefined) process.env.SELFOS_MCP_ALLOW_REMOTE = prevRemote
  })

  test('refuses non-local API URL when local-only', () => {
    const prev = process.env.SELFOS_API_URL
    const prevRemote = process.env.SELFOS_MCP_ALLOW_REMOTE
    process.env.SELFOS_API_URL = 'http://example.com:8070'
    delete process.env.SELFOS_MCP_ALLOW_REMOTE
    expect(() => loadConfig()).toThrow(/local-only/)
    if (prev !== undefined) process.env.SELFOS_API_URL = prev
    else delete process.env.SELFOS_API_URL
    if (prevRemote !== undefined) process.env.SELFOS_MCP_ALLOW_REMOTE = prevRemote
  })
})

describe('catalog', () => {
  test('has substantial custom endpoint coverage', async () => {
    const { CUSTOM_ENDPOINTS } = await import('./catalog.ts')
    expect(CUSTOM_ENDPOINTS.length).toBeGreaterThan(100)
    const methods = new Set(CUSTOM_ENDPOINTS.map((e) => e.method))
    expect(methods.has('GET')).toBe(true)
    expect(methods.has('POST')).toBe(true)
  })
})
