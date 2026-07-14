import { apiGet, apiPost } from '@/lib/api'

export type HetznerLocation = {
  name: string
  city: string
  country: string
  description: string
}

export type HetznerTypePrice = {
  hourly: number
  monthly: number
  currency: string
}

export type HetznerType = {
  name: string
  description: string
  category: string
  cores: number
  memory: number
  disk: number
  architecture: string
  deprecated: boolean
  price: HetznerTypePrice
}

export type HetznerTypeLocationOffer = {
  location: string
  available: boolean
  price?: HetznerTypePrice
}

export type HetznerCatalogPlan = {
  name: string
  description: string
  category: string
  cores: number
  memory: number
  disk: number
  architecture: string
  deprecated: boolean
  locations: HetznerTypeLocationOffer[]
}

export type HetznerTypeCatalog = {
  locations: HetznerLocation[]
  plans: HetznerCatalogPlan[]
}

export type HetznerImage = {
  name: string
  description: string
  os_flavor: string
  os_version?: string | null
  architecture: string
}

export type HetznerSshKey = {
  id: number
  name: string
  fingerprint: string
  public_key: string
}

export type HetznerSshKeysResponse = {
  default_key_label: string
  default_key_ids: number[]
  keys: HetznerSshKey[]
}

export type HetznerLabel = {
  label: string
}

export function pickDefaultSshKeyIds(response: HetznerSshKeysResponse): number[] {
  if (response.default_key_ids.length > 0) {
    return response.default_key_ids
  }
  const label = response.default_key_label.trim()
  if (!label) {
    return []
  }
  return response.keys
    .filter((key) => key.name === label)
    .map((key) => key.id)
}

export type CreateHetznerServerResponse = {
  hetzner_server_id: string
  server_id: string
  label: string
  status: string
  ipv4?: string | null
}

export type CreateHetznerServerInput = {
  location: string
  server_type: string
  name: string
  image: string
  authorized_ssh_key_ids: number[]
  labels: string[]
}

const base = (accountId: string) => `/api/v1/hetzner-accounts/${accountId}/create`

export function fetchHetznerCreateLocations(accountId: string) {
  return apiGet<HetznerLocation[]>(`${base(accountId)}/regions`)
}

export function fetchHetznerCreateTypes(accountId: string, location: string) {
  const params = new URLSearchParams({ location })
  return apiGet<HetznerType[]>(`${base(accountId)}/types?${params}`)
}

export function fetchHetznerCreateTypeCatalog(accountId: string) {
  return apiGet<HetznerTypeCatalog>(`${base(accountId)}/type-catalog`)
}

function imageArchitectureRank(architecture: string): number {
  const normalized = architecture.trim().toLowerCase()
  return normalized === 'x86' || normalized === 'x86_64' ? 0 : 1
}

export function dedupeHetznerImages(images: HetznerImage[]): HetznerImage[] {
  const byName = new Map<string, HetznerImage>()
  for (const image of images) {
    const existing = byName.get(image.name)
    if (
      !existing ||
      imageArchitectureRank(image.architecture) <
        imageArchitectureRank(existing.architecture)
    ) {
      byName.set(image.name, image)
    }
  }
  return [...byName.values()].sort((left, right) =>
    left.description.localeCompare(right.description),
  )
}

export function fetchHetznerCreateImages(accountId: string) {
  return apiGet<HetznerImage[]>(`${base(accountId)}/images`).then(
    dedupeHetznerImages,
  )
}

export function fetchHetznerCreateSshKeys(accountId: string) {
  return apiGet<HetznerSshKeysResponse>(`${base(accountId)}/ssh-keys`)
}

export function fetchHetznerCreateLabels(accountId: string) {
  return apiGet<HetznerLabel[]>(`${base(accountId)}/labels`)
}

export function createHetznerServer(
  accountId: string,
  input: CreateHetznerServerInput,
) {
  return apiPost<CreateHetznerServerResponse>(
    `${base(accountId)}/server`,
    input,
  )
}

export type HetznerPlanTab = {
  id: string
  label: string
  description: string
  learnMoreUrl: string
}

const HETZNER_PLAN_TAB_ORDER = [
  'cost_optimized',
  'cost-optimized',
  'shared',
  'regular_purpose',
  'dedicated',
  'general_purpose',
] as const

export const HETZNER_PLAN_TABS: HetznerPlanTab[] = [
  {
    id: 'cost_optimized',
    label: 'Cost-optimized',
    description:
      'Intel-based CX plans with the lowest monthly prices. Availability varies by region.',
    learnMoreUrl: 'https://www.hetzner.com/cloud/cost-optimized',
  },
  {
    id: 'cost-optimized',
    label: 'Cost-optimized',
    description:
      'Intel-based CX plans with the lowest monthly prices. Availability varies by region.',
    learnMoreUrl: 'https://www.hetzner.com/cloud/cost-optimized',
  },
  {
    id: 'shared',
    label: 'Shared',
    description:
      'Cost-efficient plans with shared vCPU performance, ideal for development and small workloads.',
    learnMoreUrl: 'https://docs.hetzner.com/cloud/servers/overview/',
  },
  {
    id: 'regular_purpose',
    label: 'Regular',
    description:
      'AMD-based CPX plans with balanced shared vCPU performance for everyday workloads.',
    learnMoreUrl: 'https://www.hetzner.com/cloud/regular-performance',
  },
  {
    id: 'dedicated',
    label: 'Dedicated',
    description:
      'Dedicated vCPU plans for consistent performance on production workloads.',
    learnMoreUrl: 'https://docs.hetzner.com/cloud/servers/overview/',
  },
  {
    id: 'general_purpose',
    label: 'Dedicated CPU',
    description:
      'CCX plans with dedicated AMD vCPUs for consistently high performance.',
    learnMoreUrl: 'https://docs.hetzner.com/cloud/servers/overview/',
  },
]

type HetznerPlanCategorySource = Pick<HetznerType, 'category'>

export function hetznerPlanTabIds(plans: HetznerPlanCategorySource[]): string[] {
  const fromPlans = [
    ...new Set(
      plans
        .map((plan) => normalizeHetznerPlanCategory(plan.category))
        .filter(Boolean),
    ),
  ]
  const knownOrder = HETZNER_PLAN_TAB_ORDER.filter((id) => fromPlans.includes(id))
  const extras = fromPlans
    .filter((id) => !HETZNER_PLAN_TAB_ORDER.includes(id as (typeof HETZNER_PLAN_TAB_ORDER)[number]))
    .sort()
  return [...knownOrder, ...extras]
}

export function plansForTab(plans: HetznerType[], tabId: string): HetznerType[] {
  return plans
    .filter((plan) => plan.category === tabId)
    .sort((left, right) => left.price.monthly - right.price.monthly)
}

export function locationOffer(
  plan: HetznerCatalogPlan,
  location: string,
): HetznerTypeLocationOffer | undefined {
  return plan.locations.find((offer) => offer.location === location)
}

export function isPlanAvailableInLocation(
  plan: HetznerCatalogPlan,
  location: string,
): boolean {
  return locationOffer(plan, location)?.available ?? false
}

export function availableLocationOffers(
  plan: HetznerCatalogPlan,
): HetznerTypeLocationOffer[] {
  return plan.locations.filter((offer) => offer.available && offer.price)
}

function catalogPlanSortKey(plan: HetznerCatalogPlan): number {
  const prices = availableLocationOffers(plan)
    .map((offer) => offer.price?.monthly)
    .filter((value): value is number => value != null)
  return prices.length > 0 ? Math.min(...prices) : Number.POSITIVE_INFINITY
}

export function normalizeHetznerPlanCategory(category: string): string {
  const normalized = category.trim()
  return normalized === 'cost-optimized' ? 'cost_optimized' : normalized
}

export function planMatchesHetznerTab(
  plan: HetznerPlanCategorySource,
  tabId: string,
): boolean {
  return (
    normalizeHetznerPlanCategory(plan.category) ===
    normalizeHetznerPlanCategory(tabId)
  )
}

export function catalogPlansForTab(
  plans: HetznerCatalogPlan[],
  tabId: string,
  selectedLocation: string,
): HetznerCatalogPlan[] {
  return plans
    .filter((plan) => planMatchesHetznerTab(plan, tabId))
    .sort((left, right) => {
      const leftAvailable = isPlanAvailableInLocation(left, selectedLocation)
      const rightAvailable = isPlanAvailableInLocation(right, selectedLocation)
      if (leftAvailable !== rightAvailable) {
        return leftAvailable ? -1 : 1
      }
      return catalogPlanSortKey(left) - catalogPlanSortKey(right)
    })
}

export function catalogPlanToHetznerType(
  plan: HetznerCatalogPlan,
  location: string,
): HetznerType | undefined {
  const offer = locationOffer(plan, location)
  if (!offer?.available || !offer.price) {
    return undefined
  }
  return {
    name: plan.name,
    description: plan.description,
    category: plan.category,
    cores: plan.cores,
    memory: plan.memory,
    disk: plan.disk,
    architecture: plan.architecture,
    deprecated: plan.deprecated,
    price: offer.price,
  }
}

export function pickCheapestCatalogPlanInLocation(
  plans: HetznerCatalogPlan[],
  location: string,
): HetznerCatalogPlan | undefined {
  const eligible = plans.filter(
    (plan) => !plan.deprecated && isPlanAvailableInLocation(plan, location),
  )
  if (eligible.length === 0) {
    return undefined
  }
  return eligible.reduce((cheapest, plan) => {
    const cheapestPrice = locationOffer(cheapest, location)?.price?.monthly
    const planPrice = locationOffer(plan, location)?.price?.monthly
    if (cheapestPrice == null) {
      return plan
    }
    if (planPrice == null) {
      return cheapest
    }
    return planPrice < cheapestPrice ? plan : cheapest
  })
}

const PREFERRED_HETZNER_LOCATIONS = [
  'fsn1',
  'nbg1',
  'hel1',
  'ash',
  'hil',
  'sin',
] as const

export function pickPreferredHetznerLocation(
  locations: HetznerLocation[],
): HetznerLocation | undefined {
  if (locations.length === 0) {
    return undefined
  }
  for (const preferred of PREFERRED_HETZNER_LOCATIONS) {
    const match = locations.find((location) => location.name === preferred)
    if (match) {
      return match
    }
  }
  return locations[0]
}

export function pickCheapestHetznerPlan(
  plans: HetznerType[],
): HetznerType | undefined {
  const eligible = plans.filter((plan) => !plan.deprecated)
  const candidates = eligible.length > 0 ? eligible : plans
  if (candidates.length === 0) {
    return undefined
  }
  return candidates.reduce((cheapest, plan) =>
    plan.price.monthly < cheapest.price.monthly ? plan : cheapest,
  )
}

export function defaultPlanTabForPlan(
  plans: HetznerPlanCategorySource[],
  plan: HetznerPlanCategorySource | undefined,
): string {
  const tabs = hetznerPlanTabIds(plans)
  if (!plan) {
    return tabs[0] ?? 'shared'
  }
  return tabs.includes(plan.category) ? plan.category : (tabs[0] ?? plan.category)
}

export function activePlanTab(tabId: string): HetznerPlanTab {
  return (
    HETZNER_PLAN_TABS.find((item) => item.id === tabId) ?? {
      id: tabId,
      label: tabId,
      description: 'Hetzner server plans in this category.',
      learnMoreUrl: 'https://docs.hetzner.com/cloud/servers/overview/',
    }
  )
}

export function formatPlanMonthly(price: number, currency = 'EUR'): string {
  return price.toLocaleString('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

export function formatPlanHourly(price: number, currency = 'EUR'): string {
  const digits = price < 0.01 ? 4 : 3
  const formatted = price.toFixed(digits)
  return currency === 'EUR' ? `€${formatted}` : `$${formatted}`
}

/** Hetzner API returns server type memory in GB (not MiB like Linode). */
export function formatHetznerPlanRam(memoryGb: number): string {
  return memoryGb >= 1
    ? `${memoryGb % 1 === 0 ? memoryGb : memoryGb.toFixed(1)} GB`
    : `${Math.round(memoryGb * 1024)} MB`
}

export function formatPlanStorage(diskGb: number): string {
  return `${diskGb % 1 === 0 ? diskGb : diskGb.toFixed(1)} GB`
}

export function locationDisplayLabel(location: HetznerLocation | undefined): string {
  if (!location) {
    return '—'
  }
  const description = location.description?.trim()
  if (description) {
    return description
  }
  const city = location.city?.trim()
  if (city) {
    return city
  }
  return location.name
}