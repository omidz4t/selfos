import { IconInfoCircle } from '@tabler/icons-react'

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { linodeBrandColor } from '@/lib/linode-brand'
import {
  activePlanTab,
  formatPlanHourly,
  formatPlanMonthly,
  formatPlanNetwork,
  formatPlanRam,
  formatPlanStorage,
  formatPlanTransfer,
  LINODE_PLAN_TABS,
  plansForTab,
  type LinodePlanTab,
  type LinodeType,
} from '@/lib/linode-create-api'
import { cn } from '@/lib/utils'

type LinodePlanTableProps = {
  plans: LinodeType[]
  planTab: string
  selectedPlanId: string
  regionSelected: boolean
  isLoading: boolean
  error?: unknown
  onPlanTabChange: (tabId: string) => void
  onPlanSelect: (planId: string) => void
}

function PlanTabBar({
  activeTabId,
  disabled,
  onChange,
}: {
  activeTabId: string
  disabled: boolean
  onChange: (tabId: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-border/60">
      {LINODE_PLAN_TABS.map((tab) => {
        const active = tab.id === activeTabId
        return (
          <button
            key={tab.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(tab.id)}
            className={cn(
              '-mb-px border-b-2 px-0.5 pb-2 text-sm transition-colors disabled:opacity-50',
              active
                ? 'border-current font-medium text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
            style={active ? { borderColor: linodeBrandColor } : undefined}
          >
            <span className="inline-flex items-center gap-1">
              {tab.label}
              {tab.id === 'premium' ? (
                <IconInfoCircle className="size-3.5 opacity-70" aria-hidden />
              ) : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function PlanTabDescription({ tab }: { tab: LinodePlanTab }) {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      {tab.description}{' '}
      <a
        href={tab.learnMoreUrl}
        target="_blank"
        rel="noreferrer"
        className="font-medium hover:underline"
        style={{ color: linodeBrandColor }}
      >
        Learn more
      </a>{' '}
      about our {tab.label} plans.
    </p>
  )
}

function planLoadErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message
  }
  return 'Failed to load Linode plans.'
}

export function LinodePlanTable({
  plans,
  planTab,
  selectedPlanId,
  regionSelected,
  isLoading,
  error,
  onPlanTabChange,
  onPlanSelect,
}: LinodePlanTableProps) {
  const tab = activePlanTab(planTab)
  const visiblePlans = plansForTab(plans, planTab)
  const loadError = error ? planLoadErrorMessage(error) : null

  return (
    <div className="space-y-3">
      <PlanTabBar
        activeTabId={planTab}
        disabled={!regionSelected}
        onChange={onPlanTabChange}
      />
      <PlanTabDescription tab={tab} />

      {!regionSelected ? (
        <p className="text-xs text-muted-foreground">
          Select a region to view plans and prices.
        </p>
      ) : isLoading ? (
        <p className="text-xs text-muted-foreground">Loading plans…</p>
      ) : loadError ? (
        <p className="text-xs text-destructive">{loadError}</p>
      ) : visiblePlans.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No plans available for this tab in the selected region.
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
                <TableHead>Transfer</TableHead>
                <TableHead>Network In / Out</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visiblePlans.map((plan) => {
                const selected = selectedPlanId === plan.id
                return (
                  <TableRow
                    key={plan.id}
                    className={cn(
                      'cursor-pointer',
                      selected && 'bg-[#00b050]/10 hover:bg-[#00b050]/12',
                    )}
                    onClick={() => onPlanSelect(plan.id)}
                  >
                    <TableCell className="w-10 pr-0">
                      <input
                        type="radio"
                        name="linode-plan"
                        checked={selected}
                        onChange={() => onPlanSelect(plan.id)}
                        onClick={(event) => event.stopPropagation()}
                        className="size-4 accent-[#00b050]"
                        aria-label={`Select ${plan.label}`}
                      />
                    </TableCell>
                    <TableCell className="min-w-[8.5rem] font-medium">
                      {plan.label}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatPlanMonthly(plan.price.monthly)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatPlanHourly(plan.price.hourly)}
                    </TableCell>
                    <TableCell>{formatPlanRam(plan.memory)}</TableCell>
                    <TableCell className="tabular-nums">{plan.vcpus}</TableCell>
                    <TableCell>{formatPlanStorage(plan.disk)}</TableCell>
                    <TableCell>{formatPlanTransfer(plan.transfer)}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs tabular-nums">
                      {formatPlanNetwork(plan)}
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