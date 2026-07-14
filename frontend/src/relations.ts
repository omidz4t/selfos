export type RelationConfig = {
  path: string
  labelFields: string[]
}

export type TaggableType = {
  value: string
  label: string
  path: string
  labelFields: string[]
}

export const fieldRelations: Record<string, RelationConfig> = {
  provider_id: { path: '/api/v1/providers', labelFields: ['name'] },
  provider_account_id: { path: '/api/v1/provider-accounts', labelFields: ['account_name', 'account_email'] },
  person_id: { path: '/api/v1/people', labelFields: ['full_name', 'email'] },
  website_id: { path: '/api/v1/websites', labelFields: ['name'] },
  owner_person_id: { path: '/api/v1/people', labelFields: ['full_name', 'email'] },
  purchased_for_person_id: { path: '/api/v1/people', labelFields: ['full_name', 'email'] },
  purchased_from_website_id: { path: '/api/v1/websites', labelFields: ['name'] },
  managed_by_website_id: { path: '/api/v1/websites', labelFields: ['name'] },
  registrar_provider_account_id: { path: '/api/v1/provider-accounts', labelFields: ['account_name', 'account_email'] },
  cloudflare_account_id: { path: '/api/v1/cloudflare-accounts', labelFields: ['account_email'] },
  porkbun_account_id: { path: '/api/v1/porkbun-accounts', labelFields: ['account_email', 'account_name'] },
  linode_account_id: { path: '/api/v1/linode-accounts', labelFields: ['account_email'] },
  hetzner_account_id: { path: '/api/v1/hetzner-accounts', labelFields: ['account_email', 'account_name'] },
  ovh_account_id: { path: '/api/v1/ovh-accounts', labelFields: ['account_email', 'account_name'] },
  azure_account_id: { path: '/api/v1/azure-accounts', labelFields: ['account_email', 'account_name', 'subscription_name'] },
  arvan_account_id: { path: '/api/v1/arvan-accounts', labelFields: ['account_email', 'account_name'] },
  hetzner_invoice_id: { path: '/api/v1/hetzner-invoices', labelFields: ['invoice_number', 'invoice_date', 'total_incl_vat'] },
  domain_id: { path: '/api/v1/domains', labelFields: ['name'] },
  dns_record_id: { path: '/api/v1/dns-records', labelFields: ['full_hostname', 'host', 'value'] },
  server_id: { path: '/api/v1/servers', labelFields: ['name', 'hostname'] },
  project_id: { path: '/api/v1/projects', labelFields: ['name'] },
  key_id: { path: '/api/v1/person-keys', labelFields: ['key_name', 'key_type'] },
  default_key_id: { path: '/api/v1/person-keys', labelFields: ['key_name', 'key_type'] },
  server_service_id: { path: '/api/v1/server-services', labelFields: ['service_name'] },
  tag_id: { path: '/api/v1/tags', labelFields: ['name'] },
  blob_id: { path: '/api/v1/blobs', labelFields: ['original_filename'] },
  photo_blob_id: { path: '/api/v1/blobs', labelFields: ['original_filename'] },
  website_account_id: { path: '/api/v1/website-accounts', labelFields: ['account_name', 'username'] },
  subscription_id: { path: '/api/v1/subscriptions', labelFields: ['name', 'category', 'billing_cycle'] },
  payout_id: { path: '/api/v1/payouts', labelFields: ['name', 'amount', 'frequency'] },
  wallet_id: { path: '/api/v1/wallets', labelFields: ['name', 'network', 'address'] },
}

export const taggableTypes: TaggableType[] = [
  { value: 'providers', label: 'Providers', path: '/api/v1/providers', labelFields: ['name'] },
  { value: 'provider_accounts', label: 'Provider Accounts', path: '/api/v1/provider-accounts', labelFields: ['account_name', 'account_email'] },
  { value: 'cloudflare_accounts', label: 'Cloudflare Accounts', path: '/api/v1/cloudflare-accounts', labelFields: ['account_email'] },
  { value: 'porkbun_accounts', label: 'Porkbun Accounts', path: '/api/v1/porkbun-accounts', labelFields: ['account_email', 'account_name'] },
  { value: 'linode_accounts', label: 'Linode Accounts', path: '/api/v1/linode-accounts', labelFields: ['account_email'] },
  { value: 'hetzner_accounts', label: 'Hetzner Accounts', path: '/api/v1/hetzner-accounts', labelFields: ['account_email', 'account_name'] },
  { value: 'ovh_accounts', label: 'Ovh Accounts', path: '/api/v1/ovh-accounts', labelFields: ['account_email', 'account_name'] },
  { value: 'azure_accounts', label: 'Azure Accounts', path: '/api/v1/azure-accounts', labelFields: ['account_email', 'account_name', 'subscription_name'] },
  { value: 'arvan_accounts', label: 'Arvan Accounts', path: '/api/v1/arvan-accounts', labelFields: ['account_email', 'account_name'] },
  { value: 'projects', label: 'Projects', path: '/api/v1/projects', labelFields: ['name'] },
  { value: 'people', label: 'People', path: '/api/v1/people', labelFields: ['full_name', 'email'] },
  { value: 'person_keys', label: 'Managed Keys', path: '/api/v1/person-keys', labelFields: ['key_name', 'key_type'] },
  { value: 'person_key_access', label: 'Key Access', path: '/api/v1/person-key-access', labelFields: ['access_role'] },
  { value: 'websites', label: 'Websites', path: '/api/v1/websites', labelFields: ['name'] },
  { value: 'website_accounts', label: 'Website Accounts', path: '/api/v1/website-accounts', labelFields: ['account_name'] },
  { value: 'servers', label: 'Servers', path: '/api/v1/servers', labelFields: ['name', 'hostname'] },
  { value: 'domains', label: 'Domains', path: '/api/v1/domains', labelFields: ['name'] },
  { value: 'dns_records', label: 'Dns Records', path: '/api/v1/dns-records', labelFields: ['full_hostname', 'host', 'value'] },
  { value: 'domain_activities', label: 'Domain Activities', path: '/api/v1/domain-activities', labelFields: ['action_type', 'description'] },
  { value: 'domain_invoices', label: 'Domain Invoices', path: '/api/v1/domain-invoices', labelFields: ['invoice_number', 'description'] },
  { value: 'server_access', label: 'Server Access', path: '/api/v1/server-access', labelFields: ['username', 'access_method'] },
  { value: 'server_services', label: 'Server Services', path: '/api/v1/server-services', labelFields: ['service_name'] },
  { value: 'server_service_accounts', label: 'Service Accounts', path: '/api/v1/server-service-accounts', labelFields: ['account_name'] },
  { value: 'server_systemd_units', label: 'Systemd Units', path: '/api/v1/server-systemd-units', labelFields: ['unit_name'] },
  { value: 'server_invoices', label: 'Server Invoices', path: '/api/v1/server-invoices', labelFields: ['invoice_number', 'description'] },
  { value: 'hetzner_invoices', label: 'Hetzner Invoices', path: '/api/v1/hetzner-invoices', labelFields: ['invoice_number', 'invoice_date', 'total_incl_vat'] },
  { value: 'blobs', label: 'Blob Manager', path: '/api/v1/blobs', labelFields: ['original_filename'] },
  { value: 'blob_references', label: 'Blob References', path: '/api/v1/blob-references', labelFields: ['reference_type', 'role'] },
  { value: 'exchange_rates', label: 'Exchange Rates', path: '/api/v1/exchange-rates', labelFields: ['from_currency', 'to_currency'] },
  { value: 'subscriptions', label: 'Subscriptions', path: '/api/v1/subscriptions', labelFields: ['name', 'category', 'billing_cycle'] },
  { value: 'subscription_invoices', label: 'Subscription Invoices', path: '/api/v1/subscription-invoices', labelFields: ['invoice_number', 'description'] },
  { value: 'wallets', label: 'Wallets', path: '/api/v1/wallets', labelFields: ['name', 'network', 'address'] },
  { value: 'payouts', label: 'Payouts', path: '/api/v1/payouts', labelFields: ['name', 'amount', 'frequency'] },
  { value: 'wallet_transactions', label: 'Wallet Transactions', path: '/api/v1/wallet-transactions', labelFields: ['tx_hash', 'asset_symbol', 'amount'] },
  { value: 'server_activities', label: 'Server Activities', path: '/api/v1/server-activities', labelFields: ['action_type'] },
]

export function isRelationField(name: string): boolean {
  return name in fieldRelations || name === 'taggable_id'
}
