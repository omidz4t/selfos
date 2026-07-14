import { apiGet, apiPost } from '@/lib/api'

export type WalletSyncResult = {
  wallet_id: string
  network: string
  address: string
  imported: number
  updated: number
  skipped: number
  native_balance?: string | null
  native_symbol?: string | null
  message: string
}

export type EnsurePersonWalletResult = {
  linked: boolean
  wallet: Record<string, unknown> | null
  message: string
}

export type PersonWalletsSyncResult = {
  wallets_synced: number
  imported: number
  updated: number
  skipped: number
  message: string
}

export function syncWallet(walletId: string) {
  return apiPost<WalletSyncResult>(`/api/v1/wallets/${walletId}/sync`, {})
}

export function ensurePersonWallet(personId: string) {
  return apiPost<EnsurePersonWalletResult>(
    `/api/v1/people/${personId}/ensure-wallet`,
    {},
  )
}

/** Link primary person address (if set), then sync history for all their wallets. */
export async function syncPersonWallets(
  personId: string,
): Promise<PersonWalletsSyncResult> {
  await ensurePersonWallet(personId)

  const wallets = await apiGet<Record<string, unknown>[]>(
    `/api/v1/wallets?person_id=${encodeURIComponent(personId)}`,
  )

  let imported = 0
  let updated = 0
  let skipped = 0
  let walletsSynced = 0
  const errors: string[] = []

  for (const wallet of wallets) {
    const id = typeof wallet.id === 'string' ? wallet.id : ''
    if (!id) {
      continue
    }
    try {
      const result = await syncWallet(id)
      walletsSynced += 1
      imported += result.imported
      updated += result.updated
      skipped += result.skipped
    } catch (error) {
      errors.push(
        error instanceof Error ? error.message : `Failed to sync wallet ${id}`,
      )
    }
  }

  if (wallets.length === 0) {
    return {
      wallets_synced: 0,
      imported: 0,
      updated: 0,
      skipped: 0,
      message:
        'No wallets to sync. Set wallet network + address on this person, or add a wallet.',
    }
  }

  if (walletsSynced === 0 && errors.length > 0) {
    throw new Error(errors[0] ?? 'Failed to sync wallets')
  }

  return {
    wallets_synced: walletsSynced,
    imported,
    updated,
    skipped,
    message:
      errors.length > 0
        ? `Synced ${walletsSynced}/${wallets.length} wallets (${imported} new). Some failed: ${errors[0]}`
        : `Synced ${walletsSynced} wallet(s): ${imported} new, ${updated} updated`,
  }
}

export type WalletNetworkOption = {
  value: string
  label: string
  /** Currency / token code for {@link CurrencyIcon} / cryptocurrency-icons. */
  iconCode: string
  /** Extra search keywords (symbols, aliases). */
  keywords?: string[]
}

export const WALLET_NETWORKS: readonly WalletNetworkOption[] = [
  {
    value: 'bitcoin',
    label: 'Bitcoin',
    iconCode: 'BTC',
    keywords: ['btc'],
  },
  {
    value: 'bitcoin-cash',
    label: 'Bitcoin Cash',
    iconCode: 'BCH',
    keywords: ['bch', 'bitcoincash', 'bcash'],
  },
  {
    value: 'litecoin',
    label: 'Litecoin',
    iconCode: 'LTC',
    keywords: ['ltc'],
  },
  {
    value: 'dogecoin',
    label: 'Dogecoin',
    iconCode: 'DOGE',
    keywords: ['doge'],
  },
  {
    value: 'ethereum',
    label: 'Ethereum',
    iconCode: 'ETH',
    keywords: ['eth'],
  },
  {
    value: 'polygon',
    label: 'Polygon',
    iconCode: 'MATIC',
    keywords: ['matic', 'pol'],
  },
  {
    value: 'arbitrum',
    label: 'Arbitrum',
    iconCode: 'ARB',
    keywords: ['arb', 'eth'],
  },
  {
    value: 'optimism',
    label: 'Optimism',
    iconCode: 'OP',
    keywords: ['op', 'eth'],
  },
  {
    value: 'base',
    label: 'Base',
    iconCode: 'ETH',
    keywords: ['coinbase', 'eth'],
  },
  {
    value: 'bsc',
    label: 'BNB Smart Chain',
    iconCode: 'BNB',
    keywords: ['bnb', 'bsc', 'binance'],
  },
  {
    value: 'avalanche',
    label: 'Avalanche',
    iconCode: 'AVAX',
    keywords: ['avax'],
  },
  {
    value: 'solana',
    label: 'Solana',
    iconCode: 'SOL',
    keywords: ['sol'],
  },
  {
    value: 'tron',
    label: 'Tron',
    iconCode: 'TRX',
    keywords: ['trx'],
  },
  {
    value: 'ton',
    label: 'TON',
    iconCode: 'TON',
    keywords: ['toncoin'],
  },
  {
    value: 'sui',
    label: 'Sui',
    iconCode: 'SUI',
    keywords: [],
  },
  {
    value: 'cosmos',
    label: 'Cosmos',
    iconCode: 'ATOM',
    keywords: ['atom'],
  },
  {
    value: 'near',
    label: 'NEAR',
    iconCode: 'NEAR',
    keywords: [],
  },
] as const

export function networkLabel(network: string): string {
  const found = WALLET_NETWORKS.find((item) => item.value === network)
  return found?.label ?? network
}

/** Icon currency code for a wallet network (CDN logo / monogram). */
export function networkIconCode(network: string): string {
  const found = WALLET_NETWORKS.find((item) => item.value === network)
  if (found) {
    return found.iconCode
  }
  const trimmed = network.trim()
  return trimmed ? trimmed.slice(0, 4).toUpperCase() : '?'
}

export function findWalletNetwork(
  network: string,
): WalletNetworkOption | undefined {
  return WALLET_NETWORKS.find((item) => item.value === network)
}
