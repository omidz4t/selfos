import { ApiError, apiGet, apiPost } from '@/lib/api'

export type LinodeRegion = {
  id: string
  country: string
  label?: string | null
  capabilities: string[]
  status?: string | null
  site_type?: string | null
}

export function isCreatableLinodeRegion(region: LinodeRegion): boolean {
  const statusOk = region.status?.trim().toLowerCase() === 'ok'
  const siteType = region.site_type?.trim().toLowerCase()
  const coreSite = !siteType || siteType === 'core'
  const hasLinodes = region.capabilities.includes('Linodes')
  return statusOk && coreSite && hasLinodes
}

export function creatableLinodeRegions(regions: LinodeRegion[]): LinodeRegion[] {
  return regions.filter(isCreatableLinodeRegion)
}

export type LinodeType = {
  id: string
  label: string
  class: string
  memory: number
  vcpus: number
  disk: number
  transfer: number
  price: {
    hourly: number
    monthly: number
  }
  network_out?: number | null
  deprecated: boolean
}

export type LinodeImage = {
  id: string
  label: string
  vendor?: string | null
  deprecated: boolean
  is_public?: boolean | null
}

export type LinodeSshKey = {
  id: number
  label: string
  ssh_key: string
}

export type LinodeManagedKeyStatus = {
  person_key_id: string
  person_id: string
  key_name: string
  on_linode: boolean
  linode_key_id?: number | null
  uploadable: boolean
}

export type LinodeSshKeysResponse = {
  me_person_id: string
  me_person_name: string
  me_has_keys: boolean
  default_key_label: string
  default_key_ids: number[]
  keys: LinodeSshKey[]
  managed_keys: LinodeManagedKeyStatus[]
}

export function pickDefaultSshKeyIds(response: LinodeSshKeysResponse): number[] {
  if (response.default_key_ids.length > 0) {
    return response.default_key_ids
  }
  const label = response.default_key_label.trim()
  if (label) {
    const byLabel = response.keys
      .filter((key) => key.label === label)
      .map((key) => key.id)
    if (byLabel.length > 0) {
      return byLabel
    }
  }
  return (response.managed_keys ?? [])
    .filter(
      (key): key is LinodeManagedKeyStatus & { linode_key_id: number } =>
        key.on_linode && typeof key.linode_key_id === 'number',
    )
    .map((key) => key.linode_key_id)
}

export type LinodeTag = {
  label: string
}

export type CreateLinodeInstanceResponse = {
  linode_instance_id: string
  server_id: string
  label: string
  status: string
  ipv4?: string | null
  server_access_granted: number
}

export type CreateLinodeInstanceInput = {
  region: string
  instance_type: string
  label: string
  image: string
  root_pass?: string
  authorized_ssh_key_ids: number[]
  tags: string[]
}

const base = (accountId: string) => `/api/v1/linode-accounts/${accountId}/create`

/** Matches backend Linode create catalog cache (regions + per-region types). */
export const LINODE_CREATE_CATALOG_STALE_MS = 24 * 60 * 60 * 1000

export function shouldRetryLinodeCreateCatalogQuery(
  failureCount: number,
  error: unknown,
): boolean {
  if (error instanceof ApiError && error.status === 400) {
    return false
  }
  return failureCount < 2
}

export function fetchLinodeCreateRegions(accountId: string) {
  return apiGet<LinodeRegion[]>(`${base(accountId)}/regions`)
}

type LinodeTypeWire = Omit<LinodeType, 'class'> & {
  class?: string
  class_name?: string
}

export function linodePlanClass(plan: {
  class?: string
  class_name?: string
}): string {
  const fromClass = plan.class?.trim()
  if (fromClass) {
    return fromClass
  }
  return plan.class_name?.trim() ?? ''
}

function normalizeLinodeType(plan: LinodeTypeWire): LinodeType {
  return {
    ...plan,
    class: linodePlanClass(plan),
  }
}

export function fetchLinodeCreateTypes(accountId: string, region: string) {
  const params = new URLSearchParams({ region })
  return apiGet<LinodeTypeWire[]>(`${base(accountId)}/types?${params}`).then(
    (plans) => plans.map(normalizeLinodeType),
  )
}

export function fetchLinodeCreateImages(accountId: string) {
  return apiGet<LinodeImage[]>(`${base(accountId)}/images`)
}

export function fetchLinodeCreateSshKeys(accountId: string) {
  return apiGet<LinodeSshKeysResponse>(`${base(accountId)}/ssh-keys`)
}

export function syncLinodeManagedKeys(accountId: string) {
  return apiPost<LinodeSshKeysResponse>(
    `${base(accountId)}/sync-managed-keys`,
    {},
  )
}

export function fetchLinodeCreateTags(accountId: string) {
  return apiGet<LinodeTag[]>(`${base(accountId)}/tags`)
}

export function createLinodeInstance(
  accountId: string,
  input: CreateLinodeInstanceInput,
) {
  return apiPost<CreateLinodeInstanceResponse>(
    `${base(accountId)}/instance`,
    input,
  )
}

export type LinodePlanTab = {
  id: string
  label: string
  classes: string[]
  description: string
  learnMoreUrl: string
}

export const LINODE_PLAN_TABS: LinodePlanTab[] = [
  {
    id: 'dedicated',
    label: 'Dedicated CPU',
    classes: ['dedicated'],
    description:
      'Dedicated CPU instances are fully dedicated virtual machines. They provide predictable compute resources and are a good fit for production workloads.',
    learnMoreUrl:
      'https://www.linode.com/docs/products/compute/compute-instances/plans/dedicated-cpu/',
  },
  {
    id: 'shared',
    label: 'Shared CPU',
    classes: ['nanode', 'standard'],
    description:
      'Shared CPU instances are good for medium-duty workloads and are a good mix of performance, resources, and price.',
    learnMoreUrl:
      'https://www.linode.com/docs/products/compute/compute-instances/plans/shared-cpu/',
  },
  {
    id: 'highmem',
    label: 'High Memory',
    classes: ['highmem'],
    description:
      'High Memory plans are optimized for in-memory databases and caches, as well as data analysis and processing.',
    learnMoreUrl:
      'https://www.linode.com/docs/products/compute/compute-instances/plans/high-memory/',
  },
  {
    id: 'gpu',
    label: 'GPU',
    classes: ['gpu'],
    description:
      'GPU plans provide dedicated NVIDIA GPUs for machine learning, scientific computing, and video processing.',
    learnMoreUrl:
      'https://www.linode.com/docs/products/compute/compute-instances/plans/gpu/',
  },
  {
    id: 'premium',
    label: 'Premium CPU',
    classes: ['premium'],
    description:
      'Premium CPU plans are optimized for CPU-intensive workloads like video encoding, machine learning, and data processing.',
    learnMoreUrl:
      'https://www.linode.com/docs/products/compute/compute-instances/plans/premium-cpu/',
  },
  {
    id: 'accelerated',
    label: 'Accelerated',
    classes: ['accelerated', 'metal'],
    description:
      'Accelerated plans provide direct hardware access with Bare Metal instances for maximum performance.',
    learnMoreUrl:
      'https://www.linode.com/docs/products/compute/compute-instances/plans/bare-metal/',
  },
]

export function plansForTab(plans: LinodeType[], tabId: string): LinodeType[] {
  const tab = LINODE_PLAN_TABS.find((item) => item.id === tabId)
  if (!tab) {
    return plans
  }
  return plans.filter((plan) => tab.classes.includes(linodePlanClass(plan)))
}

export function activePlanTab(tabId: string): LinodePlanTab {
  return LINODE_PLAN_TABS.find((item) => item.id === tabId) ?? LINODE_PLAN_TABS[1]
}

export function formatPlanMonthly(price: number): string {
  return price.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

export function formatPlanHourly(price: number): string {
  const digits = price < 0.01 ? 4 : 3
  return `$${price.toFixed(digits)}`
}

export function formatPlanRam(memoryMb: number): string {
  const gb = memoryMb / 1024
  return gb >= 1 ? `${gb % 1 === 0 ? gb : gb.toFixed(1)} GB` : `${memoryMb} MB`
}

export function formatPlanStorage(diskMb: number): string {
  const gb = diskMb / 1024
  return `${gb % 1 === 0 ? gb : gb.toFixed(1)} GB`
}

/** Linode API `transfer` is monthly network transfer in GB. */
export function formatPlanTransfer(transferGb: number): string {
  if (transferGb >= 1024) {
    const tb = transferGb / 1024
    return `${tb % 1 === 0 ? tb : tb.toFixed(1)} TB`
  }
  return `${transferGb} GB`
}

export function formatPlanNetwork(plan: LinodeType): string {
  const networkIn = 40
  const networkOut = plan.network_out ?? 1
  return `${networkIn} Gbps / ${networkOut} Gbps`
}