import { IconInfoCircle } from '@tabler/icons-react'

import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { hetznerBrandColor } from '@/lib/hetzner-brand'
import {
  activePlanTab,
  availableLocationOffers,
  catalogPlansForTab,
  formatPlanHourly,
  formatPlanMonthly,
  formatHetznerPlanRam,
  formatPlanStorage,
  hetznerPlanTabIds,
  isPlanAvailableInLocation,
  locationDisplayLabel,
  locationOffer,
  pickCheapestCatalogPlanInLocation,
  type HetznerPlanTab,
  type HetznerTypeCatalog,
} from '@/lib/hetzner-create-api'
import { cn } from '@/lib/utils'

type HetznerPlanTableProps = {
  catalog: HetznerTypeCatalog | undefined
  selectedLocation: string
  planTab: string
  selectedPlanName: string
  locationSelected: boolean
  isLoading: boolean
  error?: unknown
  onPlanTabChange: (tabId: string) => void
  onPlanSelect: (planName: string) => void
}

function PlanTabBar({
  tabs,
  activeTabId,
  disabled,
  onChange,
}: {
  tabs: string[]
  activeTabId: string
  disabled: boolean
  onChange: (tabId: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-border/60">
      {tabs.map((tabId) => {
        const tab = activePlanTab(tabId)
        const active = tabId === activeTabId
        return (
          <button
            key={tabId}
            type="button"
            disabled={disabled}
            onClick={() => onChange(tabId)}
            className={cn(
              '-mb-px border-b-2 px-0.5 pb-2 text-sm transition-colors disabled:opacity-50',
              active
                ? 'border-current font-medium text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
            style={active ? { borderColor: hetznerBrandColor } : undefined}
          >
            <span className="inline-flex items-center gap-1">
              {tab.label}
              {tabId === 'dedicated' ? (
                <IconInfoCircle className="size-3.5 opacity-70" aria-hidden />
              ) : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function PlanTabDescription({ tab }: { tab: HetznerPlanTab }) {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      {tab.description}{' '}
      <a
        href={tab.learnMoreUrl}
        target="_blank"
        rel="noreferrer"
        className="font-medium hover:underline"
        style={{ color: hetznerBrandColor }}
      >
        Learn more
      </a>{' '}
      about Hetzner {tab.label.toLowerCase()} plans.
    </p>
  )
}

function planLoadErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message
  }
  return 'Failed to load Hetzner plans.'
}

function locationLabel(
  catalog: HetznerTypeCatalog | undefined,
  locationName: string,
): string {
  const location = catalog?.locations.find((entry) => entry.name === locationName)
  if (location) {
    return locationDisplayLabel(location)
  }
  return locationName
}

function PlanAvailabilityPopover({
  catalog,
  planName,
  availableOffers,
}: {
  catalog: HetznerTypeCatalog | undefined
  planName: string
  availableOffers: ReturnType<typeof availableLocationOffers>
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="text-xs font-medium text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground"
          onClick={(event) => event.stopPropagation()}
        >
          Not available
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="z-[220] w-64 p-3"
        onClick={(event) => event.stopPropagation()}
      >
        <PopoverHeader className="gap-1.5">
          <PopoverTitle className="text-sm">{planName}</PopoverTitle>
          <PopoverDescription className="text-xs">
            {availableOffers.length > 0
              ? 'Available in these regions:'
              : 'Not available in any region on this account.'}
          </PopoverDescription>
        </PopoverHeader>
        {availableOffers.length > 0 ? (
          <ul className="mt-2 space-y-1.5 text-xs">
            {availableOffers.map((offer) => (
              <li
                key={offer.location}
                className="flex items-baseline justify-between gap-3"
              >
                <span className="min-w-0 font-medium">
                  {locationLabel(catalog, offer.location)}
                  <span className="ml-1 font-normal text-muted-foreground">
                    ({offer.location})
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {offer.price
                    ? formatPlanMonthly(
                        offer.price.monthly,
                        offer.price.currency ?? 'EUR',
                      )
                    : '—'}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

export function HetznerPlanTable({
  catalog,
  selectedLocation,
  planTab,
  selectedPlanName,
  locationSelected,
  isLoading,
  error,
  onPlanTabChange,
  onPlanSelect,
}: HetznerPlanTableProps) {
  const plans = catalog?.plans ?? []
  const tabs = hetznerPlanTabIds(plans)
  const activeTab = planTab || tabs[0] || 'shared'
  const tab = activePlanTab(activeTab)
  const visiblePlans = catalogPlansForTab(plans, activeTab, selectedLocation)
  const availableInRegion = visiblePlans.filter((plan) =>
    isPlanAvailableInLocation(plan, selectedLocation),
  )
  const cheapestVisiblePlan = pickCheapestCatalogPlanInLocation(
    visiblePlans,
    selectedLocation,
  )
  const loadError = error ? planLoadErrorMessage(error) : null
  const currency = (() => {
    for (const plan of plans) {
      for (const offer of plan.locations) {
        if (offer.price?.currency) {
          return offer.price.currency
        }
      }
    }
    return 'EUR'
  })()

  return (
    <div className="space-y-3">
      {tabs.length > 0 ? (
        <PlanTabBar
          tabs={tabs}
          activeTabId={activeTab}
          disabled={!locationSelected}
          onChange={onPlanTabChange}
        />
      ) : null}
      <PlanTabDescription tab={tab} />

      {locationSelected &&
      !isLoading &&
      !loadError &&
      visiblePlans.length > 0 &&
      availableInRegion.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          None of these plans are available in the selected region. Click{' '}
          <span className="font-medium">Not available</span> on a row to see
          which regions offer it.
        </p>
      ) : null}

      {!locationSelected ? (
        <p className="text-xs text-muted-foreground">
          Select a region to view plans and prices.
        </p>
      ) : isLoading ? (
        <p className="text-xs text-muted-foreground">Loading plans…</p>
      ) : loadError ? (
        <p className="text-xs text-destructive">{loadError}</p>
      ) : visiblePlans.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No plans in this category.
        </p>
      ) : (
        <div className="max-h-[min(58vh,36em)] overflow-auto rounded-lg border border-border/70 bg-muted/10">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-10" />
                <TableHead>Plan</TableHead>
                <TableHead>Monthly</TableHead>
                <TableHead>Hourly</TableHead>
                <TableHead>RAM</TableHead>
                <TableHead>CPUs</TableHead>
                <TableHead>Storage</TableHead>
                <TableHead>Architecture</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visiblePlans.map((plan) => {
                const selected = selectedPlanName === plan.name
                const available = isPlanAvailableInLocation(plan, selectedLocation)
                const offer = locationOffer(plan, selectedLocation)
                const alternateOffers = availableLocationOffers(plan)

                return (
                  <TableRow
                    key={plan.name}
                    className={cn(
                      available ? 'cursor-pointer' : 'opacity-60',
                      selected && available && 'bg-[#d50c2d]/10 hover:bg-[#d50c2d]/12',
                    )}
                    onClick={() => {
                      if (available) {
                        onPlanSelect(plan.name)
                      }
                    }}
                  >
                    <TableCell className="w-10 pr-0">
                      <input
                        type="radio"
                        name="hetzner-plan"
                        checked={selected && available}
                        disabled={!available}
                        onChange={() => onPlanSelect(plan.name)}
                        onClick={(event) => event.stopPropagation()}
                        className="size-4 accent-[#d50c2d] disabled:cursor-not-allowed"
                        aria-label={`Select ${plan.description}`}
                      />
                    </TableCell>
                    <TableCell className="min-w-[8.5rem] font-medium">
                      <span className="inline-flex items-center gap-2">
                        {plan.description}
                        {available && cheapestVisiblePlan?.name === plan.name ? (
                          <span
                            className="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: `${hetznerBrandColor}18`,
                              color: hetznerBrandColor,
                            }}
                          >
                            Lowest price
                          </span>
                        ) : null}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {available && offer?.price ? (
                        formatPlanMonthly(offer.price.monthly, currency)
                      ) : (
                        <PlanAvailabilityPopover
                          catalog={catalog}
                          planName={plan.description}
                          availableOffers={alternateOffers}
                        />
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {available && offer?.price
                        ? formatPlanHourly(offer.price.hourly, currency)
                        : '—'}
                    </TableCell>
                    <TableCell>{formatHetznerPlanRam(plan.memory)}</TableCell>
                    <TableCell className="tabular-nums">{plan.cores}</TableCell>
                    <TableCell>{formatPlanStorage(plan.disk)}</TableCell>
                    <TableCell className="text-xs uppercase text-muted-foreground">
                      {plan.architecture}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}