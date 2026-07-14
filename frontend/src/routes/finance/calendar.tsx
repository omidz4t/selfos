import { createFileRoute } from '@tanstack/react-router'

import { FinanceCalendar } from '@/components/finance-calendar'

export const Route = createFileRoute('/finance/calendar')({
  component: FinanceCalendarPage,
})

function FinanceCalendarPage() {
  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 py-4 lg:px-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight">Finance Calendar</h2>
        <p className="text-sm text-muted-foreground">
          Track domain and server invoices plus upcoming renewals by due date.
        </p>
      </div>
      <FinanceCalendar />
    </div>
  )
}