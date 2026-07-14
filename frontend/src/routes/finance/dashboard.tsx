import { createFileRoute } from '@tanstack/react-router'

import { FinanceAssetDashboard } from '@/components/finance-asset-dashboard'
import { dashboardMonthKey } from '@/lib/finance-asset-dashboard'
import { monthToHash, parseMonthHash } from '@/lib/finance-calendar'

const MONTH_PARAM_RE = /^\d{4}-\d{2}$/

/** Parse `?month=YYYY-MM`; returns null when missing/invalid. */
function parseMonthSearch(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const raw = value.trim()
  if (!MONTH_PARAM_RE.test(raw)) {
    return null
  }
  const parsed = parseMonthHash(raw)
  if (!parsed) {
    return null
  }
  return monthToHash(parsed)
}

export type FinanceDashboardSearch = {
  /** Selected month as `YYYY-MM`. Omitted → current calendar month. */
  month?: string
}

export const Route = createFileRoute('/finance/dashboard')({
  validateSearch: (search: Record<string, unknown>): FinanceDashboardSearch => {
    const month = parseMonthSearch(
      search && typeof search === 'object' ? search.month : undefined,
    )
    return month ? { month } : {}
  },
  component: FinanceDashboardPage,
})

function FinanceDashboardPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const monthKey = search.month ?? dashboardMonthKey()

  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <FinanceAssetDashboard
        monthKey={monthKey}
        onMonthKeyChange={(next) => {
          const normalized = parseMonthSearch(next) ?? dashboardMonthKey()
          if (normalized === monthKey) return
          void navigate({
            to: '/finance/dashboard',
            search: { month: normalized },
            // Push history so browser Back restores the previous month.
            replace: false,
          })
        }}
      />
    </div>
  )
}
