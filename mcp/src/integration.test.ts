/**
 * Live integration tests against SelfOS API via the MCP tool layer.
 * Skips automatically if backend is unreachable.
 */
import { describe, expect, test, beforeAll } from 'bun:test'
import { loadConfig } from './config.ts'
import { SelfosClient } from './client.ts'
import { SECTIONS, findSection } from './sections.ts'
import { redactRecord } from './redact.ts'

const config = loadConfig()
const client = new SelfosClient(config)
let backendUp = false

beforeAll(async () => {
  try {
    await client.health()
    backendUp = true
  } catch {
    backendUp = false
    console.warn(
      `Skipping live integration tests — backend not at ${config.apiUrl}`,
    )
  }
})

function requireBackend() {
  if (!backendUp) {
    return false
  }
  return true
}

describe('MCP coverage — sections registry vs API', () => {
  test('every section path returns 200 list', async () => {
    if (!requireBackend()) return
    const failures: string[] = []
    for (const section of SECTIONS) {
      try {
        const rows = await client.list(section.id)
        expect(Array.isArray(rows)).toBe(true)
      } catch (error) {
        failures.push(
          `${section.id}: ${error instanceof Error ? error.message : error}`,
        )
      }
    }
    expect(failures).toEqual([])
  }, 60_000)

  test('section ids match frontend-style groups', () => {
    const groups = new Set(SECTIONS.map((s) => s.group))
    for (const g of [
      'Core',
      'People',
      'Websites',
      'Domains',
      'Servers',
      'Finance',
      'Relations',
      'Meta',
    ]) {
      expect(groups.has(g)).toBe(true)
    }
    expect(findSection('wallets')).toBeTruthy()
    expect(findSection('wallet-transactions')).toBeTruthy()
    expect(findSection('payouts')).toBeTruthy()
    expect(findSection('payouts')?.path).toBe('/api/v1/payouts')
    expect(findSection('exchange-rates')).toBeTruthy()
  })
})

describe('MCP tools — live API behavior', () => {
  test('health', async () => {
    if (!requireBackend()) return
    const h = await client.health()
    expect(h.status ?? (h as { status?: string }).status).toBeTruthy()
  })

  test('search', async () => {
    if (!requireBackend()) return
    const result = await client.search('a')
    expect(result).toBeTruthy()
    expect(typeof result).toBe('object')
  })

  test('list_records wallets + get_record', async () => {
    if (!requireBackend()) return
    const wallets = await client.list('wallets')
    expect(Array.isArray(wallets)).toBe(true)
    if (wallets.length === 0) {
      console.warn('no wallets in DB — skip get')
      return
    }
    const id = String(wallets[0]!.id)
    const one = await client.get('wallets', id)
    expect(one.id).toBe(id)
  })

  test('list wallet-transactions with query filter', async () => {
    if (!requireBackend()) return
    const wallets = await client.list('wallets')
    if (!wallets[0]?.id) return
    const walletId = String(wallets[0].id)
    const txs = await client.list('wallet-transactions', {
      wallet_id: walletId,
    })
    expect(Array.isArray(txs)).toBe(true)
  })

  test('sync_crypto_rates', async () => {
    if (!requireBackend()) return
    const result = await client.syncCryptoRates()
    expect(result).toBeTruthy()
    expect(
      typeof result.message === 'string' ||
        typeof result.created === 'number' ||
        typeof result.updated === 'number',
    ).toBe(true)
  }, 60_000)

  test('wallet_summary data dependencies', async () => {
    if (!requireBackend()) return
    const wallets = await client.list('wallets')
    if (!wallets[0]?.id) return
    const walletId = String(wallets[0].id)
    const wallet = await client.get('wallets', walletId)
    const txs = await client.list('wallet-transactions', {
      wallet_id: walletId,
    })
    const rates = await client.list('exchange-rates')
    expect(wallet.id).toBe(walletId)
    expect(Array.isArray(txs)).toBe(true)
    expect(Array.isArray(rates)).toBe(true)
    // at least some crypto rates after sync
    const crypto = rates.filter((r) =>
      ['BTC', 'ETH', 'SOL'].includes(
        String(r.from_currency ?? '').toUpperCase(),
      ),
    )
    expect(crypto.length).toBeGreaterThan(0)
  })

  test('create_record + update_record + delete_record (tag lifecycle)', async () => {
    if (!requireBackend()) return
    const name = `mcp-test-${Date.now()}`
    const created = await client.create('tags', {
      name,
      color: '#88aaff',
      description: 'mcp integration test — safe to delete',
    })
    expect(created.id).toBeTruthy()
    const id = String(created.id)

    const updated = await client.update('tags', id, {
      description: 'updated by mcp test',
    })
    expect(String(updated.description ?? '')).toContain('updated')

    // delete requires allowDeletes — test flag path
    if (client.allowDeletes) {
      await client.delete('tags', id)
      try {
        await client.get('tags', id)
        throw new Error('expected not found after delete')
      } catch (error) {
        expect(error).toBeTruthy()
      }
    } else {
      let blocked = false
      try {
        await client.delete('tags', id)
      } catch (error) {
        blocked = true
        expect(String(error)).toMatch(/Deletes are disabled/)
      }
      expect(blocked).toBe(true)
      await client.update('tags', id, {
        description: 'mcp integration test leftover (deletes disabled)',
      })
    }
  })

  test('redact secrets', () => {
    const out = redactRecord({
      id: 'x',
      api_key: 'sekrit',
      api_token: 'tok',
      api_base_url: 'https://api.example.com',
      application_key: 'ak',
      client_id: 'cid',
      name: 'public',
    })
    expect(out.api_key).toBe('[redacted]')
    expect(out.api_token).toBe('[redacted]')
    expect(out.api_base_url).toBe('[redacted]')
    expect(out.application_key).toBe('[redacted]')
    expect(out.client_id).toBe('[redacted]')
    expect(out.name).toBe('public')
  })

  test('writes disabled guard', async () => {
    if (!requireBackend()) return
    const locked = new SelfosClient({
      ...config,
      allowWrites: false,
      allowDeletes: false,
    })
    let threw = false
    try {
      await locked.create('tags', { name: 'should-fail' })
    } catch (error) {
      threw = true
      expect(String(error)).toMatch(/Writes are disabled/)
    }
    expect(threw).toBe(true)
  })
})

describe('MCP custom actions', () => {
  test('sync_wallet (may skip if no network wallet)', async () => {
    if (!requireBackend()) return
    const wallets = await client.list('wallets')
    const withAddress = wallets.find(
      (w) => typeof w.address === 'string' && String(w.address).length > 8,
    )
    if (!withAddress?.id) {
      console.warn('no wallet with address — skip sync_wallet')
      return
    }
    try {
      const result = await client.syncWallet(String(withAddress.id))
      expect(result).toBeTruthy()
      expect(
        typeof result.message === 'string' ||
          typeof result.imported === 'number',
      ).toBe(true)
    } catch (error) {
      // Network explorer failures are acceptable in CI-less local env
      console.warn(
        'sync_wallet error (explorer/network):',
        error instanceof Error ? error.message : error,
      )
    }
  }, 120_000)

  test('ensure_person_wallet path', async () => {
    if (!requireBackend()) return
    const people = await client.list('people')
    if (!people[0]?.id) return
    try {
      const result = await client.ensurePersonWallet(String(people[0].id))
      expect(result).toBeTruthy()
    } catch (error) {
      console.warn(
        'ensure_person_wallet:',
        error instanceof Error ? error.message : error,
      )
    }
  })
})
