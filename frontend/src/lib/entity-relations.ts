export type IncomingRelation = {
  sectionId: string
  filterField: string
  groupLabel?: string
  resolve?: {
    targetSectionId: string
    idField: string
    roleField?: string
  }
  through?: {
    joinSectionId: string
    joinFilterField: string
    targetFilterField: string
    joinIdField?: string
    badgeField?: string
  }
}

export const incomingRelationsBySection: Record<string, IncomingRelation[]> = {
  providers: [
    { sectionId: 'provider-accounts', filterField: 'provider_id' },
    {
      sectionId: 'servers',
      filterField: 'provider_id',
      through: {
        joinSectionId: 'provider-accounts',
        joinFilterField: 'provider_id',
        targetFilterField: 'provider_account_id',
        badgeField: 'account_name',
      },
    },
  ],
  'person-keys': [
    {
      sectionId: 'person-key-access',
      filterField: 'key_id',
      groupLabel: 'Shared with',
      resolve: {
        targetSectionId: 'people',
        idField: 'person_id',
        roleField: 'access_role',
      },
    },
  ],
  people: [
    { sectionId: 'person-keys', filterField: 'person_id' },
    {
      sectionId: 'person-key-access',
      filterField: 'person_id',
      groupLabel: 'Shared keys',
      resolve: {
        targetSectionId: 'person-keys',
        idField: 'key_id',
        roleField: 'access_role',
      },
    },
    {
      sectionId: 'domains',
      filterField: 'owner_person_id',
      groupLabel: 'Domains (owner)',
    },
    {
      sectionId: 'domains',
      filterField: 'purchased_for_person_id',
      groupLabel: 'Domains (purchased for)',
    },
    {
      sectionId: 'server-access',
      filterField: 'person_id',
      groupLabel: 'Servers',
      resolve: {
        targetSectionId: 'servers',
        idField: 'server_id',
        roleField: 'access_method',
      },
    },
    {
      sectionId: 'project-people',
      filterField: 'person_id',
      resolve: {
        targetSectionId: 'projects',
        idField: 'project_id',
        roleField: 'role',
      },
    },
    {
      sectionId: 'subscriptions',
      filterField: 'person_id',
      groupLabel: 'Subscriptions',
    },
    {
      sectionId: 'subscription-invoices',
      filterField: 'person_id',
      groupLabel: 'Subscription invoices',
    },
    {
      sectionId: 'domain-invoices',
      filterField: 'person_id',
      groupLabel: 'Domain invoices',
    },
    {
      sectionId: 'server-invoices',
      filterField: 'person_id',
      groupLabel: 'Server invoices',
    },
    {
      sectionId: 'wallets',
      filterField: 'person_id',
      groupLabel: 'Wallets',
    },
    {
      sectionId: 'wallet-transactions',
      filterField: 'person_id',
      groupLabel: 'Wallet transactions',
    },
    {
      sectionId: 'payouts',
      filterField: 'person_id',
      groupLabel: 'Payouts',
    },
  ],
  projects: [
    { sectionId: 'linode-accounts', filterField: 'project_id' },
    { sectionId: 'hetzner-accounts', filterField: 'project_id' },
    { sectionId: 'ovh-accounts', filterField: 'project_id' },
    { sectionId: 'arvan-accounts', filterField: 'project_id' },
    { sectionId: 'azure-accounts', filterField: 'project_id' },
    { sectionId: 'cloudflare-accounts', filterField: 'project_id' },
    { sectionId: 'porkbun-accounts', filterField: 'project_id' },
    {
      sectionId: 'server-projects',
      filterField: 'project_id',
      resolve: {
        targetSectionId: 'servers',
        idField: 'server_id',
        roleField: 'role',
      },
    },
    {
      sectionId: 'project-people',
      filterField: 'project_id',
      resolve: {
        targetSectionId: 'people',
        idField: 'person_id',
        roleField: 'role',
      },
    },
    {
      sectionId: 'project-domains',
      filterField: 'project_id',
      resolve: {
        targetSectionId: 'domains',
        idField: 'domain_id',
        roleField: 'role',
      },
    },
    {
      sectionId: 'project-dns-records',
      filterField: 'project_id',
      resolve: {
        targetSectionId: 'dns-records',
        idField: 'dns_record_id',
        roleField: 'role',
      },
    },
    {
      sectionId: 'domain-invoices',
      filterField: 'project_id',
      through: {
        joinSectionId: 'project-domains',
        joinFilterField: 'project_id',
        joinIdField: 'domain_id',
        targetFilterField: 'domain_id',
        badgeField: 'role',
      },
    },
    {
      sectionId: 'server-invoices',
      filterField: 'project_id',
      through: {
        joinSectionId: 'server-projects',
        joinFilterField: 'project_id',
        joinIdField: 'server_id',
        targetFilterField: 'server_id',
        badgeField: 'role',
      },
    },
    {
      sectionId: 'payouts',
      filterField: 'project_id',
      groupLabel: 'Payouts',
    },
  ],
  websites: [
    { sectionId: 'website-accounts', filterField: 'website_id' },
    {
      sectionId: 'subscriptions',
      filterField: 'website_id',
      groupLabel: 'Subscriptions',
    },
    {
      sectionId: 'domains',
      filterField: 'purchased_from_website_id',
      groupLabel: 'Domains (purchased from)',
    },
    {
      sectionId: 'domains',
      filterField: 'managed_by_website_id',
      groupLabel: 'Domains (managed by)',
    },
  ],
  'website-accounts': [
    {
      sectionId: 'subscriptions',
      filterField: 'website_account_id',
      groupLabel: 'Subscriptions',
    },
  ],
  'provider-accounts': [
    { sectionId: 'servers', filterField: 'provider_account_id' },
  ],
  'linode-accounts': [
    { sectionId: 'servers', filterField: 'linode_account_id' },
    {
      sectionId: 'server-invoices',
      filterField: 'linode_account_id',
      groupLabel: 'Invoices',
      through: {
        joinSectionId: 'servers',
        joinFilterField: 'linode_account_id',
        targetFilterField: 'server_id',
        badgeField: 'name',
      },
    },
  ],
  blobs: [{ sectionId: 'blob-references', filterField: 'blob_id' }],
  'hetzner-accounts': [
    { sectionId: 'servers', filterField: 'hetzner_account_id' },
    {
      sectionId: 'hetzner-invoices',
      filterField: 'hetzner_account_id',
      groupLabel: 'Invoices',
    },
    {
      sectionId: 'server-invoices',
      filterField: 'hetzner_account_id',
      through: {
        joinSectionId: 'servers',
        joinFilterField: 'hetzner_account_id',
        targetFilterField: 'server_id',
        badgeField: 'name',
      },
    },
  ],
  'ovh-accounts': [
    { sectionId: 'servers', filterField: 'ovh_account_id' },
    {
      sectionId: 'server-invoices',
      filterField: 'ovh_account_id',
      groupLabel: 'Invoices',
      through: {
        joinSectionId: 'servers',
        joinFilterField: 'ovh_account_id',
        targetFilterField: 'server_id',
        badgeField: 'name',
      },
    },
  ],
  'arvan-accounts': [
    { sectionId: 'servers', filterField: 'arvan_account_id' },
    { sectionId: 'domains', filterField: 'arvan_account_id' },
    {
      sectionId: 'dns-records',
      filterField: 'arvan_account_id',
      through: {
        joinSectionId: 'domains',
        joinFilterField: 'arvan_account_id',
        targetFilterField: 'domain_id',
        badgeField: 'name',
      },
    },
    {
      sectionId: 'server-invoices',
      filterField: 'arvan_account_id',
      groupLabel: 'Invoices',
      through: {
        joinSectionId: 'servers',
        joinFilterField: 'arvan_account_id',
        targetFilterField: 'server_id',
        badgeField: 'name',
      },
    },
  ],
  'azure-accounts': [
    { sectionId: 'servers', filterField: 'azure_account_id' },
    {
      sectionId: 'server-invoices',
      filterField: 'azure_account_id',
      groupLabel: 'Invoices',
      through: {
        joinSectionId: 'servers',
        joinFilterField: 'azure_account_id',
        targetFilterField: 'server_id',
        badgeField: 'name',
      },
    },
  ],
  'cloudflare-accounts': [
    { sectionId: 'domains', filterField: 'cloudflare_account_id' },
    {
      sectionId: 'dns-records',
      filterField: 'cloudflare_account_id',
      through: {
        joinSectionId: 'domains',
        joinFilterField: 'cloudflare_account_id',
        targetFilterField: 'domain_id',
        badgeField: 'name',
      },
    },
    {
      sectionId: 'domain-activities',
      filterField: 'cloudflare_account_id',
      through: {
        joinSectionId: 'domains',
        joinFilterField: 'cloudflare_account_id',
        targetFilterField: 'domain_id',
        badgeField: 'name',
      },
    },
    {
      sectionId: 'domain-invoices',
      filterField: 'cloudflare_account_id',
      through: {
        joinSectionId: 'domains',
        joinFilterField: 'cloudflare_account_id',
        targetFilterField: 'domain_id',
        badgeField: 'name',
      },
    },
  ],
  'porkbun-accounts': [
    { sectionId: 'domains', filterField: 'porkbun_account_id' },
    {
      sectionId: 'dns-records',
      filterField: 'porkbun_account_id',
      through: {
        joinSectionId: 'domains',
        joinFilterField: 'porkbun_account_id',
        targetFilterField: 'domain_id',
        badgeField: 'name',
      },
    },
    {
      sectionId: 'domain-activities',
      filterField: 'porkbun_account_id',
      through: {
        joinSectionId: 'domains',
        joinFilterField: 'porkbun_account_id',
        targetFilterField: 'domain_id',
        badgeField: 'name',
      },
    },
    {
      sectionId: 'domain-invoices',
      filterField: 'porkbun_account_id',
      through: {
        joinSectionId: 'domains',
        joinFilterField: 'porkbun_account_id',
        targetFilterField: 'domain_id',
        badgeField: 'name',
      },
    },
  ],
  subscriptions: [
    {
      sectionId: 'subscription-invoices',
      filterField: 'subscription_id',
      groupLabel: 'Invoices',
    },
  ],
  payouts: [
    {
      sectionId: 'wallet-transactions',
      filterField: 'payout_id',
      groupLabel: 'Crypto transactions',
    },
  ],
  wallets: [
    {
      sectionId: 'wallet-transactions',
      filterField: 'wallet_id',
      groupLabel: 'Transactions',
    },
  ],
  domains: [
    { sectionId: 'dns-records', filterField: 'domain_id' },
    { sectionId: 'domain-activities', filterField: 'domain_id' },
    { sectionId: 'domain-invoices', filterField: 'domain_id' },
    {
      sectionId: 'project-domains',
      filterField: 'domain_id',
      resolve: {
        targetSectionId: 'projects',
        idField: 'project_id',
        roleField: 'role',
      },
    },
  ],
  'dns-records': [
    {
      sectionId: 'project-dns-records',
      filterField: 'dns_record_id',
      resolve: {
        targetSectionId: 'projects',
        idField: 'project_id',
        roleField: 'role',
      },
    },
  ],
  'hetzner-invoices': [
    {
      sectionId: 'hetzner-invoice-items',
      filterField: 'hetzner_invoice_id',
      groupLabel: 'Line items',
    },
  ],
  servers: [
    { sectionId: 'dns-records', filterField: 'server_id' },
    {
      sectionId: 'server-access',
      filterField: 'server_id',
      groupLabel: 'People access',
      resolve: {
        targetSectionId: 'people',
        idField: 'person_id',
        roleField: 'access_method',
      },
    },
    { sectionId: 'server-services', filterField: 'server_id' },
    { sectionId: 'server-systemd-units', filterField: 'server_id' },
    { sectionId: 'server-invoices', filterField: 'server_id' },
    {
      sectionId: 'hetzner-invoice-items',
      filterField: 'server_id',
      groupLabel: 'Hetzner invoice lines',
      resolve: {
        targetSectionId: 'hetzner-invoices',
        idField: 'hetzner_invoice_id',
        roleField: 'product_code',
      },
    },
    { sectionId: 'server-activities', filterField: 'server_id' },
    {
      sectionId: 'server-projects',
      filterField: 'server_id',
      resolve: {
        targetSectionId: 'projects',
        idField: 'project_id',
        roleField: 'role',
      },
    },
  ],
  'server-services': [
    {
      sectionId: 'server-service-accounts',
      filterField: 'server_service_id',
    },
  ],
  tags: [
    { sectionId: 'tag-assignments', filterField: 'tag_id' },
  ],
}