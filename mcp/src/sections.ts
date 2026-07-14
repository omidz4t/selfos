/**
 * Section registry mirrored from frontend/src/sections.ts.
 * Keep in sync when adding entities (or generate later from OpenAPI).
 */

export type Section = {
  id: string
  title: string
  path: string
  group: string
  taggableType?: string
}

export const SECTIONS: Section[] = [
  { id: 'providers', title: 'Providers', path: '/api/v1/providers', group: 'Core', taggableType: 'providers' },
  { id: 'provider-accounts', title: 'Provider Accounts', path: '/api/v1/provider-accounts', group: 'Core', taggableType: 'provider_accounts' },
  { id: 'cloudflare-accounts', title: 'Cloudflare Accounts', path: '/api/v1/cloudflare-accounts', group: 'Core', taggableType: 'cloudflare_accounts' },
  { id: 'linode-accounts', title: 'Linode Accounts', path: '/api/v1/linode-accounts', group: 'Core', taggableType: 'linode_accounts' },
  { id: 'hetzner-accounts', title: 'Hetzner Accounts', path: '/api/v1/hetzner-accounts', group: 'Core', taggableType: 'hetzner_accounts' },
  { id: 'ovh-accounts', title: 'Ovh Accounts', path: '/api/v1/ovh-accounts', group: 'Core', taggableType: 'ovh_accounts' },
  { id: 'azure-accounts', title: 'Azure Accounts', path: '/api/v1/azure-accounts', group: 'Core', taggableType: 'azure_accounts' },
  { id: 'arvan-accounts', title: 'Arvan Accounts', path: '/api/v1/arvan-accounts', group: 'Core', taggableType: 'arvan_accounts' },
  { id: 'blobs', title: 'Blob Manager', path: '/api/v1/blobs', group: 'Core', taggableType: 'blobs' },
  { id: 'projects', title: 'Projects', path: '/api/v1/projects', group: 'Core', taggableType: 'projects' },
  { id: 'people', title: 'People', path: '/api/v1/people', group: 'People', taggableType: 'people' },
  { id: 'websites', title: 'Websites', path: '/api/v1/websites', group: 'Websites', taggableType: 'websites' },
  { id: 'website-accounts', title: 'Website Accounts', path: '/api/v1/website-accounts', group: 'Websites', taggableType: 'website_accounts' },
  { id: 'domains', title: 'Domains', path: '/api/v1/domains', group: 'Domains', taggableType: 'domains' },
  { id: 'dns-records', title: 'Dns Records', path: '/api/v1/dns-records', group: 'Domains', taggableType: 'dns_records' },
  { id: 'domain-activities', title: 'Domain Activities', path: '/api/v1/domain-activities', group: 'Domains', taggableType: 'domain_activities' },
  { id: 'porkbun-accounts', title: 'Porkbun Accounts', path: '/api/v1/porkbun-accounts', group: 'Domains', taggableType: 'porkbun_accounts' },
  { id: 'servers', title: 'Servers', path: '/api/v1/servers', group: 'Servers', taggableType: 'servers' },
  { id: 'person-keys', title: 'Managed Keys', path: '/api/v1/person-keys', group: 'Servers', taggableType: 'person_keys' },
  { id: 'person-key-access', title: 'Key Access', path: '/api/v1/person-key-access', group: 'Servers', taggableType: 'person_key_access' },
  { id: 'server-access', title: 'Server Access', path: '/api/v1/server-access', group: 'Servers', taggableType: 'server_access' },
  { id: 'server-services', title: 'Server Services', path: '/api/v1/server-services', group: 'Servers', taggableType: 'server_services' },
  { id: 'server-service-accounts', title: 'Service Accounts', path: '/api/v1/server-service-accounts', group: 'Servers', taggableType: 'server_service_accounts' },
  { id: 'server-systemd-units', title: 'Systemd Units', path: '/api/v1/server-systemd-units', group: 'Servers', taggableType: 'server_systemd_units' },
  { id: 'server-activities', title: 'Server Activities', path: '/api/v1/server-activities', group: 'Servers', taggableType: 'server_activities' },
  { id: 'domain-invoices', title: 'Domain Invoices', path: '/api/v1/domain-invoices', group: 'Finance', taggableType: 'domain_invoices' },
  { id: 'server-invoices', title: 'Server Invoices', path: '/api/v1/server-invoices', group: 'Finance', taggableType: 'server_invoices' },
  { id: 'hetzner-invoices', title: 'Hetzner Invoices', path: '/api/v1/hetzner-invoices', group: 'Finance', taggableType: 'hetzner_invoices' },
  { id: 'subscriptions', title: 'Subscriptions', path: '/api/v1/subscriptions', group: 'Finance', taggableType: 'subscriptions' },
  { id: 'subscription-invoices', title: 'Subscription Invoices', path: '/api/v1/subscription-invoices', group: 'Finance', taggableType: 'subscription_invoices' },
  { id: 'payouts', title: 'Payouts', path: '/api/v1/payouts', group: 'Finance', taggableType: 'payouts' },
  { id: 'wallets', title: 'Wallets', path: '/api/v1/wallets', group: 'Finance', taggableType: 'wallets' },
  { id: 'wallet-transactions', title: 'Wallet Transactions', path: '/api/v1/wallet-transactions', group: 'Finance', taggableType: 'wallet_transactions' },
  { id: 'exchange-rates', title: 'Exchange Rates', path: '/api/v1/exchange-rates', group: 'Finance', taggableType: 'exchange_rates' },
  { id: 'server-projects', title: 'Server Projects', path: '/api/v1/server-projects', group: 'Relations' },
  { id: 'project-people', title: 'Project People', path: '/api/v1/project-people', group: 'Relations' },
  { id: 'project-domains', title: 'Project Domains', path: '/api/v1/project-domains', group: 'Relations' },
  { id: 'project-dns-records', title: 'Project Dns Records', path: '/api/v1/project-dns-records', group: 'Relations' },
  { id: 'hetzner-invoice-items', title: 'Hetzner Invoice Items', path: '/api/v1/hetzner-invoice-items', group: 'Relations' },
  { id: 'blob-references', title: 'Blob References', path: '/api/v1/blob-references', group: 'Relations', taggableType: 'blob_references' },
  { id: 'tags', title: 'Tags', path: '/api/v1/tags', group: 'Meta' },
  { id: 'tag-assignments', title: 'Tag Assignments', path: '/api/v1/tag-assignments', group: 'Meta' },
]

const byId = new Map(SECTIONS.map((s) => [s.id, s]))

export function findSection(id: string): Section | undefined {
  return byId.get(id)
}

export function requireSection(id: string): Section {
  const section = findSection(id)
  if (!section) {
    const known = SECTIONS.map((s) => s.id).join(', ')
    throw new Error(`Unknown section \`${id}\`. Known: ${known}`)
  }
  return section
}

export function sectionIds(): string[] {
  return SECTIONS.map((s) => s.id)
}
