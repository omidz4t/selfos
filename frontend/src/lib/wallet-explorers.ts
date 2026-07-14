/** Default block explorers per network (address + transaction). */

const NETWORK_ALIASES: Record<string, string> = {
  btc: 'bitcoin',
  bch: 'bitcoin-cash',
  bitcoincash: 'bitcoin-cash',
  bitcoin_cash: 'bitcoin-cash',
  bcash: 'bitcoin-cash',
  eth: 'ethereum',
  matic: 'polygon',
  pol: 'polygon',
  arb: 'arbitrum',
  op: 'optimism',
  bnb: 'bsc',
  binance: 'bsc',
  avax: 'avalanche',
  sol: 'solana',
  trx: 'tron',
  toncoin: 'ton',
  atom: 'cosmos',
}

export function normalizeNetwork(network: string): string {
  const key = network.trim().toLowerCase()
  return NETWORK_ALIASES[key] ?? key
}

export function defaultExplorerAddressUrl(
  network: string,
  address: string,
): string | null {
  const addr = address.trim()
  if (!addr) {
    return null
  }
  switch (normalizeNetwork(network)) {
    case 'bitcoin':
      return `https://mempool.space/address/${addr}`
    case 'bitcoin-cash':
      return `https://blockchair.com/bitcoin-cash/address/${addr}`
    case 'litecoin':
      return `https://blockchair.com/litecoin/address/${addr}`
    case 'dogecoin':
      return `https://blockchair.com/dogecoin/address/${addr}`
    case 'ethereum':
      return `https://etherscan.io/address/${addr}`
    case 'polygon':
      return `https://polygonscan.com/address/${addr}`
    case 'arbitrum':
      return `https://arbiscan.io/address/${addr}`
    case 'optimism':
      return `https://optimistic.etherscan.io/address/${addr}`
    case 'base':
      return `https://basescan.org/address/${addr}`
    case 'bsc':
      return `https://bscscan.com/address/${addr}`
    case 'avalanche':
      return `https://snowtrace.io/address/${addr}`
    case 'solana':
      return `https://solscan.io/account/${addr}`
    case 'tron':
      return `https://tronscan.org/#/address/${addr}`
    case 'ton':
      return `https://tonviewer.com/${addr}`
    case 'sui':
      return `https://suiscan.xyz/mainnet/account/${addr}`
    case 'cosmos':
      return `https://www.mintscan.io/cosmos/address/${addr}`
    case 'near':
      return `https://nearblocks.io/address/${addr}`
    default:
      return null
  }
}

export function defaultExplorerTxUrl(
  network: string,
  txHash: string,
): string | null {
  const hash = txHash.trim()
  if (!hash) {
    return null
  }
  switch (normalizeNetwork(network)) {
    case 'bitcoin':
      return `https://mempool.space/tx/${hash}`
    case 'bitcoin-cash':
      return `https://blockchair.com/bitcoin-cash/transaction/${hash}`
    case 'litecoin':
      return `https://blockchair.com/litecoin/transaction/${hash}`
    case 'dogecoin':
      return `https://blockchair.com/dogecoin/transaction/${hash}`
    case 'ethereum':
      return `https://etherscan.io/tx/${hash}`
    case 'polygon':
      return `https://polygonscan.com/tx/${hash}`
    case 'arbitrum':
      return `https://arbiscan.io/tx/${hash}`
    case 'optimism':
      return `https://optimistic.etherscan.io/tx/${hash}`
    case 'base':
      return `https://basescan.org/tx/${hash}`
    case 'bsc':
      return `https://bscscan.com/tx/${hash}`
    case 'avalanche':
      return `https://snowtrace.io/tx/${hash}`
    case 'solana':
      return `https://solscan.io/tx/${hash}`
    case 'tron':
      return `https://tronscan.org/#/transaction/${hash}`
    case 'ton':
      return `https://tonviewer.com/transaction/${hash}`
    case 'sui':
      return `https://suiscan.xyz/mainnet/tx/${hash}`
    case 'cosmos':
      return `https://www.mintscan.io/cosmos/tx/${hash}`
    case 'near':
      return `https://nearblocks.io/txns/${hash}`
    default:
      return null
  }
}

/** Prefer stored URL; otherwise build a network default. */
export function resolveExplorerAddressUrl(
  network: string | null | undefined,
  address: string | null | undefined,
  storedUrl?: string | null,
): string | null {
  const stored = storedUrl?.trim()
  if (stored) {
    return stored
  }
  if (!network || !address) {
    return null
  }
  return defaultExplorerAddressUrl(network, address)
}

export function resolveExplorerTxUrl(
  network: string | null | undefined,
  txHash: string | null | undefined,
  storedUrl?: string | null,
): string | null {
  const stored = storedUrl?.trim()
  if (stored) {
    return stored
  }
  if (!network || !txHash) {
    return null
  }
  return defaultExplorerTxUrl(network, txHash)
}
