/** SelfOS-like entity ids for the demo fake backend. */

const PREFIX_BY_SECTION: Record<string, string> = {
  providers: 'prv',
  'provider-accounts': 'pac',
  'cloudflare-accounts': 'cfa',
  'linode-accounts': 'lna',
  'hetzner-accounts': 'hza',
  'ovh-accounts': 'ova',
  'azure-accounts': 'aza',
  'arvan-accounts': 'ava',
  blobs: 'blb',
  projects: 'prj',
  people: 'per',
  websites: 'web',
  'website-accounts': 'wac',
  domains: 'dom',
  'dns-records': 'dns',
  'domain-activities': 'dac',
  'porkbun-accounts': 'pba',
  servers: 'srv',
  'person-keys': 'key',
  'person-key-access': 'kxa',
  'server-access': 'sac',
  'server-services': 'ssv',
  'server-service-accounts': 'ssa',
  'server-systemd-units': 'ssu',
  'server-activities': 'sac',
  'domain-invoices': 'din',
  'server-invoices': 'sin',
  'hetzner-invoices': 'hin',
  subscriptions: 'sub',
  'subscription-invoices': 'sbi',
  payouts: 'pay',
  wallets: 'wal',
  'wallet-transactions': 'wtx',
  'exchange-rates': 'xrt',
  'server-projects': 'spj',
  'project-people': 'ppl',
  'project-domains': 'pdm',
  'project-dns-records': 'pdr',
  'hetzner-invoice-items': 'hii',
  'blob-references': 'fre',
  tags: 'tag',
  'tag-assignments': 'tas',
  'ssh-sessions': 'ssh',
}

function randomAlnum(length: number): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i]! % alphabet.length]
  }
  return out
}

export function prefixForSection(sectionId: string): string {
  return PREFIX_BY_SECTION[sectionId] ?? 'rec'
}

export function newEntityId(sectionId: string): string {
  const prefix = prefixForSection(sectionId)
  // Roughly matches backend flake-ish length without pulling snowflake code.
  return `${prefix}_00000000${Date.now().toString(36)}${randomAlnum(4)}`
}

export function nowIso(): string {
  return new Date().toISOString()
}
