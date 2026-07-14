/**
 * Catalog of SelfOS custom (non-CRUD entity) API endpoints under /api/v1.
 * Entity CRUD is covered by list_records / get_record / create_record / update_record / delete_record.
 */

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type ApiEndpoint = {
  method: HttpMethod
  path: string
  group: string
  description: string
  /** Requires confirm + allowDeletes or allowDangerous */
  danger?: 'delete' | 'destructive'
}

export const CUSTOM_ENDPOINTS: ApiEndpoint[] = [
  // Search / me
  { method: 'GET', path: '/api/v1/search', group: 'Core', description: 'Global search (?q=)' },
  { method: 'GET', path: '/api/v1/me', group: 'People', description: 'Current Me person' },
  {
    method: 'POST',
    path: '/api/v1/me/sync-local-keys',
    group: 'People',
    description: 'Import local ~/.ssh keys for Me',
  },
  {
    method: 'POST',
    path: '/api/v1/me/generate-ssh-key',
    group: 'People',
    description: 'Generate SSH key for Me { key_name? }',
  },
  {
    method: 'PUT',
    path: '/api/v1/people/{person_id}/default-key',
    group: 'People',
    description: 'Set default person key { person_key_id }',
  },

  // Finance extras
  {
    method: 'POST',
    path: '/api/v1/exchange-rates/sync-crypto',
    group: 'Finance',
    description: 'Sync crypto→USD rates',
  },
  {
    method: 'POST',
    path: '/api/v1/wallets/{id}/sync',
    group: 'Finance',
    description: 'Sync wallet on-chain history',
  },
  {
    method: 'POST',
    path: '/api/v1/people/{id}/ensure-wallet',
    group: 'Finance',
    description: 'Link person primary wallet from address fields',
  },

  // SSH sessions + exec (+ WebSocket PTY/log tools in MCP)
  {
    method: 'GET',
    path: '/api/v1/ssh-sessions',
    group: 'SSH',
    description: 'List SSH sessions',
  },
  {
    method: 'POST',
    path: '/api/v1/ssh-sessions',
    group: 'SSH',
    description:
      'Create session { label, host, port?, username, password?, private_key?, command? }',
  },
  {
    method: 'GET',
    path: '/api/v1/ssh-sessions/{id}',
    group: 'SSH',
    description: 'Get SSH session',
  },
  {
    method: 'PUT',
    path: '/api/v1/ssh-sessions/{id}',
    group: 'SSH',
    description: 'Rename session { label }',
  },
  {
    method: 'DELETE',
    path: '/api/v1/ssh-sessions/{id}',
    group: 'SSH',
    description: 'Disconnect/delete session',
    danger: 'delete',
  },
  {
    method: 'POST',
    path: '/api/v1/ssh/exec',
    group: 'SSH',
    description:
      'One-shot remote command { host, port?, username, password?, private_key?, command, timeout_secs? }',
  },

  // Server introspect / local SSH / DNS cleanup
  {
    method: 'POST',
    path: '/api/v1/servers/{id}/introspect',
    group: 'Servers',
    description: 'Start server introspect job { password? | private_key? }',
  },
  {
    method: 'GET',
    path: '/api/v1/introspect-jobs/{job_id}',
    group: 'Servers',
    description: 'Poll introspect job',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/{id}/probe-local-ssh-key',
    group: 'Servers',
    description: 'Probe local SSH key for server',
  },
  {
    method: 'GET',
    path: '/api/v1/servers/{id}/delete-dns-preview',
    group: 'Servers',
    description: 'Preview DNS records tied to server',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/{id}/delete-dns-records',
    group: 'Servers',
    description: 'Delete DNS records for server',
    danger: 'delete',
  },
  {
    method: 'GET',
    path: '/api/v1/servers/{id}/delete-domain-preview',
    group: 'Servers',
    description: 'Preview domains tied to server',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/{id}/delete-domains',
    group: 'Servers',
    description: 'Delete domains for server',
    danger: 'delete',
  },

  // Background jobs
  {
    method: 'GET',
    path: '/api/v1/background-jobs',
    group: 'Jobs',
    description: 'List background jobs (?limit=)',
  },
  {
    method: 'GET',
    path: '/api/v1/background-jobs/{job_id}',
    group: 'Jobs',
    description: 'Get background job',
  },
  {
    method: 'GET',
    path: '/api/v1/background-jobs/{job_id}/logs/download',
    group: 'Jobs',
    description: 'Download job log archive (gzip)',
  },

  // Database admin
  {
    method: 'GET',
    path: '/api/v1/database/info',
    group: 'Database',
    description: 'Database file info',
  },
  {
    method: 'GET',
    path: '/api/v1/database/export',
    group: 'Database',
    description: 'Export database binary',
  },
  {
    method: 'POST',
    path: '/api/v1/database/import',
    group: 'Database',
    description: 'Import database (multipart file)',
    danger: 'destructive',
  },
  {
    method: 'POST',
    path: '/api/v1/database/wipe',
    group: 'Database',
    description: 'Wipe local DB data only',
    danger: 'destructive',
  },

  // Blobs
  {
    method: 'POST',
    path: '/api/v1/blobs/upload',
    group: 'Blobs',
    description: 'Upload blob (multipart file)',
  },
  {
    method: 'GET',
    path: '/api/v1/blobs/{id}/download',
    group: 'Blobs',
    description: 'Download blob bytes',
  },

  // Deployments
  {
    method: 'POST',
    path: '/api/v1/deployments',
    group: 'Deploy',
    description: 'Start app deployment',
  },
  {
    method: 'GET',
    path: '/api/v1/deployments/bedrud-releases',
    group: 'Deploy',
    description: 'List Bedrud GitHub releases with server tarballs',
  },
  {
    method: 'GET',
    path: '/api/v1/deployment-jobs/{job_id}',
    group: 'Deploy',
    description: 'Get deployment job',
  },
  {
    method: 'POST',
    path: '/api/v1/deployment-jobs/{job_id}/madmail/sync',
    group: 'Deploy',
    description: 'Sync Madmail stats',
  },
  {
    method: 'POST',
    path: '/api/v1/deployment-jobs/{job_id}/bedrud/users',
    group: 'Deploy',
    description: 'List Bedrud users via SSH CLI',
  },
  {
    method: 'POST',
    path: '/api/v1/deployment-jobs/{job_id}/bedrud/promote',
    group: 'Deploy',
    description: 'Promote Bedrud user to admin via SSH CLI',
  },
  {
    method: 'POST',
    path: '/api/v1/deployment-jobs/{job_id}/bedrud/replace-binary',
    group: 'Deploy',
    description: 'Upload and replace Bedrud binary via SSH',
  },
  {
    method: 'POST',
    path: '/api/v1/deployment-jobs/{job_id}/bedrud/update-release',
    group: 'Deploy',
    description: 'Update Bedrud from a GitHub release (download, replace binary, restart)',
  },
  {
    method: 'POST',
    path: '/api/v1/deployment-jobs/{job_id}/bedrud/config/load',
    group: 'Deploy',
    description: 'Load Bedrud config.yaml via SSH',
  },
  {
    method: 'POST',
    path: '/api/v1/deployment-jobs/{job_id}/bedrud/config/save',
    group: 'Deploy',
    description: 'Save Bedrud config.yaml via SSH and optionally restart',
  },
  {
    method: 'POST',
    path: '/api/v1/deployment-jobs/{job_id}/relay/registration/sync',
    group: 'Deploy',
    description: 'Sync relay registration',
  },
  {
    method: 'PUT',
    path: '/api/v1/deployment-jobs/{job_id}/relay/registration',
    group: 'Deploy',
    description: 'Set relay registration',
  },
  {
    method: 'POST',
    path: '/api/v1/deployment-jobs/{job_id}/delete',
    group: 'Deploy',
    description: 'Delete deployment resources',
    danger: 'delete',
  },
  {
    method: 'POST',
    path: '/api/v1/deployment-jobs/{job_id}/shutdown',
    group: 'Deploy',
    description: 'Shutdown deployment server',
    danger: 'delete',
  },
  {
    method: 'GET',
    path: '/api/v1/deployment-jobs/{job_id}/delete-dns-preview',
    group: 'Deploy',
    description: 'Preview deployment DNS deletions',
  },

  // Favicon / site info
  {
    method: 'POST',
    path: '/api/v1/providers/{id}/fetch-info',
    group: 'Core',
    description: 'Fetch provider site info/favicon',
  },
  {
    method: 'POST',
    path: '/api/v1/websites/{id}/fetch-info',
    group: 'Websites',
    description: 'Fetch website info/favicon',
  },

  // Cloudflare
  {
    method: 'POST',
    path: '/api/v1/cloudflare-accounts/wizard/preview',
    group: 'Cloudflare',
    description: 'Preview CF account import',
  },
  {
    method: 'POST',
    path: '/api/v1/cloudflare-accounts/wizard/import',
    group: 'Cloudflare',
    description: 'Import CF account',
  },
  {
    method: 'POST',
    path: '/api/v1/cloudflare-accounts/{id}/sync',
    group: 'Cloudflare',
    description: 'Sync CF account',
  },
  {
    method: 'GET',
    path: '/api/v1/cloudflare-wizard-jobs/{job_id}',
    group: 'Cloudflare',
    description: 'CF wizard job status',
  },
  {
    method: 'GET',
    path: '/api/v1/cloudflare-accounts/{id}/delete-preview',
    group: 'Cloudflare',
    description: 'CF account delete preview',
  },
  {
    method: 'POST',
    path: '/api/v1/cloudflare-accounts/{id}/delete-with-options',
    group: 'Cloudflare',
    description: 'Delete CF account with options',
    danger: 'delete',
  },
  {
    method: 'GET',
    path: '/api/v1/cloudflare-dns/domains',
    group: 'Cloudflare',
    description: 'List live CF DNS domains (?account_id=)',
  },
  {
    method: 'GET',
    path: '/api/v1/cloudflare-dns/domains/{domain_id}/records',
    group: 'Cloudflare',
    description: 'List CF DNS records',
  },
  {
    method: 'POST',
    path: '/api/v1/cloudflare-dns/domains/{domain_id}/records',
    group: 'Cloudflare',
    description: 'Create CF DNS record',
  },
  {
    method: 'PUT',
    path: '/api/v1/cloudflare-dns/domains/{domain_id}/records/{record_id}',
    group: 'Cloudflare',
    description: 'Update CF DNS record',
  },
  {
    method: 'DELETE',
    path: '/api/v1/cloudflare-dns/domains/{domain_id}/records/{record_id}',
    group: 'Cloudflare',
    description: 'Delete CF DNS record',
    danger: 'delete',
  },

  // Porkbun
  {
    method: 'POST',
    path: '/api/v1/porkbun-accounts/wizard/preview',
    group: 'Porkbun',
    description: 'Preview Porkbun import',
  },
  {
    method: 'POST',
    path: '/api/v1/porkbun-accounts/wizard/import',
    group: 'Porkbun',
    description: 'Import Porkbun account',
  },
  {
    method: 'POST',
    path: '/api/v1/porkbun-accounts/{id}/sync',
    group: 'Porkbun',
    description: 'Sync Porkbun account',
  },
  {
    method: 'GET',
    path: '/api/v1/porkbun-wizard-jobs/{job_id}',
    group: 'Porkbun',
    description: 'Porkbun wizard job',
  },
  {
    method: 'GET',
    path: '/api/v1/porkbun-accounts/{id}/delete-preview',
    group: 'Porkbun',
    description: 'Porkbun delete preview',
  },
  {
    method: 'POST',
    path: '/api/v1/porkbun-accounts/{id}/delete-with-options',
    group: 'Porkbun',
    description: 'Delete Porkbun account',
    danger: 'delete',
  },
  {
    method: 'GET',
    path: '/api/v1/porkbun-dns/domains',
    group: 'Porkbun',
    description: 'List Porkbun DNS domains',
  },
  {
    method: 'GET',
    path: '/api/v1/porkbun-dns/domains/{domain_id}/records',
    group: 'Porkbun',
    description: 'List Porkbun DNS records',
  },
  {
    method: 'POST',
    path: '/api/v1/porkbun-dns/domains/{domain_id}/records',
    group: 'Porkbun',
    description: 'Create Porkbun DNS record',
  },
  {
    method: 'PUT',
    path: '/api/v1/porkbun-dns/domains/{domain_id}/records/{record_id}',
    group: 'Porkbun',
    description: 'Update Porkbun DNS record',
  },
  {
    method: 'DELETE',
    path: '/api/v1/porkbun-dns/domains/{domain_id}/records/{record_id}',
    group: 'Porkbun',
    description: 'Delete Porkbun DNS record',
    danger: 'delete',
  },
  {
    method: 'POST',
    path: '/api/v1/porkbun-accounts/{id}/webhook/register',
    group: 'Porkbun',
    description: 'Register Porkbun webhook',
  },
  {
    method: 'POST',
    path: '/api/v1/porkbun-accounts/{id}/webhook/test',
    group: 'Porkbun',
    description: 'Test Porkbun webhook',
  },
  {
    method: 'POST',
    path: '/api/v1/porkbun/webhook/{account_id}',
    group: 'Porkbun',
    description: 'Inbound Porkbun webhook receiver (provider → SelfOS)',
  },

  // Linode
  {
    method: 'POST',
    path: '/api/v1/linode-accounts/wizard/preview',
    group: 'Linode',
    description: 'Preview Linode import',
  },
  {
    method: 'POST',
    path: '/api/v1/linode-accounts/wizard/import',
    group: 'Linode',
    description: 'Import Linode account',
  },
  {
    method: 'POST',
    path: '/api/v1/linode-accounts/{id}/sync',
    group: 'Linode',
    description: 'Sync Linode account',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-wizard-jobs/{job_id}',
    group: 'Linode',
    description: 'Linode wizard job',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-accounts/{id}/delete-preview',
    group: 'Linode',
    description: 'Linode delete preview',
  },
  {
    method: 'POST',
    path: '/api/v1/linode-accounts/{id}/delete-with-options',
    group: 'Linode',
    description: 'Delete Linode account',
    danger: 'delete',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-accounts/{id}/create/regions',
    group: 'Linode',
    description: 'Linode create regions',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-accounts/{id}/create/types',
    group: 'Linode',
    description: 'Linode create types',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-accounts/{id}/create/images',
    group: 'Linode',
    description: 'Linode create images',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-accounts/{id}/create/ssh-keys',
    group: 'Linode',
    description: 'Linode create SSH keys',
  },
  {
    method: 'POST',
    path: '/api/v1/linode-accounts/{id}/create/sync-managed-keys',
    group: 'Linode',
    description: 'Sync managed keys to Linode',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-accounts/{id}/create/tags',
    group: 'Linode',
    description: 'Linode create tags',
  },
  {
    method: 'POST',
    path: '/api/v1/linode-accounts/{id}/create/instance',
    group: 'Linode',
    description: 'Create Linode instance',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/{id}/linode-provision-sync',
    group: 'Linode',
    description: 'Sync Linode provision state',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/{id}/linode-delete',
    group: 'Linode',
    description: 'Delete Linode server',
    danger: 'delete',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/{id}/linode-delete-sync',
    group: 'Linode',
    description: 'Sync Linode delete',
    danger: 'delete',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/{id}/linode-shutdown',
    group: 'Linode',
    description: 'Shutdown Linode server',
    danger: 'delete',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/wizard/linode/preview',
    group: 'Linode',
    description: 'Preview Linode server import',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/wizard/linode/import',
    group: 'Linode',
    description: 'Import Linode servers',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-manager/accounts',
    group: 'Linode',
    description: 'Linode manager accounts',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-manager/accounts/{account_id}/instances',
    group: 'Linode',
    description: 'List Linode instances',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-manager/accounts/{account_id}/instances/{instance_id}/stats',
    group: 'Linode',
    description: 'Linode instance stats',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-manager/accounts/{account_id}/instances/{instance_id}/transfer',
    group: 'Linode',
    description: 'Linode instance transfer',
  },
  {
    method: 'POST',
    path: '/api/v1/linode-manager/accounts/{account_id}/instances/{instance_id}/boot',
    group: 'Linode',
    description: 'Boot Linode instance',
  },
  {
    method: 'POST',
    path: '/api/v1/linode-manager/accounts/{account_id}/instances/{instance_id}/delete',
    group: 'Linode',
    description: 'Delete Linode instance',
    danger: 'delete',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-dns-preview',
    group: 'Linode',
    description: 'Linode instance DNS delete preview',
  },
  {
    method: 'POST',
    path: '/api/v1/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-dns-records',
    group: 'Linode',
    description: 'Delete Linode instance DNS',
    danger: 'delete',
  },
  {
    method: 'GET',
    path: '/api/v1/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-domain-preview',
    group: 'Linode',
    description: 'Linode instance domain delete preview',
  },
  {
    method: 'POST',
    path: '/api/v1/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-domains',
    group: 'Linode',
    description: 'Delete Linode instance domains',
    danger: 'delete',
  },

  // Hetzner
  {
    method: 'POST',
    path: '/api/v1/hetzner-accounts/wizard/preview',
    group: 'Hetzner',
    description: 'Preview Hetzner import',
  },
  {
    method: 'POST',
    path: '/api/v1/hetzner-accounts/wizard/import',
    group: 'Hetzner',
    description: 'Import Hetzner account',
  },
  {
    method: 'POST',
    path: '/api/v1/hetzner-accounts/{id}/sync',
    group: 'Hetzner',
    description: 'Sync Hetzner account',
  },
  {
    method: 'POST',
    path: '/api/v1/hetzner-accounts/{id}/invoices/import',
    group: 'Hetzner',
    description: 'Import Hetzner invoices',
  },
  {
    method: 'POST',
    path: '/api/v1/hetzner-invoices/{id}/sync-items',
    group: 'Hetzner',
    description: 'Sync Hetzner invoice items',
  },
  {
    method: 'GET',
    path: '/api/v1/hetzner-accounts/{id}/create/regions',
    group: 'Hetzner',
    description: 'Hetzner create regions',
  },
  {
    method: 'GET',
    path: '/api/v1/hetzner-accounts/{id}/create/types',
    group: 'Hetzner',
    description: 'Hetzner create types',
  },
  {
    method: 'GET',
    path: '/api/v1/hetzner-accounts/{id}/create/type-catalog',
    group: 'Hetzner',
    description: 'Hetzner type catalog',
  },
  {
    method: 'GET',
    path: '/api/v1/hetzner-accounts/{id}/create/images',
    group: 'Hetzner',
    description: 'Hetzner create images',
  },
  {
    method: 'GET',
    path: '/api/v1/hetzner-accounts/{id}/create/ssh-keys',
    group: 'Hetzner',
    description: 'Hetzner create SSH keys',
  },
  {
    method: 'GET',
    path: '/api/v1/hetzner-accounts/{id}/create/labels',
    group: 'Hetzner',
    description: 'Hetzner create labels',
  },
  {
    method: 'POST',
    path: '/api/v1/hetzner-accounts/{id}/create/server',
    group: 'Hetzner',
    description: 'Create Hetzner server',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/{id}/hetzner-provision-sync',
    group: 'Hetzner',
    description: 'Sync Hetzner provision',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/wizard/hetzner/preview',
    group: 'Hetzner',
    description: 'Preview Hetzner server import',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/wizard/hetzner/import',
    group: 'Hetzner',
    description: 'Import Hetzner servers',
  },
  {
    method: 'GET',
    path: '/api/v1/hetzner-wizard-jobs/{job_id}',
    group: 'Hetzner',
    description: 'Hetzner wizard job',
  },
  {
    method: 'GET',
    path: '/api/v1/hetzner-accounts/{id}/delete-preview',
    group: 'Hetzner',
    description: 'Hetzner delete preview',
  },
  {
    method: 'POST',
    path: '/api/v1/hetzner-accounts/{id}/delete-with-options',
    group: 'Hetzner',
    description: 'Delete Hetzner account',
    danger: 'delete',
  },

  // OVH
  {
    method: 'POST',
    path: '/api/v1/ovh-accounts/wizard/preview',
    group: 'OVH',
    description: 'Preview OVH import',
  },
  {
    method: 'POST',
    path: '/api/v1/ovh-accounts/wizard/import',
    group: 'OVH',
    description: 'Import OVH account',
  },
  {
    method: 'POST',
    path: '/api/v1/ovh-accounts/{id}/sync',
    group: 'OVH',
    description: 'Sync OVH account',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/wizard/ovh/preview',
    group: 'OVH',
    description: 'Preview OVH server import',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/wizard/ovh/import',
    group: 'OVH',
    description: 'Import OVH servers',
  },
  {
    method: 'GET',
    path: '/api/v1/ovh-wizard-jobs/{job_id}',
    group: 'OVH',
    description: 'OVH wizard job',
  },
  {
    method: 'GET',
    path: '/api/v1/ovh-accounts/{id}/delete-preview',
    group: 'OVH',
    description: 'OVH delete preview',
  },
  {
    method: 'POST',
    path: '/api/v1/ovh-accounts/{id}/delete-with-options',
    group: 'OVH',
    description: 'Delete OVH account',
    danger: 'delete',
  },

  // Azure
  {
    method: 'GET',
    path: '/api/v1/azure-accounts/oauth/status',
    group: 'Azure',
    description: 'Azure OAuth status',
  },
  {
    method: 'POST',
    path: '/api/v1/azure-accounts/oauth/authorize',
    group: 'Azure',
    description: 'Start Azure OAuth authorize',
  },
  {
    method: 'POST',
    path: '/api/v1/azure-accounts/oauth/exchange',
    group: 'Azure',
    description: 'Exchange Azure OAuth code',
  },
  {
    method: 'POST',
    path: '/api/v1/azure-accounts/wizard/preview-oauth',
    group: 'Azure',
    description: 'Preview Azure OAuth import',
  },
  {
    method: 'POST',
    path: '/api/v1/azure-accounts/wizard/preview',
    group: 'Azure',
    description: 'Preview Azure import',
  },
  {
    method: 'POST',
    path: '/api/v1/azure-accounts/wizard/import',
    group: 'Azure',
    description: 'Import Azure account',
  },
  {
    method: 'POST',
    path: '/api/v1/azure-accounts/{id}/sync',
    group: 'Azure',
    description: 'Sync Azure account',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/wizard/azure/preview',
    group: 'Azure',
    description: 'Preview Azure server import',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/wizard/azure/import',
    group: 'Azure',
    description: 'Import Azure servers',
  },
  {
    method: 'GET',
    path: '/api/v1/azure-wizard-jobs/{job_id}',
    group: 'Azure',
    description: 'Azure wizard job',
  },
  {
    method: 'GET',
    path: '/api/v1/azure-accounts/{id}/delete-preview',
    group: 'Azure',
    description: 'Azure delete preview',
  },
  {
    method: 'POST',
    path: '/api/v1/azure-accounts/{id}/delete-with-options',
    group: 'Azure',
    description: 'Delete Azure account',
    danger: 'delete',
  },

  // Arvan
  {
    method: 'POST',
    path: '/api/v1/arvan-accounts/wizard/preview',
    group: 'Arvan',
    description: 'Preview Arvan import',
  },
  {
    method: 'POST',
    path: '/api/v1/arvan-accounts/wizard/import',
    group: 'Arvan',
    description: 'Import Arvan account',
  },
  {
    method: 'POST',
    path: '/api/v1/arvan-accounts/{id}/sync',
    group: 'Arvan',
    description: 'Sync Arvan account',
  },
  {
    method: 'GET',
    path: '/api/v1/arvan-accounts/{id}/stats',
    group: 'Arvan',
    description: 'Arvan account stats',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/wizard/arvan/preview',
    group: 'Arvan',
    description: 'Preview Arvan server import',
  },
  {
    method: 'POST',
    path: '/api/v1/servers/wizard/arvan/import',
    group: 'Arvan',
    description: 'Import Arvan servers',
  },
  {
    method: 'GET',
    path: '/api/v1/arvan-wizard-jobs/{job_id}',
    group: 'Arvan',
    description: 'Arvan wizard job',
  },
  {
    method: 'GET',
    path: '/api/v1/arvan-accounts/{id}/delete-preview',
    group: 'Arvan',
    description: 'Arvan delete preview',
  },
  {
    method: 'POST',
    path: '/api/v1/arvan-accounts/{id}/delete-with-options',
    group: 'Arvan',
    description: 'Delete Arvan account',
    danger: 'delete',
  },
  {
    method: 'GET',
    path: '/api/v1/arvan-dns/domains',
    group: 'Arvan',
    description: 'List Arvan DNS domains',
  },
  {
    method: 'GET',
    path: '/api/v1/arvan-dns/domains/{domain_id}/records',
    group: 'Arvan',
    description: 'List Arvan DNS records',
  },
  {
    method: 'POST',
    path: '/api/v1/arvan-dns/domains/{domain_id}/records',
    group: 'Arvan',
    description: 'Create Arvan DNS record',
  },
  {
    method: 'PUT',
    path: '/api/v1/arvan-dns/domains/{domain_id}/records/{record_id}',
    group: 'Arvan',
    description: 'Update Arvan DNS record',
  },
  {
    method: 'DELETE',
    path: '/api/v1/arvan-dns/domains/{domain_id}/records/{record_id}',
    group: 'Arvan',
    description: 'Delete Arvan DNS record',
    danger: 'delete',
  },
  {
    method: 'GET',
    path: '/api/v1/arvan-manager/accounts',
    group: 'Arvan',
    description: 'Arvan manager accounts',
  },
  {
    method: 'GET',
    path: '/api/v1/arvan-manager/accounts/{account_id}/servers',
    group: 'Arvan',
    description: 'Arvan manager servers',
  },
]

export function catalogByGroup(): Record<string, ApiEndpoint[]> {
  const out: Record<string, ApiEndpoint[]> = {}
  for (const ep of CUSTOM_ENDPOINTS) {
    if (!out[ep.group]) {
      out[ep.group] = []
    }
    out[ep.group]!.push(ep)
  }
  return out
}

export function fillPath(
  template: string,
  params?: Record<string, string | number | undefined | null>,
): string {
  let path = template
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) {
        continue
      }
      path = path.replaceAll(`{${key}}`, encodeURIComponent(String(value)))
    }
  }
  if (path.includes('{')) {
    const missing = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1])
    throw new Error(`Missing path params: ${missing.join(', ')} for ${template}`)
  }
  return path
}
