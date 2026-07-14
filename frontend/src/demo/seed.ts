/**
 * Demo seed for `make dev-demo` (IndexedDB).
 *
 * Covers every section in `frontend/src/sections.ts` with linked fake data.
 * Bump `DEMO_SEED_VERSION` in `db.ts` after seed changes (or use Reseed / Clear).
 *
 * WASM (`make dev-demo-wasm`) has a parallel seed in `wasm/selfos-demo-core` —
 * keep major people/projects/ids aligned when possible.
 */

import {
  DEMO_SEED_VERSION,
  clearAllDemoData,
  getMeta,
  putRecord,
  setMeta,
} from '@/demo/db'
import { nowIso } from '@/demo/ids'
import { sections } from '@/sections'

// ── Stable IDs ────────────────────────────────────────────────────────

export const DEMO_IDS = {
  me: 'per_demo0000000000000001',
  jordan: 'per_demo0000000000000002',
  riley: 'per_demo0000000000000003',
  casey: 'per_demo0000000000000004',
  avery: 'per_demo0000000000000005',
  sam: 'per_demo0000000000000006',
  project: 'prj_demo0000000000000001',
  project2: 'prj_demo0000000000000002',
  project3: 'prj_demo0000000000000003',
  project4: 'prj_demo0000000000000004',
  project5: 'prj_demo0000000000000005',
  project6: 'prj_demo0000000000000006',
  project7: 'prj_demo0000000000000007',
  tagProject: 'tag_demo0000000000000005',
  tagAssign6: 'tas_demo0000000000000006',
  tagAssign7: 'tas_demo0000000000000007',
  tagAssign8: 'tas_demo0000000000000008',
  tagAssign9: 'tas_demo0000000000000009',
  tagAssign10: 'tas_demo0000000000000010',
  provider: 'prv_demo0000000000000001',
  providerCf: 'prv_demo0000000000000002',
  providerLinode: 'prv_demo0000000000000003',
  providerArvan: 'prv_demo0000000000000004',
  providerOvh: 'prv_demo0000000000000005',
  providerAcct: 'pac_demo0000000000000001',
  providerAcctLinode: 'pac_demo0000000000000002',
  providerAcctArvan: 'pac_demo0000000000000003',
  providerAcctOvh: 'pac_demo0000000000000004',
  cloudflare: 'cfa_demo0000000000000001',
  cloudflare2: 'cfa_demo0000000000000002',
  linode: 'lna_demo0000000000000001',
  linode2: 'lna_demo0000000000000002',
  hetzner: 'hza_demo0000000000000001',
  hetzner2: 'hza_demo0000000000000002',
  ovh: 'ova_demo0000000000000001',
  ovh2: 'ova_demo0000000000000002',
  azure: 'aza_demo0000000000000001',
  azure2: 'aza_demo0000000000000002',
  arvan: 'ava_demo0000000000000001',
  arvan2: 'ava_demo0000000000000002',
  porkbun: 'pba_demo0000000000000001',
  porkbun2: 'pba_demo0000000000000002',
  blob: 'blb_demo0000000000000001',
  blob2: 'blb_demo0000000000000002',
  blob3: 'blb_demo0000000000000003',
  blobRef: 'fre_demo0000000000000001',
  blobRef2: 'fre_demo0000000000000002',
  server: 'srv_demo0000000000000001',
  server2: 'srv_demo0000000000000002',
  server3: 'srv_demo0000000000000003',
  server4: 'srv_demo0000000000000004',
  server5: 'srv_demo0000000000000005',
  server6: 'srv_demo0000000000000006',
  server7: 'srv_demo0000000000000007',
  server8: 'srv_demo0000000000000008',
  domain: 'dom_demo0000000000000001',
  domain2: 'dom_demo0000000000000002',
  domain3: 'dom_demo0000000000000003',
  domain4: 'dom_demo0000000000000004',
  domain5: 'dom_demo0000000000000005',
  dnsA: 'dns_demo0000000000000001',
  dnsWww: 'dns_demo0000000000000002',
  dnsArvan: 'dns_demo0000000000000003',
  dnsMx: 'dns_demo0000000000000004',
  dnsTxt: 'dns_demo0000000000000005',
  dnsPorkbunA: 'dns_demo0000000000000006',
  dnsMail: 'dns_demo0000000000000007',
  dnsApi: 'dns_demo0000000000000008',
  dnsStaging: 'dns_demo0000000000000009',
  website: 'web_demo0000000000000001',
  website2: 'web_demo0000000000000002',
  website3: 'web_demo0000000000000003',
  website4: 'web_demo0000000000000004',
  website5: 'web_demo0000000000000005',
  websiteAcct: 'wac_demo0000000000000001',
  websiteAcct2: 'wac_demo0000000000000002',
  websiteAcct3: 'wac_demo0000000000000003',
  websiteAcct4: 'wac_demo0000000000000004',
  personKey: 'key_demo0000000000000001',
  personKey2: 'key_demo0000000000000002',
  personKey3: 'key_demo0000000000000003',
  personKeyAccess: 'kxa_demo0000000000000001',
  personKeyAccess2: 'kxa_demo0000000000000002',
  personKeyAccess3: 'kxa_demo0000000000000003',
  serverAccess: 'sac_demo0000000000000001',
  serverAccess2: 'sac_demo0000000000000002',
  serverAccess3: 'sac_demo0000000000000003',
  serverAccess4: 'sac_demo0000000000000004',
  serverAccess5: 'sac_demo0000000000000005',
  serverService: 'ssv_demo0000000000000001',
  serverService2: 'ssv_demo0000000000000002',
  serverService3: 'ssv_demo0000000000000003',
  serverService4: 'ssv_demo0000000000000004',
  serverService5: 'ssv_demo0000000000000005',
  serverServiceAcct: 'ssa_demo0000000000000001',
  serverServiceAcct2: 'ssa_demo0000000000000002',
  serverServiceAcct3: 'ssa_demo0000000000000003',
  systemd: 'ssu_demo0000000000000001',
  systemd2: 'ssu_demo0000000000000002',
  systemd3: 'ssu_demo0000000000000003',
  systemd4: 'ssu_demo0000000000000004',
  serverActivity: 'sat_demo0000000000000001',
  serverActivity2: 'sat_demo0000000000000002',
  serverActivity3: 'sat_demo0000000000000003',
  serverActivity4: 'sat_demo0000000000000004',
  domainActivity: 'dac_demo0000000000000001',
  domainActivity2: 'dac_demo0000000000000002',
  domainActivity3: 'dac_demo0000000000000003',
  domainInvoice: 'din_demo0000000000000001',
  domainInvoice2: 'din_demo0000000000000002',
  domainInvoice3: 'din_demo0000000000000003',
  domainInvoice4: 'din_demo0000000000000004',
  domainInvoice5: 'din_demo0000000000000005',
  serverInvoice: 'sin_demo0000000000000001',
  serverInvoice2: 'sin_demo0000000000000002',
  serverInvoice3: 'sin_demo0000000000000003',
  serverInvoice4: 'sin_demo0000000000000004',
  serverInvoice5: 'sin_demo0000000000000005',
  serverInvoice6: 'sin_demo0000000000000006',
  hetznerInvoice: 'hin_demo0000000000000001',
  hetznerInvoice2: 'hin_demo0000000000000002',
  hetznerInvoiceItem: 'hii_demo0000000000000001',
  hetznerInvoiceItem2: 'hii_demo0000000000000002',
  hetznerInvoiceItem3: 'hii_demo0000000000000003',
  sub: 'sub_demo0000000000000001',
  sub2: 'sub_demo0000000000000002',
  sub3: 'sub_demo0000000000000003',
  sub4: 'sub_demo0000000000000004',
  subInvoice: 'sbi_demo0000000000000001',
  subInvoice2: 'sbi_demo0000000000000002',
  subInvoice3: 'sbi_demo0000000000000003',
  payout: 'pay_demo0000000000000001',
  payout2: 'pay_demo0000000000000002',
  payout3: 'pay_demo0000000000000003',
  payout4: 'pay_demo0000000000000004',
  wallet: 'wal_demo0000000000000001',
  wallet2: 'wal_demo0000000000000002',
  wallet3: 'wal_demo0000000000000003',
  walletTx1: 'wtx_demo0000000000000001',
  walletTx2: 'wtx_demo0000000000000002',
  walletTx3: 'wtx_demo0000000000000003',
  walletTx4: 'wtx_demo0000000000000004',
  walletTx5: 'wtx_demo0000000000000005',
  rateEth: 'xrt_demo0000000000000001',
  rateBtc: 'xrt_demo0000000000000002',
  rateEur: 'xrt_demo0000000000000003',
  rateUsd: 'xrt_demo0000000000000004',
  rateIrr: 'xrt_demo0000000000000005',
  tagProd: 'tag_demo0000000000000001',
  tagTeam: 'tag_demo0000000000000002',
  tagFinance: 'tag_demo0000000000000003',
  tagCloud: 'tag_demo0000000000000004',
  tagStaging: 'tag_demo0000000000000006',
  tagAssign1: 'tas_demo0000000000000001',
  tagAssign2: 'tas_demo0000000000000002',
  tagAssign3: 'tas_demo0000000000000003',
  tagAssign4: 'tas_demo0000000000000004',
  tagAssign5: 'tas_demo0000000000000005',
  jobDeploy: 'job_demo0000000000000001',
  jobSync: 'job_demo0000000000000002',
  jobImport: 'job_demo0000000000000003',
  jobRunning: 'job_demo0000000000000004',
  jobFailed: 'job_demo0000000000000005',
  jobBedrud: 'job_demo0000000000000006',
  jobRelay: 'job_demo0000000000000007',
  jobDeployRunning: 'job_demo0000000000000008',
  jobDeployFailed: 'job_demo0000000000000009',
  dnsMeet: 'dns_demo0000000000000010',
  dnsChat: 'dns_demo0000000000000011',
  domainMeet: 'dom_demo0000000000000006',
  domainChat: 'dom_demo0000000000000007',
  sshSession1: 'ssh_demo0000000000000001',
  sshSession2: 'ssh_demo0000000000000002',
  sshSession3: 'ssh_demo0000000000000003',
} as const

export type DemoPersonSeed = {
  id: string
  full_name: string
  email: string
  role: string
  emoji: string
  notes?: string
  phone?: string
}

export const DEMO_PEOPLE: DemoPersonSeed[] = [
  {
    id: DEMO_IDS.me,
    full_name: 'Me',
    email: 'me@selfos.demo',
    role: 'owner',
    emoji: '🧑‍💻',
    notes: 'selfos:me',
    phone: '+1-555-0100',
  },
  {
    id: DEMO_IDS.jordan,
    full_name: 'Jordan Blake',
    email: 'jordan.blake@selfos.demo',
    role: 'contractor',
    emoji: '🚀',
    notes: 'Primary payee for demo payouts',
    phone: '+1-555-0101',
  },
  {
    id: DEMO_IDS.riley,
    full_name: 'Riley Chen',
    email: 'riley.chen@selfos.demo',
    role: 'developer',
    emoji: '⚙️',
    phone: '+1-555-0102',
  },
  {
    id: DEMO_IDS.casey,
    full_name: 'Casey Morgan',
    email: 'casey.morgan@selfos.demo',
    role: 'ops',
    emoji: '🛰️',
    phone: '+1-555-0103',
  },
  {
    id: DEMO_IDS.avery,
    full_name: 'Avery Quinn',
    email: 'avery.quinn@selfos.demo',
    role: 'designer',
    emoji: '🎨',
    phone: '+1-555-0104',
    notes: 'Docs Portal + design systems',
  },
  {
    id: DEMO_IDS.sam,
    full_name: 'Sam Okonkwo',
    email: 'sam.okonkwo@selfos.demo',
    role: 'sre',
    emoji: '🔧',
    phone: '+1-555-0105',
    notes: 'On-call / SRE for edge fleet',
  },
]

function stamp(data: Record<string, unknown>): Record<string, unknown> {
  const t = nowIso()
  return {
    ...data,
    created_at: (data.created_at as string) ?? t,
    updated_at: (data.updated_at as string) ?? t,
  }
}

async function put(
  sectionId: string,
  id: string,
  data: Record<string, unknown>,
): Promise<void> {
  await putRecord(sectionId, id, stamp({ ...data, id }))
}

export async function ensureDemoSeeded(): Promise<void> {
  const version = await getMeta<number>('seedVersion')
  if (version === DEMO_SEED_VERSION) {
    return
  }
  await clearAllDemoData()
  await applyDemoSeed()
  await setMeta('seedVersion', DEMO_SEED_VERSION)
  await setMeta('seededAt', nowIso())
  await setMeta('seededSections', sections.map((s) => s.id))
}

/** Full dataset — every section gets at least one row where meaningful. */
export async function applyDemoSeed(): Promise<void> {
  const id = DEMO_IDS

  // ── Core ──────────────────────────────────────────────────────────
  await put('providers', id.provider, {
    name: 'Hetzner',
    website: 'https://www.hetzner.com',
    notes: 'Demo cloud provider',
  })
  await put('providers', id.providerCf, {
    name: 'Cloudflare',
    website: 'https://www.cloudflare.com',
    notes: 'Demo DNS / CDN provider',
  })
  await put('providers', id.providerLinode, {
    name: 'Linode / Akamai',
    website: 'https://www.linode.com',
    notes: 'Demo Linode / Akamai Cloud provider',
  })
  await put('providers', id.providerArvan, {
    name: 'ArvanCloud',
    website: 'https://www.arvancloud.ir',
    notes: 'Demo ArvanCloud (IaaS + CDN)',
  })
  await put('providers', id.providerOvh, {
    name: 'OVHcloud',
    website: 'https://www.ovhcloud.com',
    notes: 'Demo OVHcloud provider',
  })

  await put('provider-accounts', id.providerAcct, {
    provider_id: id.provider,
    account_name: 'Hetzner Production',
    account_email: 'billing@selfos.demo',
    is_active: true,
    notes: 'Demo provider account',
  })
  await put('provider-accounts', id.providerAcctLinode, {
    provider_id: id.providerLinode,
    account_name: 'Linode Production',
    account_email: 'linode@selfos.demo',
    is_active: true,
    notes: 'Generic provider-account link for Linode',
  })
  await put('provider-accounts', id.providerAcctArvan, {
    provider_id: id.providerArvan,
    account_name: 'Arvan Production',
    account_email: 'arvan@selfos.demo',
    is_active: true,
    notes: 'Generic provider-account link for Arvan',
  })
  await put('provider-accounts', id.providerAcctOvh, {
    provider_id: id.providerOvh,
    account_name: 'OVH Production',
    account_email: 'ovh@selfos.demo',
    is_active: true,
    notes: 'Generic provider-account link for OVH',
  })

  await put('cloudflare-accounts', id.cloudflare, {
    account_email: 'cf@selfos.demo',
    account_name: 'SelfOS CF',
    api_token: 'demo-cf-token',
    project_id: id.project,
    is_active: true,
    notes: 'Primary Cloudflare account',
  })
  await put('cloudflare-accounts', id.cloudflare2, {
    account_email: 'cf.staging@selfos.demo',
    account_name: 'SelfOS CF Staging',
    api_token: 'demo-cf-staging-token',
    project_id: id.project2,
    is_active: true,
    notes: 'Staging / preview zones',
  })

  // Linode — production + staging
  await put('linode-accounts', id.linode, {
    account_email: 'linode@selfos.demo',
    api_token: 'demo-linode-token',
    account_username: 'selfos-demo',
    linode_user_id: '12345001',
    project_id: id.project,
    is_active: true,
    notes: 'Primary Linode account (US / EU workloads)',
  })
  await put('linode-accounts', id.linode2, {
    account_email: 'linode.staging@selfos.demo',
    api_token: 'demo-linode-staging-token',
    account_username: 'selfos-staging',
    linode_user_id: '12345002',
    project_id: id.project2,
    is_active: true,
    notes: 'Staging Linode account — short-lived instances',
  })

  await put('hetzner-accounts', id.hetzner, {
    account_email: 'hetzner@selfos.demo',
    api_token: 'demo-hetzner-token',
    account_name: 'SelfOS Hetzner',
    project_id: id.project,
    is_active: true,
    notes: 'Primary Hetzner cloud account',
  })
  await put('hetzner-accounts', id.hetzner2, {
    account_email: 'hetzner.dev@selfos.demo',
    api_token: 'demo-hetzner-dev-token',
    account_name: 'SelfOS Hetzner Dev',
    project_id: id.project5,
    is_active: true,
    notes: 'Dev / scratch Hetzner project',
  })

  await put('ovh-accounts', id.ovh, {
    account_email: 'ovh@selfos.demo',
    application_key: 'demo-ak',
    application_secret: 'demo-as',
    consumer_key: 'demo-ck',
    endpoint: 'ovh-eu',
    account_name: 'SelfOS OVH',
    project_id: id.project4,
    is_active: true,
    notes: 'Primary OVH EU account',
  })
  await put('ovh-accounts', id.ovh2, {
    account_email: 'ovh.ca@selfos.demo',
    application_key: 'demo-ak-ca',
    application_secret: 'demo-as-ca',
    consumer_key: 'demo-ck-ca',
    endpoint: 'ovh-ca',
    account_name: 'SelfOS OVH Canada',
    is_active: true,
    notes: 'Secondary OVH CA endpoint',
  })

  await put('azure-accounts', id.azure, {
    account_email: 'azure@selfos.demo',
    tenant_id: 'demo-tenant',
    client_id: 'demo-client',
    client_secret: 'demo-secret',
    subscription_id: 'demo-sub-id',
    subscription_name: 'SelfOS Azure',
    account_name: 'SelfOS Azure',
    is_active: true,
    notes: 'Primary Azure subscription',
  })
  await put('azure-accounts', id.azure2, {
    account_email: 'azure.dev@selfos.demo',
    tenant_id: 'demo-tenant-dev',
    client_id: 'demo-client-dev',
    client_secret: 'demo-secret-dev',
    subscription_id: 'demo-sub-dev-id',
    subscription_name: 'SelfOS Azure Dev',
    account_name: 'SelfOS Azure Dev',
    is_active: true,
    notes: 'Dev/test Azure subscription',
  })

  // Arvan — production (IaaS+CDN) + CDN-only
  await put('arvan-accounts', id.arvan, {
    account_email: 'arvan@selfos.demo',
    api_key: 'demo-arvan-key',
    account_name: 'SelfOS Arvan',
    project_id: id.project,
    account_balance_rials: 12_500_000,
    account_balance_display: '12,500,000 IRR',
    balance_synced_at: '2026-07-12T18:00:00Z',
    monthly_estimate_rials: 3_200_000,
    monthly_estimate_display: '~3.2M IRR / mo',
    cdn_domain_count: 2,
    instances_used: 2,
    cores_used: 4,
    ram_used_mb: 8192,
    billing_synced_at: '2026-07-12T18:00:00Z',
    is_active: true,
    notes: 'Primary ArvanCloud account (compute + CDN)',
  })
  await put('arvan-accounts', id.arvan2, {
    account_email: 'arvan.cdn@selfos.demo',
    api_key: 'demo-arvan-cdn-key',
    account_name: 'SelfOS Arvan CDN',
    project_id: id.project2,
    account_balance_rials: 4_100_000,
    account_balance_display: '4,100,000 IRR',
    balance_synced_at: '2026-07-11T12:00:00Z',
    monthly_estimate_rials: 890_000,
    monthly_estimate_display: '~890k IRR / mo',
    cdn_domain_count: 1,
    instances_used: 0,
    cores_used: 0,
    ram_used_mb: 0,
    billing_synced_at: '2026-07-11T12:00:00Z',
    is_active: true,
    notes: 'CDN-only Arvan account for Edge CDN project',
  })

  await put('blobs', id.blob, {
    storage_path: 'demo/readme.txt',
    original_filename: 'readme.txt',
    mime_type: 'text/plain',
    size_bytes: 128,
    sha256: 'demo00000000000000000000000000000000000000000000000000000000000000',
  })
  await put('blobs', id.blob2, {
    storage_path: 'demo/logo.png',
    original_filename: 'logo.png',
    mime_type: 'image/png',
    size_bytes: 4096,
    sha256: 'demo111111111111111111111111111111111111111111111111111111111111',
  })
  await put('blobs', id.blob3, {
    storage_path: 'demo/hetzner-june.pdf',
    original_filename: 'hetzner-june-2026.pdf',
    mime_type: 'application/pdf',
    size_bytes: 98234,
    sha256: 'demo222222222222222222222222222222222222222222222222222222222222',
  })

  await put('projects', id.project, {
    name: 'Northwind App',
    description: 'Customer-facing SaaS — app, API, and primary domain stack',
    status: 'active',
    color: '#14b8a6',
    start_date: '2026-01-01',
    notes: 'Primary production project (Hetzner + Linode + Arvan)',
  })
  await put('projects', id.project2, {
    name: 'Edge CDN',
    description: 'Global edge / CDN experiments and staging workloads',
    status: 'active',
    color: '#6366f1',
    start_date: '2026-03-01',
    notes: 'Uses Linode staging + Arvan CDN accounts',
  })
  await put('projects', id.project3, {
    name: 'Madmail Relay',
    description: 'Mail / relay platform deploy pipeline (demo)',
    status: 'active',
    color: '#f97316',
    start_date: '2026-02-15',
    notes: 'Deployment and messaging infra',
  })
  await put('projects', id.project4, {
    name: 'Internal Ops',
    description: 'Billing, wallets, payouts, and team tooling',
    status: 'active',
    color: '#eab308',
    start_date: '2025-11-01',
    notes: 'Finance + people home project',
  })
  await put('projects', id.project5, {
    name: 'Docs Portal',
    description: 'Public documentation and marketing site',
    status: 'active',
    color: '#0ea5e9',
    start_date: '2026-04-01',
    notes: 'Lightweight static site project',
  })
  await put('projects', id.project6, {
    name: 'Legacy Archive',
    description: 'Sunset systems kept for historical reference',
    status: 'archived',
    color: '#94a3b8',
    start_date: '2024-06-01',
    end_date: '2026-01-31',
    notes: 'No active servers — archive only',
  })
  await put('projects', id.project7, {
    name: 'Mobile Companion',
    description: 'Companion app + API for field ops',
    status: 'active',
    color: '#ec4899',
    start_date: '2026-05-01',
    notes: 'Early stage — Linode staging only',
  })

  // ── People ────────────────────────────────────────────────────────
  for (const person of DEMO_PEOPLE) {
    await put('people', person.id, {
      full_name: person.full_name,
      email: person.email,
      phone: person.phone ?? null,
      role: person.role,
      emoji: person.emoji,
      notes: person.notes ?? null,
      default_key_id: person.id === id.me ? id.personKey : null,
    })
  }

  // ── Websites ──────────────────────────────────────────────────────
  await put('websites', id.website, {
    name: 'GitHub',
    site_type: 'saas',
    url: 'https://github.com',
    is_cloudflare: false,
  })
  await put('websites', id.website2, {
    name: 'Cloudflare Dashboard',
    site_type: 'panel',
    url: 'https://dash.cloudflare.com',
    is_cloudflare: true,
  })
  await put('websites', id.website3, {
    name: 'Linode Cloud Manager',
    site_type: 'panel',
    url: 'https://cloud.linode.com',
    is_cloudflare: false,
  })
  await put('websites', id.website4, {
    name: 'ArvanCloud Panel',
    site_type: 'panel',
    url: 'https://panel.arvancloud.ir',
    is_cloudflare: false,
  })
  await put('websites', id.website5, {
    name: 'Figma',
    site_type: 'saas',
    url: 'https://www.figma.com',
    is_cloudflare: false,
  })
  await put('website-accounts', id.websiteAcct, {
    website_id: id.website,
    account_name: 'selfos-org',
    username: 'selfos-demo',
    role: 'owner',
    is_active: true,
    notes: 'Demo GitHub org account',
  })
  await put('website-accounts', id.websiteAcct2, {
    website_id: id.website2,
    account_name: 'SelfOS CF login',
    username: 'cf@selfos.demo',
    role: 'admin',
    is_active: true,
  })
  await put('website-accounts', id.websiteAcct3, {
    website_id: id.website3,
    account_name: 'Linode login',
    username: 'linode@selfos.demo',
    role: 'owner',
    is_active: true,
  })
  await put('website-accounts', id.websiteAcct4, {
    website_id: id.website5,
    account_name: 'SelfOS Design',
    username: 'avery.quinn@selfos.demo',
    role: 'editor',
    is_active: true,
  })

  // ── Domains ───────────────────────────────────────────────────────
  await put('porkbun-accounts', id.porkbun, {
    account_email: 'porkbun@selfos.demo',
    api_key: 'demo-pb-key',
    secret_api_key: 'demo-pb-secret',
    account_name: 'SelfOS Porkbun',
    is_active: true,
  })
  await put('porkbun-accounts', id.porkbun2, {
    account_email: 'porkbun.personal@selfos.demo',
    api_key: 'demo-pb-personal-key',
    secret_api_key: 'demo-pb-personal-secret',
    account_name: 'SelfOS Porkbun Personal',
    is_active: true,
    notes: 'Personal / side domains',
  })

  await put('domains', id.domain, {
    name: 'selfos.demo',
    status: 'active',
    owner_person_id: id.me,
    purchased_for_person_id: id.me,
    purchased_from_website_id: id.website2,
    managed_by_website_id: id.website2,
    cloudflare_account_id: id.cloudflare,
    cloudflare_zone_id: 'zone_selfos_demo_001',
    registrar: 'Cloudflare',
    purchase_date: '2025-06-15',
    purchase_price: 10.44,
    purchase_currency: 'USD',
    renewal_price: 12.99,
    renewal_currency: 'USD',
    expiry_date: '2027-06-15',
    auto_renew: true,
    dns_provider: 'Cloudflare',
    whois_privacy: true,
  })
  await put('domains', id.domain2, {
    name: 'northwind.app',
    status: 'active',
    owner_person_id: id.me,
    porkbun_account_id: id.porkbun,
    registrar: 'Porkbun',
    expiry_date: '2026-12-01',
    renewal_price: 9.99,
    renewal_currency: 'USD',
    auto_renew: true,
    dns_provider: 'Porkbun',
  })
  await put('domains', id.domain3, {
    name: 'arvan-edge.demo',
    status: 'active',
    owner_person_id: id.me,
    purchased_for_person_id: id.me,
    arvan_account_id: id.arvan,
    registrar: 'ArvanCloud',
    purchase_date: '2025-11-01',
    purchase_price: 0,
    purchase_currency: 'IRR',
    renewal_price: 0,
    renewal_currency: 'IRR',
    expiry_date: '2026-11-01',
    auto_renew: true,
    dns_provider: 'ArvanCloud',
    whois_privacy: true,
    notes: 'Demo domain on Arvan CDN',
  })
  await put('domains', id.domain4, {
    name: 'madmail.demo',
    status: 'active',
    owner_person_id: id.me,
    cloudflare_account_id: id.cloudflare,
    cloudflare_zone_id: 'zone_madmail_demo_001',
    registrar: 'Cloudflare',
    expiry_date: '2027-02-01',
    renewal_price: 10.44,
    renewal_currency: 'USD',
    auto_renew: true,
    dns_provider: 'Cloudflare',
    notes: 'Madmail Relay project domain',
  })
  await put('domains', id.domain5, {
    name: 'staging.selfos.dev',
    status: 'active',
    owner_person_id: id.me,
    cloudflare_account_id: id.cloudflare2,
    cloudflare_zone_id: 'zone_staging_selfos_001',
    registrar: 'Cloudflare',
    expiry_date: '2027-03-01',
    renewal_price: 10.44,
    renewal_currency: 'USD',
    auto_renew: true,
    dns_provider: 'Cloudflare',
    notes: 'Staging zone on CF staging account',
  })
  await put('domains', id.domainMeet, {
    name: 'meet.selfos.demo',
    status: 'active',
    owner_person_id: id.me,
    cloudflare_account_id: id.cloudflare,
    cloudflare_zone_id: 'zone_meet_selfos_001',
    registrar: 'Cloudflare',
    expiry_date: '2027-04-01',
    renewal_price: 10.44,
    renewal_currency: 'USD',
    auto_renew: true,
    dns_provider: 'Cloudflare',
    notes: 'Bedrud video domain (demo deploy)',
  })
  await put('domains', id.domainChat, {
    name: 'chat.selfos.demo',
    status: 'active',
    owner_person_id: id.me,
    cloudflare_account_id: id.cloudflare,
    cloudflare_zone_id: 'zone_chat_selfos_001',
    registrar: 'Cloudflare',
    expiry_date: '2027-04-01',
    renewal_price: 10.44,
    renewal_currency: 'USD',
    auto_renew: true,
    dns_provider: 'Cloudflare',
    notes: 'Chatmail Relay domain (demo deploy)',
  })

  await put('dns-records', id.dnsA, {
    domain_id: id.domain,
    server_id: id.server,
    record_type: 'A',
    host: '@',
    full_hostname: 'selfos.demo',
    value: '203.0.113.10',
    ttl: 300,
    proxied: true,
  })
  await put('dns-records', id.dnsWww, {
    domain_id: id.domain,
    record_type: 'CNAME',
    host: 'www',
    full_hostname: 'www.selfos.demo',
    value: 'selfos.demo',
    ttl: 300,
    proxied: true,
  })
  await put('dns-records', id.dnsArvan, {
    domain_id: id.domain3,
    server_id: id.server4,
    record_type: 'A',
    host: '@',
    full_hostname: 'arvan-edge.demo',
    value: '185.143.233.10',
    ttl: 120,
    proxied: true,
  })
  await put('dns-records', id.dnsMx, {
    domain_id: id.domain,
    record_type: 'MX',
    host: '@',
    full_hostname: 'selfos.demo',
    value: 'mail.selfos.demo',
    ttl: 3600,
    priority: 10,
    proxied: false,
  })
  await put('dns-records', id.dnsTxt, {
    domain_id: id.domain,
    record_type: 'TXT',
    host: '@',
    full_hostname: 'selfos.demo',
    value: 'v=spf1 include:_spf.google.com ~all',
    ttl: 3600,
    proxied: false,
  })
  await put('dns-records', id.dnsPorkbunA, {
    domain_id: id.domain2,
    server_id: id.server3,
    record_type: 'A',
    host: '@',
    full_hostname: 'northwind.app',
    value: '203.0.113.30',
    ttl: 300,
    proxied: false,
  })
  await put('dns-records', id.dnsMail, {
    domain_id: id.domain4,
    server_id: id.server3,
    record_type: 'A',
    host: '@',
    full_hostname: 'madmail.demo',
    value: '203.0.113.30',
    ttl: 300,
    proxied: true,
  })
  await put('dns-records', id.dnsApi, {
    domain_id: id.domain,
    server_id: id.server,
    record_type: 'A',
    host: 'api',
    full_hostname: 'api.selfos.demo',
    value: '203.0.113.10',
    ttl: 120,
    proxied: true,
  })
  await put('dns-records', id.dnsStaging, {
    domain_id: id.domain5,
    server_id: id.server7,
    record_type: 'A',
    host: '@',
    full_hostname: 'staging.selfos.dev',
    value: '203.0.113.40',
    ttl: 60,
    proxied: true,
  })
  await put('dns-records', id.dnsMeet, {
    domain_id: id.domainMeet,
    server_id: id.server8,
    record_type: 'A',
    host: '@',
    full_hostname: 'meet.selfos.demo',
    value: '203.0.113.50',
    ttl: 120,
    proxied: true,
  })
  await put('dns-records', id.dnsChat, {
    domain_id: id.domainChat,
    server_id: id.server5,
    record_type: 'A',
    host: '@',
    full_hostname: 'chat.selfos.demo',
    value: '185.143.233.20',
    ttl: 120,
    proxied: false,
  })

  await put('domain-activities', id.domainActivity, {
    domain_id: id.domain,
    action_type: 'renewed',
    description: 'Auto-renewed for 1 year',
    performed_by: 'me',
  })
  await put('domain-activities', id.domainActivity2, {
    domain_id: id.domain2,
    action_type: 'nameservers_updated',
    description: 'Pointed NS to Porkbun defaults',
    performed_by: 'me',
  })
  await put('domain-activities', id.domainActivity3, {
    domain_id: id.domain5,
    action_type: 'created',
    description: 'Registered staging zone',
    performed_by: 'me',
  })

  // ── Servers ───────────────────────────────────────────────────────
  // Hetzner
  await put('servers', id.server, {
    name: 'demo-edge-1',
    hostname: 'edge1.selfos.demo',
    status: 'active',
    ipv4: '203.0.113.10',
    region: 'fsn1',
    country_code: 'DE',
    latitude: 52.52,
    longitude: 13.405,
    server_type: 'cx22',
    cpu_cores: 2,
    ram_gb: 4,
    storage_gb: 40,
    os_name: 'Ubuntu',
    os_version: '24.04',
    init_system: 'systemd',
    ssh_user: 'root',
    ssh_port: 22,
    monthly_cost: 8.5,
    currency: 'USD',
    billing_period: 'monthly',
    hetzner_account_id: id.hetzner,
    renewal_date: '2026-08-01',
  })
  // Linode production — DB
  await put('servers', id.server2, {
    name: 'demo-db-1',
    hostname: 'db1.selfos.demo',
    status: 'active',
    ipv4: '203.0.113.20',
    ipv6: '2001:db8::20',
    region: 'us-east',
    country_code: 'US',
    latitude: 39.04,
    longitude: -77.49,
    server_type: 'g6-standard-2',
    cpu_cores: 2,
    ram_gb: 4,
    storage_gb: 80,
    os_name: 'Debian',
    os_version: '12',
    init_system: 'systemd',
    ssh_user: 'root',
    ssh_port: 22,
    monthly_cost: 24,
    currency: 'USD',
    billing_period: 'monthly',
    linode_account_id: id.linode,
    linode_instance_id: '51234001',
    renewal_date: '2026-08-05',
    notes: 'Linode Postgres / Redis host',
  })
  // Linode staging — Madmail managed service host
  await put('servers', id.server3, {
    name: 'madmail-eu-1',
    hostname: 'madmail-eu-1.selfos.demo',
    status: 'active',
    ipv4: '203.0.113.30',
    region: 'eu-west',
    country_code: 'GB',
    latitude: 51.5,
    longitude: -0.12,
    server_type: 'g6-standard-2',
    cpu_cores: 2,
    ram_gb: 4,
    storage_gb: 80,
    os_name: 'Debian',
    os_version: '12',
    init_system: 'systemd',
    ssh_user: 'root',
    ssh_port: 22,
    monthly_cost: 24,
    currency: 'USD',
    billing_period: 'monthly',
    linode_account_id: id.linode2,
    linode_instance_id: '51234002',
    renewal_date: '2026-08-03',
    notes: 'Managed services server — Madmail (demo deploy)',
  })
  // Arvan production — edge
  await put('servers', id.server4, {
    name: 'demo-arvan-edge',
    hostname: 'ir-edge1.selfos.demo',
    status: 'active',
    ipv4: '185.143.233.10',
    region: 'ir-thr-ba1',
    country_code: 'IR',
    latitude: 35.69,
    longitude: 51.39,
    server_type: 'g1-2-2-40',
    cpu_cores: 2,
    ram_gb: 2,
    storage_gb: 40,
    os_name: 'Ubuntu',
    os_version: '22.04',
    init_system: 'systemd',
    ssh_user: 'ubuntu',
    ssh_port: 22,
    monthly_cost: 12,
    currency: 'USD',
    billing_period: 'monthly',
    arvan_account_id: id.arvan,
    arvan_server_id: 'arvan-srv-demo-0001',
    renewal_date: '2026-08-08',
    notes: 'ArvanCloud Tehran edge for CDN origin',
  })
  // Arvan production — Chatmail relay managed service host
  await put('servers', id.server5, {
    name: 'relay-ir-1',
    hostname: 'relay-ir-1.selfos.demo',
    status: 'active',
    ipv4: '185.143.233.20',
    region: 'ir-thr-fr1',
    country_code: 'IR',
    latitude: 35.7,
    longitude: 51.4,
    server_type: 'g1-4-4-80',
    cpu_cores: 4,
    ram_gb: 4,
    storage_gb: 80,
    os_name: 'Debian',
    os_version: '12',
    init_system: 'systemd',
    ssh_user: 'ubuntu',
    ssh_port: 22,
    monthly_cost: 28,
    currency: 'USD',
    billing_period: 'monthly',
    arvan_account_id: id.arvan,
    arvan_server_id: 'arvan-srv-demo-0002',
    renewal_date: '2026-08-08',
    notes: 'Managed services server — Chatmail Relay (demo deploy)',
  })
  // OVH
  await put('servers', id.server6, {
    name: 'demo-ovh-backup',
    hostname: 'backup.ovh.selfos.demo',
    status: 'active',
    ipv4: '51.38.0.10',
    region: 'gra',
    country_code: 'FR',
    latitude: 50.99,
    longitude: 2.29,
    server_type: 's1-2',
    cpu_cores: 1,
    ram_gb: 2,
    storage_gb: 20,
    os_name: 'Ubuntu',
    os_version: '22.04',
    init_system: 'systemd',
    ssh_user: 'ubuntu',
    ssh_port: 22,
    monthly_cost: 3.5,
    currency: 'EUR',
    billing_period: 'monthly',
    ovh_account_id: id.ovh,
    renewal_date: '2026-08-12',
    notes: 'OVH backup / object storage host',
  })
  // Hetzner dev
  await put('servers', id.server7, {
    name: 'demo-hetzner-dev',
    hostname: 'dev1.selfos.demo',
    status: 'active',
    ipv4: '203.0.113.40',
    region: 'nbg1',
    country_code: 'DE',
    latitude: 49.45,
    longitude: 11.08,
    server_type: 'cx22',
    cpu_cores: 2,
    ram_gb: 4,
    storage_gb: 40,
    os_name: 'Ubuntu',
    os_version: '24.04',
    init_system: 'systemd',
    ssh_user: 'root',
    ssh_port: 22,
    monthly_cost: 8.5,
    currency: 'EUR',
    billing_period: 'monthly',
    hetzner_account_id: id.hetzner2,
    renewal_date: '2026-08-20',
    notes: 'Hetzner dev scratch box',
  })
  // Linode prod — Bedrud managed service host
  await put('servers', id.server8, {
    name: 'bedrud-us-1',
    hostname: 'bedrud-us-1.selfos.demo',
    status: 'active',
    ipv4: '203.0.113.50',
    region: 'us-central',
    country_code: 'US',
    latitude: 41.88,
    longitude: -87.63,
    server_type: 'g6-standard-2',
    cpu_cores: 2,
    ram_gb: 4,
    storage_gb: 80,
    os_name: 'Debian',
    os_version: '12',
    init_system: 'systemd',
    ssh_user: 'root',
    ssh_port: 22,
    monthly_cost: 24,
    currency: 'USD',
    billing_period: 'monthly',
    linode_account_id: id.linode,
    linode_instance_id: '51234003',
    renewal_date: '2026-08-05',
    notes: 'Managed services server — Bedrud video (demo deploy)',
  })

  await put('person-keys', id.personKey, {
    person_id: id.me,
    key_name: 'laptop',
    key_type: 'ssh',
    key_value: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDEMOseedselfoskey selfos-demo',
    fingerprint: 'SHA256:demoFingerprint0000000000000000000',
    is_active: true,
    notes: 'Demo SSH key',
  })
  await put('person-keys', id.personKey2, {
    person_id: id.riley,
    key_name: 'riley-workstation',
    key_type: 'ssh',
    key_value: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIrileyWorkStationKey selfos-demo',
    fingerprint: 'SHA256:demoFingerprintRiley0000000000000',
    is_active: true,
    notes: 'Riley deploy key',
  })
  await put('person-keys', id.personKey3, {
    person_id: id.sam,
    key_name: 'sam-yubikey',
    key_type: 'ssh',
    key_value: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIsamYubiKeyDemo selfos-demo',
    fingerprint: 'SHA256:demoFingerprintSam000000000000000',
    is_active: true,
    notes: 'SRE hardware-backed key',
  })

  await put('person-key-access', id.personKeyAccess, {
    key_id: id.personKey,
    person_id: id.riley,
    access_role: 'use',
    granted_at: '2026-01-15',
    notes: 'Riley may use laptop key',
  })
  await put('person-key-access', id.personKeyAccess2, {
    key_id: id.personKey2,
    person_id: id.me,
    access_role: 'admin',
    granted_at: '2026-02-01',
    notes: 'Owner can manage Riley key',
  })
  await put('person-key-access', id.personKeyAccess3, {
    key_id: id.personKey3,
    person_id: id.casey,
    access_role: 'use',
    granted_at: '2026-03-10',
    notes: 'Casey may use Sam SRE key for break-glass',
  })

  await put('server-access', id.serverAccess, {
    server_id: id.server,
    person_id: id.me,
    key_id: id.personKey,
    username: 'root',
    access_method: 'ssh_key',
    access_type: 'admin',
    granted_at: '2026-01-01',
  })
  await put('server-access', id.serverAccess2, {
    server_id: id.server2,
    person_id: id.me,
    key_id: id.personKey,
    username: 'root',
    access_method: 'ssh_key',
    access_type: 'admin',
    granted_at: '2026-02-01',
  })
  await put('server-access', id.serverAccess3, {
    server_id: id.server4,
    person_id: id.me,
    key_id: id.personKey,
    username: 'ubuntu',
    access_method: 'ssh_key',
    access_type: 'admin',
    granted_at: '2026-03-01',
  })
  await put('server-access', id.serverAccess4, {
    server_id: id.server3,
    person_id: id.riley,
    key_id: id.personKey,
    username: 'root',
    access_method: 'ssh_key',
    access_type: 'deploy',
    granted_at: '2026-04-01',
    notes: 'Riley deploys to Linode staging',
  })
  await put('server-access', id.serverAccess5, {
    server_id: id.server8,
    person_id: id.sam,
    key_id: id.personKey3,
    username: 'root',
    access_method: 'ssh_key',
    access_type: 'admin',
    granted_at: '2026-05-01',
    notes: 'SRE access to workers',
  })

  await put('server-services', id.serverService, {
    server_id: id.server,
    service_name: 'caddy',
    version: '2.8',
    port_start: 443,
    port_end: 443,
    web_ui_url: 'https://selfos.demo',
    is_web: true,
    is_running: true,
  })
  await put('server-services', id.serverService2, {
    server_id: id.server2,
    service_name: 'postgresql',
    version: '16',
    port_start: 5432,
    port_end: 5432,
    is_web: false,
    is_running: true,
  })
  await put('server-services', id.serverService3, {
    server_id: id.server4,
    service_name: 'nginx',
    version: '1.26',
    port_start: 443,
    port_end: 443,
    web_ui_url: 'https://arvan-edge.demo',
    is_web: true,
    is_running: true,
  })
  await put('server-services', id.serverService4, {
    server_id: id.server8,
    service_name: 'redis',
    version: '7.2',
    port_start: 6379,
    port_end: 6379,
    is_web: false,
    is_running: true,
  })
  await put('server-services', id.serverService5, {
    server_id: id.server3,
    service_name: 'madmail',
    version: '1.4.2',
    port_start: 443,
    port_end: 443,
    web_ui_url: 'https://madmail.demo',
    is_web: true,
    is_running: true,
  })

  await put('server-service-accounts', id.serverServiceAcct, {
    server_service_id: id.serverService,
    account_name: 'admin',
    username: 'admin',
    role_in_service: 'admin',
    is_active: true,
    access_url: 'https://selfos.demo/admin',
  })
  await put('server-service-accounts', id.serverServiceAcct2, {
    server_service_id: id.serverService2,
    account_name: 'app',
    username: 'northwind',
    role_in_service: 'app',
    is_active: true,
  })
  await put('server-service-accounts', id.serverServiceAcct3, {
    server_service_id: id.serverService5,
    account_name: 'madmail-admin',
    username: 'admin',
    role_in_service: 'admin',
    is_active: true,
    access_url: 'https://madmail.demo/admin',
  })

  await put('server-systemd-units', id.systemd, {
    server_id: id.server,
    unit_name: 'caddy.service',
    unit_type: 'service',
    is_enabled: true,
    is_active: true,
    description: 'Caddy web server',
  })
  await put('server-systemd-units', id.systemd2, {
    server_id: id.server2,
    unit_name: 'postgresql.service',
    unit_type: 'service',
    is_enabled: true,
    is_active: true,
    description: 'PostgreSQL database',
  })
  await put('server-systemd-units', id.systemd3, {
    server_id: id.server8,
    unit_name: 'redis.service',
    unit_type: 'service',
    is_enabled: true,
    is_active: true,
    description: 'Redis cache',
  })
  await put('server-systemd-units', id.systemd4, {
    server_id: id.server3,
    unit_name: 'madmail.service',
    unit_type: 'service',
    is_enabled: true,
    is_active: true,
    description: 'Madmail application',
  })

  await put('server-activities', id.serverActivity, {
    server_id: id.server,
    action_type: 'reboot',
    description: 'Scheduled reboot after kernel update',
    performed_by: 'me',
    ip_address: '198.51.100.1',
  })
  await put('server-activities', id.serverActivity2, {
    server_id: id.server4,
    action_type: 'provision',
    description: 'Created ArvanCloud instance via demo seed',
    performed_by: 'me',
    ip_address: '185.143.233.10',
  })
  await put('server-activities', id.serverActivity3, {
    server_id: id.server8,
    action_type: 'deploy',
    description: 'Rolled out worker image v0.4',
    performed_by: 'sam',
    ip_address: '198.51.100.20',
  })
  await put('server-activities', id.serverActivity4, {
    server_id: id.server7,
    action_type: 'create',
    description: 'Spun up Hetzner dev box',
    performed_by: 'me',
    ip_address: '203.0.113.40',
  })

  // ── Finance ───────────────────────────────────────────────────────
  await put('domain-invoices', id.domainInvoice, {
    domain_id: id.domain,
    person_id: id.me,
    amount: 12.99,
    currency: 'USD',
    due_date: '2026-08-10',
    status: 'pending',
    description: 'Domain renewal',
    invoice_number: 'DOM-2026-08',
  })
  await put('domain-invoices', id.domainInvoice2, {
    domain_id: id.domain2,
    person_id: id.me,
    amount: 9.99,
    currency: 'USD',
    due_date: '2026-07-15',
    status: 'paid',
    description: 'northwind.app renewal',
    invoice_number: 'DOM-2026-07-NW',
  })
  await put('domain-invoices', id.domainInvoice3, {
    domain_id: id.domain4,
    person_id: id.me,
    amount: 10.44,
    currency: 'USD',
    due_date: '2026-09-01',
    status: 'pending',
    description: 'madmail.demo renewal',
    invoice_number: 'DOM-2026-09-MM',
  })
  await put('domain-invoices', id.domainInvoice4, {
    domain_id: id.domain5,
    person_id: id.me,
    amount: 10.44,
    currency: 'USD',
    due_date: '2026-08-18',
    status: 'pending',
    description: 'staging.selfos.dev renewal',
    invoice_number: 'DOM-2026-08-STG',
  })
  await put('domain-invoices', id.domainInvoice5, {
    domain_id: id.domain,
    person_id: id.me,
    amount: 12.99,
    currency: 'USD',
    due_date: '2026-07-10',
    status: 'paid',
    description: 'selfos.demo prior renewal',
    invoice_number: 'DOM-2026-07',
  })

  await put('server-invoices', id.serverInvoice, {
    server_id: id.server,
    person_id: id.me,
    amount: 8.5,
    currency: 'USD',
    due_date: '2026-08-01',
    status: 'pending',
    description: 'Hetzner server monthly',
    invoice_number: 'SRV-2026-08',
  })
  await put('server-invoices', id.serverInvoice2, {
    server_id: id.server2,
    person_id: id.me,
    amount: 24,
    currency: 'USD',
    due_date: '2026-08-05',
    status: 'pending',
    description: 'Linode g6-standard-2 monthly',
    invoice_number: 'LND-2026-08',
  })
  await put('server-invoices', id.serverInvoice3, {
    server_id: id.server4,
    person_id: id.me,
    amount: 12,
    currency: 'USD',
    due_date: '2026-08-08',
    status: 'pending',
    description: 'ArvanCloud edge monthly (est. USD)',
    invoice_number: 'ARV-2026-08',
  })
  await put('server-invoices', id.serverInvoice4, {
    server_id: id.server6,
    person_id: id.me,
    amount: 3.5,
    currency: 'EUR',
    due_date: '2026-08-12',
    status: 'pending',
    description: 'OVH backup monthly',
    invoice_number: 'OVH-2026-08',
  })
  await put('server-invoices', id.serverInvoice5, {
    server_id: id.server7,
    person_id: id.me,
    amount: 8.5,
    currency: 'EUR',
    due_date: '2026-08-20',
    status: 'pending',
    description: 'Hetzner dev monthly',
    invoice_number: 'HTZ-DEV-2026-08',
  })
  await put('server-invoices', id.serverInvoice6, {
    server_id: id.server8,
    person_id: id.me,
    amount: 12,
    currency: 'USD',
    due_date: '2026-08-05',
    status: 'pending',
    description: 'Linode worker monthly',
    invoice_number: 'LND-WKR-2026-08',
  })

  await put('hetzner-invoices', id.hetznerInvoice, {
    hetzner_account_id: id.hetzner,
    invoice_number: 'HTZ-DEMO-001',
    invoice_date: '2026-07-01',
    customer_id: 'CUST-DEMO',
    currency: 'EUR',
    subtotal_excl_vat: 7.14,
    tax_rate: 19,
    tax_amount: 1.36,
    total_incl_vat: 8.5,
    status: 'imported',
    extracted_data: '{"demo":true}',
    source_filename: 'hetzner-demo.pdf',
    blob_id: id.blob,
  })
  await put('hetzner-invoices', id.hetznerInvoice2, {
    hetzner_account_id: id.hetzner2,
    invoice_number: 'HTZ-DEMO-002',
    invoice_date: '2026-07-01',
    customer_id: 'CUST-DEMO-DEV',
    currency: 'EUR',
    subtotal_excl_vat: 7.14,
    tax_rate: 19,
    tax_amount: 1.36,
    total_incl_vat: 8.5,
    status: 'imported',
    extracted_data: '{"demo":true,"account":"dev"}',
    source_filename: 'hetzner-june-2026.pdf',
    blob_id: id.blob3,
  })

  await put('hetzner-invoice-items', id.hetznerInvoiceItem, {
    hetzner_invoice_id: id.hetznerInvoice,
    position: 1,
    product_code: 'CX22',
    description: 'CX22 cloud server',
    unit: 'month',
    quantity: 1,
    unit_price_excl_vat: 7.14,
    total_excl_vat: 7.14,
    server_id: id.server,
  })
  await put('hetzner-invoice-items', id.hetznerInvoiceItem2, {
    hetzner_invoice_id: id.hetznerInvoice,
    position: 2,
    product_code: 'TRAFFIC',
    description: 'Traffic overage',
    unit: 'TB',
    quantity: 0.2,
    unit_price_excl_vat: 1.0,
    total_excl_vat: 0.2,
    server_id: id.server,
  })
  await put('hetzner-invoice-items', id.hetznerInvoiceItem3, {
    hetzner_invoice_id: id.hetznerInvoice2,
    position: 1,
    product_code: 'CX22',
    description: 'CX22 dev server',
    unit: 'month',
    quantity: 1,
    unit_price_excl_vat: 7.14,
    total_excl_vat: 7.14,
    server_id: id.server7,
  })

  await put('subscriptions', id.sub, {
    name: 'GitHub Pro',
    description: 'Team plan (demo)',
    person_id: id.me,
    amount: 4,
    currency: 'USD',
    billing_cycle: 'monthly',
    status: 'active',
    next_billing_date: '2026-08-01',
    cancel_reminder_date: '2026-07-25',
    auto_renew: true,
    category: 'software',
    website_id: id.website,
  })
  await put('subscriptions', id.sub2, {
    name: '1Password Families',
    description: 'Password manager',
    person_id: id.me,
    amount: 19.95,
    currency: 'USD',
    billing_cycle: 'yearly',
    status: 'active',
    next_billing_date: '2026-11-01',
    auto_renew: true,
    category: 'software',
  })
  await put('subscriptions', id.sub3, {
    name: 'Figma Professional',
    description: 'Design seats',
    person_id: id.avery,
    amount: 15,
    currency: 'USD',
    billing_cycle: 'monthly',
    status: 'active',
    next_billing_date: '2026-08-03',
    cancel_reminder_date: '2026-07-20',
    auto_renew: true,
    category: 'software',
    website_id: id.website5,
  })
  await put('subscriptions', id.sub4, {
    name: 'Vercel Pro',
    description: 'Frontend hosting',
    person_id: id.me,
    amount: 20,
    currency: 'USD',
    billing_cycle: 'monthly',
    status: 'active',
    next_billing_date: '2026-08-09',
    auto_renew: true,
    category: 'hosting',
  })

  await put('subscription-invoices', id.subInvoice, {
    subscription_id: id.sub,
    person_id: id.me,
    amount: 4,
    currency: 'USD',
    due_date: '2026-08-01',
    status: 'pending',
    description: 'August charge',
    invoice_number: 'SUB-2026-08',
  })
  await put('subscription-invoices', id.subInvoice2, {
    subscription_id: id.sub3,
    person_id: id.avery,
    amount: 15,
    currency: 'USD',
    due_date: '2026-08-03',
    status: 'pending',
    description: 'Figma August',
    invoice_number: 'SUB-FIG-2026-08',
  })
  await put('subscription-invoices', id.subInvoice3, {
    subscription_id: id.sub4,
    person_id: id.me,
    amount: 20,
    currency: 'USD',
    due_date: '2026-08-09',
    status: 'pending',
    description: 'Vercel August',
    invoice_number: 'SUB-VCL-2026-08',
  })

  await put('payouts', id.payout, {
    name: 'Jordan monthly',
    person_id: id.jordan,
    project_id: id.project4,
    amount: 2000,
    currency: 'USD',
    frequency: 'monthly',
    payment_day: 6,
    status: 'active',
    start_date: '2026-06-06',
    next_payment_date: '2026-08-06',
    description: 'Internal Ops stipend (Northwind + ops)',
  })
  await put('payouts', id.payout2, {
    name: 'Riley weekly support',
    person_id: id.riley,
    project_id: id.project3,
    amount: 400,
    currency: 'USD',
    frequency: 'weekly',
    payment_day: 1,
    status: 'active',
    next_payment_date: '2026-07-14',
    description: 'Madmail Relay contractor retainer',
  })
  await put('payouts', id.payout3, {
    name: 'Casey ops monthly',
    person_id: id.casey,
    project_id: id.project2,
    amount: 1200,
    currency: 'USD',
    frequency: 'monthly',
    payment_day: 15,
    status: 'active',
    start_date: '2026-05-15',
    next_payment_date: '2026-08-15',
    description: 'Edge CDN ops retainer',
  })
  await put('payouts', id.payout4, {
    name: 'Avery design retainer',
    person_id: id.avery,
    project_id: id.project5,
    amount: 800,
    currency: 'USD',
    frequency: 'monthly',
    payment_day: 20,
    status: 'active',
    start_date: '2026-04-20',
    next_payment_date: '2026-08-20',
    description: 'Docs Portal design retainer',
  })

  await put('wallets', id.wallet, {
    name: 'Treasury ETH',
    network: 'ethereum',
    address: '0x000000000000000000000000000000000000dEaD',
    person_id: id.me,
    is_active: true,
    native_balance: '1.25',
    native_symbol: 'ETH',
    notes: 'Demo wallet (public address only)',
  })
  await put('wallets', id.wallet2, {
    name: 'Ops USDC',
    network: 'ethereum',
    address: '0x000000000000000000000000000000000000bEEF',
    person_id: id.me,
    is_active: true,
    native_balance: '0.02',
    native_symbol: 'ETH',
    notes: 'USDC ops float (demo)',
  })
  await put('wallets', id.wallet3, {
    name: 'Jordan BTC',
    network: 'bitcoin',
    address: 'bc1qdemo00000000000000000000000000000000',
    person_id: id.jordan,
    is_active: true,
    native_balance: '0.015',
    native_symbol: 'BTC',
    notes: 'Contractor receive wallet (demo)',
  })

  await put('wallet-transactions', id.walletTx1, {
    wallet_id: id.wallet,
    person_id: id.me,
    payout_id: id.payout,
    tx_hash: '0xdemoabc123',
    direction: 'out',
    amount: '0.55',
    asset_symbol: 'ETH',
    amount_usd: 2000,
    status: 'confirmed',
    tx_timestamp: '2026-07-06T12:00:00Z',
    notes: 'Payout settlement to Jordan Blake',
    category: 'payout',
    ignored: false,
  })
  await put('wallet-transactions', id.walletTx2, {
    wallet_id: id.wallet,
    person_id: id.me,
    tx_hash: '0xdemodef456',
    direction: 'in',
    amount: '0.1',
    asset_symbol: 'ETH',
    amount_usd: 350,
    status: 'confirmed',
    tx_timestamp: '2026-07-02T09:00:00Z',
    notes: 'Deposit',
    ignored: false,
  })
  await put('wallet-transactions', id.walletTx3, {
    wallet_id: id.wallet2,
    person_id: id.me,
    payout_id: id.payout2,
    tx_hash: '0xdemoghi789',
    direction: 'out',
    amount: '400',
    asset_symbol: 'USDC',
    amount_usd: 400,
    status: 'confirmed',
    tx_timestamp: '2026-07-07T15:00:00Z',
    notes: 'Riley weekly USDC payout',
    category: 'payout',
    ignored: false,
  })
  await put('wallet-transactions', id.walletTx4, {
    wallet_id: id.wallet3,
    person_id: id.jordan,
    payout_id: id.payout,
    tx_hash: 'btc_demo_tx_001',
    direction: 'in',
    amount: '0.03',
    asset_symbol: 'BTC',
    amount_usd: 1950,
    status: 'confirmed',
    tx_timestamp: '2026-07-06T18:00:00Z',
    notes: 'Received monthly stipend',
    category: 'payout',
    ignored: false,
  })
  await put('wallet-transactions', id.walletTx5, {
    wallet_id: id.wallet,
    person_id: id.me,
    tx_hash: '0xdemojkl012',
    direction: 'out',
    amount: '0.01',
    asset_symbol: 'ETH',
    amount_usd: 35,
    status: 'confirmed',
    tx_timestamp: '2026-07-08T11:00:00Z',
    notes: 'Gas top-up / dust',
    category: 'fee',
    ignored: true,
  })

  await put('exchange-rates', id.rateEth, {
    from_currency: 'ETH',
    to_currency: 'USD',
    rate: 3500,
    rate_date: '2026-07-13',
    source: 'demo',
  })
  await put('exchange-rates', id.rateBtc, {
    from_currency: 'BTC',
    to_currency: 'USD',
    rate: 65000,
    rate_date: '2026-07-13',
    source: 'demo',
  })
  await put('exchange-rates', id.rateEur, {
    from_currency: 'EUR',
    to_currency: 'USD',
    rate: 1.08,
    rate_date: '2026-07-13',
    source: 'demo',
  })
  await put('exchange-rates', id.rateUsd, {
    from_currency: 'USDC',
    to_currency: 'USD',
    rate: 1,
    rate_date: '2026-07-13',
    source: 'demo',
  })
  await put('exchange-rates', id.rateIrr, {
    from_currency: 'IRR',
    to_currency: 'USD',
    rate: 0.000024,
    rate_date: '2026-07-13',
    source: 'demo',
  })

  // ── Relations ─────────────────────────────────────────────────────
  await put('server-projects', `${id.server}_${id.project}`, {
    server_id: id.server,
    project_id: id.project,
    role: 'production',
  })
  await put('server-projects', `${id.server2}_${id.project}`, {
    server_id: id.server2,
    project_id: id.project,
    role: 'database',
  })
  await put('server-projects', `${id.server3}_${id.project2}`, {
    server_id: id.server3,
    project_id: id.project2,
    role: 'staging',
  })
  await put('server-projects', `${id.server4}_${id.project}`, {
    server_id: id.server4,
    project_id: id.project,
    role: 'cdn-origin',
  })
  await put('server-projects', `${id.server5}_${id.project}`, {
    server_id: id.server5,
    project_id: id.project,
    role: 'app',
  })
  await put('server-projects', `${id.server6}_${id.project4}`, {
    server_id: id.server6,
    project_id: id.project4,
    role: 'backup',
  })
  await put('server-projects', `${id.server3}_${id.project3}`, {
    server_id: id.server3,
    project_id: id.project3,
    role: 'relay',
  })
  await put('server-projects', `${id.server7}_${id.project5}`, {
    server_id: id.server7,
    project_id: id.project5,
    role: 'dev',
  })
  await put('server-projects', `${id.server8}_${id.project}`, {
    server_id: id.server8,
    project_id: id.project,
    role: 'worker',
  })
  await put('server-projects', `${id.server3}_${id.project7}`, {
    server_id: id.server3,
    project_id: id.project7,
    role: 'api',
  })

  await put('project-people', `${id.project}_${id.jordan}`, {
    project_id: id.project,
    person_id: id.jordan,
    role: 'contractor',
  })
  await put('project-people', `${id.project}_${id.me}`, {
    project_id: id.project,
    person_id: id.me,
    role: 'owner',
  })
  await put('project-people', `${id.project}_${id.riley}`, {
    project_id: id.project,
    person_id: id.riley,
    role: 'developer',
  })
  await put('project-people', `${id.project2}_${id.casey}`, {
    project_id: id.project2,
    person_id: id.casey,
    role: 'ops',
  })
  await put('project-people', `${id.project2}_${id.me}`, {
    project_id: id.project2,
    person_id: id.me,
    role: 'owner',
  })
  await put('project-people', `${id.project2}_${id.riley}`, {
    project_id: id.project2,
    person_id: id.riley,
    role: 'developer',
  })
  await put('project-people', `${id.project3}_${id.me}`, {
    project_id: id.project3,
    person_id: id.me,
    role: 'owner',
  })
  await put('project-people', `${id.project3}_${id.casey}`, {
    project_id: id.project3,
    person_id: id.casey,
    role: 'ops',
  })
  await put('project-people', `${id.project3}_${id.riley}`, {
    project_id: id.project3,
    person_id: id.riley,
    role: 'developer',
  })
  await put('project-people', `${id.project4}_${id.me}`, {
    project_id: id.project4,
    person_id: id.me,
    role: 'owner',
  })
  await put('project-people', `${id.project4}_${id.jordan}`, {
    project_id: id.project4,
    person_id: id.jordan,
    role: 'contractor',
    notes: 'Payouts routed under Internal Ops',
  })
  await put('project-people', `${id.project5}_${id.me}`, {
    project_id: id.project5,
    person_id: id.me,
    role: 'owner',
  })
  await put('project-people', `${id.project5}_${id.riley}`, {
    project_id: id.project5,
    person_id: id.riley,
    role: 'developer',
  })
  await put('project-people', `${id.project6}_${id.me}`, {
    project_id: id.project6,
    person_id: id.me,
    role: 'owner',
  })
  await put('project-people', `${id.project5}_${id.avery}`, {
    project_id: id.project5,
    person_id: id.avery,
    role: 'designer',
  })
  await put('project-people', `${id.project}_${id.sam}`, {
    project_id: id.project,
    person_id: id.sam,
    role: 'sre',
  })
  await put('project-people', `${id.project2}_${id.sam}`, {
    project_id: id.project2,
    person_id: id.sam,
    role: 'sre',
  })
  await put('project-people', `${id.project7}_${id.me}`, {
    project_id: id.project7,
    person_id: id.me,
    role: 'owner',
  })
  await put('project-people', `${id.project7}_${id.riley}`, {
    project_id: id.project7,
    person_id: id.riley,
    role: 'developer',
  })
  await put('project-people', `${id.project7}_${id.avery}`, {
    project_id: id.project7,
    person_id: id.avery,
    role: 'designer',
  })

  await put('project-domains', `${id.project}_${id.domain}`, {
    project_id: id.project,
    domain_id: id.domain,
    role: 'primary',
  })
  await put('project-domains', `${id.project2}_${id.domain2}`, {
    project_id: id.project2,
    domain_id: id.domain2,
    role: 'primary',
  })
  await put('project-domains', `${id.project}_${id.domain3}`, {
    project_id: id.project,
    domain_id: id.domain3,
    role: 'cdn',
  })
  await put('project-domains', `${id.project5}_${id.domain}`, {
    project_id: id.project5,
    domain_id: id.domain,
    role: 'docs-host',
    notes: 'Docs share selfos.demo apex in demo seed',
  })
  await put('project-domains', `${id.project3}_${id.domain4}`, {
    project_id: id.project3,
    domain_id: id.domain4,
    role: 'primary',
  })
  await put('project-domains', `${id.project7}_${id.domain5}`, {
    project_id: id.project7,
    domain_id: id.domain5,
    role: 'staging',
  })
  await put('project-domains', `${id.project3}_${id.domainMeet}`, {
    project_id: id.project3,
    domain_id: id.domainMeet,
    role: 'bedrud',
  })
  await put('project-domains', `${id.project3}_${id.domainChat}`, {
    project_id: id.project3,
    domain_id: id.domainChat,
    role: 'relay',
  })

  await put('project-dns-records', `${id.project}_${id.dnsA}`, {
    project_id: id.project,
    dns_record_id: id.dnsA,
    role: 'apex',
  })
  await put('project-dns-records', `${id.project}_${id.dnsWww}`, {
    project_id: id.project,
    dns_record_id: id.dnsWww,
    role: 'www',
  })
  await put('project-dns-records', `${id.project}_${id.dnsArvan}`, {
    project_id: id.project,
    dns_record_id: id.dnsArvan,
    role: 'arvan-apex',
  })
  await put('project-dns-records', `${id.project}_${id.dnsApi}`, {
    project_id: id.project,
    dns_record_id: id.dnsApi,
    role: 'api',
  })
  await put('project-dns-records', `${id.project3}_${id.dnsMail}`, {
    project_id: id.project3,
    dns_record_id: id.dnsMail,
    role: 'apex',
  })
  await put('project-dns-records', `${id.project7}_${id.dnsStaging}`, {
    project_id: id.project7,
    dns_record_id: id.dnsStaging,
    role: 'staging-apex',
  })

  // hetzner-invoice-items already seeded above

  await put('blob-references', id.blobRef, {
    blob_id: id.blob,
    reference_type: 'hetzner_invoices',
    reference_id: id.hetznerInvoice,
    role: 'source_pdf',
  })
  await put('blob-references', id.blobRef2, {
    blob_id: id.blob3,
    reference_type: 'hetzner_invoices',
    reference_id: id.hetznerInvoice2,
    role: 'source_pdf',
  })

  // ── Meta ──────────────────────────────────────────────────────────
  await put('tags', id.tagProd, {
    name: 'production',
    color: '#22c55e',
    description: 'Production systems',
  })
  await put('tags', id.tagTeam, {
    name: 'team',
    color: '#14b8a6',
    description: 'People / contractors',
  })
  await put('tags', id.tagFinance, {
    name: 'finance',
    color: '#f59e0b',
    description: 'Billing related',
  })
  await put('tags', id.tagCloud, {
    name: 'cloud',
    color: '#3b82f6',
    description: 'Cloud provider accounts',
  })
  await put('tags', id.tagProject, {
    name: 'project',
    color: '#a855f7',
    description: 'Featured / portfolio projects',
  })
  await put('tags', id.tagStaging, {
    name: 'staging',
    color: '#f472b6',
    description: 'Non-production environments',
  })

  await put('tag-assignments', id.tagAssign1, {
    tag_id: id.tagProd,
    taggable_type: 'servers',
    taggable_id: id.server,
    assigned_by: id.me,
  })
  await put('tag-assignments', id.tagAssign2, {
    tag_id: id.tagTeam,
    taggable_type: 'people',
    taggable_id: id.jordan,
    assigned_by: id.me,
  })
  await put('tag-assignments', id.tagAssign3, {
    tag_id: id.tagFinance,
    taggable_type: 'payouts',
    taggable_id: id.payout,
    assigned_by: id.me,
  })
  await put('tag-assignments', id.tagAssign4, {
    tag_id: id.tagCloud,
    taggable_type: 'linode_accounts',
    taggable_id: id.linode,
    assigned_by: id.me,
  })
  await put('tag-assignments', id.tagAssign5, {
    tag_id: id.tagCloud,
    taggable_type: 'arvan_accounts',
    taggable_id: id.arvan,
    assigned_by: id.me,
  })
  await put('tag-assignments', id.tagAssign6, {
    tag_id: id.tagProject,
    taggable_type: 'projects',
    taggable_id: id.project,
    assigned_by: id.me,
  })
  await put('tag-assignments', id.tagAssign7, {
    tag_id: id.tagProject,
    taggable_type: 'projects',
    taggable_id: id.project3,
    assigned_by: id.me,
  })
  await put('tag-assignments', id.tagAssign8, {
    tag_id: id.tagFinance,
    taggable_type: 'projects',
    taggable_id: id.project4,
    assigned_by: id.me,
  })
  await put('tag-assignments', id.tagAssign9, {
    tag_id: id.tagStaging,
    taggable_type: 'servers',
    taggable_id: id.server3,
    assigned_by: id.me,
  })
  await put('tag-assignments', id.tagAssign10, {
    tag_id: id.tagProd,
    taggable_type: 'servers',
    taggable_id: id.server8,
    assigned_by: id.me,
  })

  // ── Background jobs (Jobs sheet + /deploy + /deploy/services) ─────
  const tJob = nowIso()
  // Completed Madmail → appears under Deploy → Services
  await put('background-jobs', id.jobDeploy, {
    job_type: 'deployment',
    status: 'completed',
    title: 'Deploy madmail (madmail-eu-1)',
    message: 'Madmail installed successfully (demo)',
    payload: {
      app: 'madmail',
      app_domain: 'madmail.demo',
      label: 'madmail-eu-1',
      linode_account_id: id.linode2,
      region: 'eu-west',
      instance_type: 'g6-standard-2',
      domain_id: id.domain4,
      dns_host: '@',
      acme_email: 'ops@selfos.demo',
    },
    summary: {
      app: 'madmail',
      server_id: id.server3,
      server_label: 'madmail-eu-1',
      ipv4: '203.0.113.30',
      app_domain: 'madmail.demo',
      dns_record_created: true,
      madmail_stats: {
        version: '1.4.2-demo',
        registered_users: 128,
        imap_connections: 14,
        imap_unique_ips: 9,
        turn_relays: 2,
        shadowsocks_connections: 3,
        shadowsocks_unique_ips: 2,
        sent_messages: 4521,
        received_messages: 5102,
        outbound_messages: 890,
        uptime: '12d 4h',
        disk_percent_used: 38.5,
        disk_used_bytes: 32_212_254_720,
        disk_total_bytes: 83_886_080_000,
        disk_available_bytes: 51_673_825_280,
        registration_tokens: 4,
        email_server_connection_ips: 6,
        email_server_domain_servers: 2,
        email_server_ip_servers: 1,
        push_mode: 'fcm',
        push_enabled: true,
      },
      madmail_admin: {
        admin_web_enabled: 'enabled',
        admin_web_path: '/admin',
        admin_api_url: 'https://madmail.demo/admin/api',
        admin_token: 'demo-madmail-admin-token',
      },
      madmail_stats_synced_at: '2026-07-12T20:00:00Z',
    },
    started_at: '2026-07-10T10:00:00Z',
    finished_at: '2026-07-10T10:12:00Z',
    created_at: '2026-07-10T10:00:00Z',
    updated_at: '2026-07-12T20:00:00Z',
    has_log_archive: true,
  })
  // Completed Bedrud → Services
  await put('background-jobs', id.jobBedrud, {
    job_type: 'deployment',
    status: 'completed',
    title: 'Deploy bedrud (bedrud-us-1)',
    message: 'Bedrud installed successfully (demo)',
    payload: {
      app: 'bedrud',
      app_domain: 'meet.selfos.demo',
      label: 'bedrud-us-1',
      linode_account_id: id.linode,
      region: 'us-central',
      instance_type: 'g6-standard-2',
      domain_id: id.domainMeet,
      dns_host: '@',
      acme_email: 'ops@selfos.demo',
      bedrud_version: 'v1.2.0',
    },
    summary: {
      app: 'bedrud',
      server_id: id.server8,
      server_label: 'bedrud-us-1',
      ipv4: '203.0.113.50',
      app_domain: 'meet.selfos.demo',
      dns_record_created: true,
      bedrud_version: 'v1.2.0',
      bedrud_users: 6,
    },
    started_at: '2026-07-08T09:00:00Z',
    finished_at: '2026-07-08T09:18:00Z',
    created_at: '2026-07-08T09:00:00Z',
    updated_at: '2026-07-08T09:18:00Z',
    has_log_archive: true,
  })
  // Completed Chatmail Relay → Services
  await put('background-jobs', id.jobRelay, {
    job_type: 'deployment',
    status: 'completed',
    title: 'Deploy relay (relay-ir-1)',
    message: 'Chatmail relay installed successfully (demo)',
    payload: {
      app: 'relay',
      app_domain: 'chat.selfos.demo',
      label: 'relay-ir-1',
      linode_account_id: id.linode,
      region: 'us-east',
      domain_id: id.domainChat,
      dns_host: '@',
      acme_email: 'ops@selfos.demo',
    },
    summary: {
      app: 'relay',
      server_id: id.server5,
      server_label: 'relay-ir-1',
      ipv4: '185.143.233.20',
      app_domain: 'chat.selfos.demo',
      dns_record_created: true,
      relay_registration_open: true,
      relay_registered_accounts: 42,
      relay_registration_synced_at: '2026-07-12T18:30:00Z',
    },
    started_at: '2026-07-05T14:00:00Z',
    finished_at: '2026-07-05T14:28:00Z',
    created_at: '2026-07-05T14:00:00Z',
    updated_at: '2026-07-12T18:30:00Z',
    has_log_archive: true,
  })
  // In-progress deploy (shows on /deploy/jobs, not services)
  await put('background-jobs', id.jobDeployRunning, {
    job_type: 'deployment',
    status: 'running',
    title: 'Deploy madmail (madmail-staging)',
    message: 'Provisioning Linode instance…',
    payload: {
      app: 'madmail',
      app_domain: 'staging.selfos.dev',
      label: 'madmail-staging',
      linode_account_id: id.linode2,
      region: 'eu-west',
      domain_id: id.domain5,
    },
    summary: {
      app: 'madmail',
      server_id: id.server7,
      server_label: 'madmail-staging',
      ipv4: null,
      app_domain: 'staging.selfos.dev',
      dns_record_created: false,
    },
    started_at: tJob,
    finished_at: null,
    created_at: tJob,
    updated_at: tJob,
    has_log_archive: false,
  })
  // Failed deploy (jobs list)
  await put('background-jobs', id.jobDeployFailed, {
    job_type: 'deployment',
    status: 'failed',
    title: 'Deploy bedrud (bedrud-failed)',
    message: 'Demo failure: Cloudflare DNS API timeout (simulated)',
    payload: {
      app: 'bedrud',
      app_domain: 'broken.selfos.demo',
      label: 'bedrud-failed',
      linode_account_id: id.linode,
    },
    summary: null,
    started_at: '2026-07-11T16:00:00Z',
    finished_at: '2026-07-11T16:04:00Z',
    created_at: '2026-07-11T16:00:00Z',
    updated_at: '2026-07-11T16:04:00Z',
    has_log_archive: false,
  })
  await put('background-jobs', id.jobSync, {
    job_type: 'cloudflare_account_sync',
    status: 'completed',
    title: 'Sync Cloudflare account',
    message: 'Imported 2 zones (demo)',
    payload: { cloudflare_account_id: id.cloudflare },
    summary: {
      domains_created: 0,
      domains_updated: 2,
      dns_created: 3,
    },
    started_at: '2026-07-11T08:00:00Z',
    finished_at: '2026-07-11T08:01:30Z',
    created_at: '2026-07-11T08:00:00Z',
    updated_at: '2026-07-11T08:01:30Z',
    has_log_archive: false,
  })
  await put('background-jobs', id.jobImport, {
    job_type: 'hetzner_account_import',
    status: 'completed',
    title: 'Import Hetzner account',
    message: '1 server linked (demo)',
    payload: { hetzner_account_id: id.hetzner },
    summary: { servers_created: 0, servers_updated: 1 },
    started_at: '2026-07-09T14:00:00Z',
    finished_at: '2026-07-09T14:02:00Z',
    created_at: '2026-07-09T14:00:00Z',
    updated_at: '2026-07-09T14:02:00Z',
    has_log_archive: false,
  })
  await put('background-jobs', id.jobRunning, {
    job_type: 'server_introspect',
    status: 'running',
    title: 'Introspect demo-edge-1',
    message: 'Scanning systemd units…',
    payload: { server_id: id.server },
    summary: null,
    started_at: tJob,
    finished_at: null,
    created_at: tJob,
    updated_at: tJob,
    has_log_archive: false,
  })
  await put('background-jobs', id.jobFailed, {
    job_type: 'linode_account_sync',
    status: 'failed',
    title: 'Sync Linode staging',
    message: 'Demo failure: rate limited by provider (simulated)',
    payload: { linode_account_id: id.linode2 },
    summary: { error: 'rate_limited' },
    started_at: '2026-07-12T11:00:00Z',
    finished_at: '2026-07-12T11:00:05Z',
    created_at: '2026-07-12T11:00:00Z',
    updated_at: '2026-07-12T11:00:05Z',
    has_log_archive: false,
  })

  // ── SSH sessions (demo fake PTY — open /ssh to interact) ──────────
  await put('ssh-sessions', id.sshSession1, {
    label: 'madmail-eu-1 · root',
    host: '203.0.113.30',
    port: 22,
    username: 'root',
    status: 'connected',
    error_message: null,
    cols: 120,
    rows: 40,
    created_at: '2026-07-12T09:00:00Z',
    updated_at: '2026-07-13T08:00:00Z',
  })
  await put('ssh-sessions', id.sshSession2, {
    label: 'demo-db-1 · root',
    host: '203.0.113.20',
    port: 22,
    username: 'root',
    status: 'connected',
    error_message: null,
    cols: 100,
    rows: 36,
    created_at: '2026-07-11T16:00:00Z',
    updated_at: '2026-07-13T08:00:00Z',
  })
  await put('ssh-sessions', id.sshSession3, {
    label: 'bedrud-us-1 · root',
    host: '203.0.113.50',
    port: 22,
    username: 'root',
    status: 'connected',
    error_message: null,
    cols: 120,
    rows: 40,
    created_at: '2026-07-13T07:30:00Z',
    updated_at: '2026-07-13T08:05:00Z',
  })
}

export async function resetDemoData(): Promise<void> {
  await clearAllDemoData()
  await ensureDemoSeeded()
}

export function installDemoDevHelpers(): void {
  if (typeof window === 'undefined') return
  ;(window as unknown as { __SELFOS_DEMO_RESET__?: () => Promise<void> })
    .__SELFOS_DEMO_RESET__ = async () => {
    await resetDemoData()
    window.location.reload()
  }
}
