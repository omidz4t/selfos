import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
} from '@tabler/icons-react'
import { CalendarDays, ChevronDown, Plus } from 'lucide-react'

import { AddModal } from '@/components/add-modal'
import { FinanceCalendarEventModal } from '@/components/finance-calendar-event-modal'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useFinanceCalendarData } from '@/hooks/use-finance-calendar-data'
import { useFinanceCalendarMonth } from '@/hooks/use-finance-calendar-month'
import {
  addMonths,
  buildMonthGrid,
  eventColorClass,
  eventsForDay,
  formatMonthYear,
  type FinanceCalendarEvent,
} from '@/lib/finance-calendar'
import { cn } from '@/lib/utils'
import { findSection } from '@/sections'

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

const MAX_VISIBLE_EVENTS = {
  base: 2,
  sm: 3,
  lg: 4,
} as const

type CreateTarget = {
  sectionId:
    | 'domain-invoices'
    | 'server-invoices'
    | 'subscription-invoices'
    | 'subscriptions'
    | 'payouts'
  dueDate?: string
}

function visibleEventLimit(width: number): number {
  if (width >= 1024) {
    return MAX_VISIBLE_EVENTS.lg
  }
  if (width >= 640) {
    return MAX_VISIBLE_EVENTS.sm
  }
  return MAX_VISIBLE_EVENTS.base
}

function FinanceCalendarEventButton({
  event,
  onSelect,
}: {
  event: FinanceCalendarEvent
  onSelect: (event: FinanceCalendarEvent) => void
}) {
  const paid = event.status?.toLowerCase() === 'paid'

  return (
    <button
      type="button"
      className={cn(
        'focus-visible:border-ring focus-visible:ring-ring/50 flex size-full overflow-hidden rounded px-1 text-left font-medium backdrop-blur-md transition outline-none select-none focus-visible:ring-[3px] sm:px-2',
        'mt-[var(--event-gap)] h-[var(--event-height)] items-center text-[10px] sm:text-xs',
        eventColorClass(event.kind, event.status),
        (event.isPast || paid) && 'data-past-event:line-through',
      )}
      data-past-event={event.isPast || paid ? true : undefined}
      title={
        event.amountLabel
          ? `${event.title} · ${event.amountLabel}`
          : event.title
      }
      onClick={(clickEvent) => {
        clickEvent.stopPropagation()
        onSelect(event)
      }}
    >
      <span className="truncate">
        {event.amountLabel ? (
          <>
            <span className="truncate font-normal opacity-70 sm:text-[11px]">
              {event.amountLabel}{' '}
            </span>
            {event.title}
          </>
        ) : (
          event.title
        )}
      </span>
    </button>
  )
}

export function FinanceCalendar() {
  const queryClient = useQueryClient()
  const { data: events = [], isLoading, error } = useFinanceCalendarData()
  const [month, setMonth] = useFinanceCalendarMonth()
  const [selectedEvent, setSelectedEvent] =
    React.useState<FinanceCalendarEvent | null>(null)
  const [createTarget, setCreateTarget] = React.useState<CreateTarget | null>(
    null,
  )
  const [eventLimit, setEventLimit] = React.useState<number>(
    MAX_VISIBLE_EVENTS.lg,
  )

  React.useEffect(() => {
    const updateLimit = () => {
      setEventLimit(visibleEventLimit(window.innerWidth))
    }

    updateLimit()
    window.addEventListener('resize', updateLimit)
    return () => window.removeEventListener('resize', updateLimit)
  }, [])

  const weeks = React.useMemo(() => buildMonthGrid(month), [month])
  const createSection = createTarget
    ? findSection(createTarget.sectionId)
    : undefined

  const openCreate = React.useCallback(
    (sectionId: CreateTarget['sectionId'], dueDate?: string) => {
      setCreateTarget({ sectionId, dueDate })
    },
    [],
  )

  return (
    <div
      className="flex min-h-[calc(100vh-var(--header-height)-3rem)] flex-col rounded-lg border has-data-[slot=month-view]:flex-1"
      style={
        {
          '--event-height': '24px',
          '--event-gap': '4px',
          '--week-cells-height': '64px',
        } as React.CSSProperties
      }
    >
      <div className="flex items-center justify-between p-2 sm:p-4">
        <div className="flex items-center gap-1 sm:gap-4">
          <Button
            type="button"
            variant="outline"
            className="max-[479px]:aspect-square max-[479px]:p-0!"
            onClick={() => setMonth(new Date())}
          >
            <IconCalendar className="min-[480px]:hidden" />
            <span className="max-[479px]:sr-only">Today</span>
          </Button>

          <div className="flex items-center sm:gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Previous month"
              onClick={() => setMonth((current) => addMonths(current, -1))}
            >
              <IconChevronLeft />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Next month"
              onClick={() => setMonth((current) => addMonths(current, 1))}
            >
              <IconChevronRight />
            </Button>
          </div>

          <h2 className="text-sm font-semibold sm:text-lg md:text-xl">
            {formatMonthYear(month)}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className="gap-1.5 max-[479px]:h-8"
              >
                <span>
                  <span className="min-[480px]:hidden" aria-hidden="true">
                    M
                  </span>
                  <span className="max-[479px]:sr-only">Month</span>
                </span>
                <ChevronDown className="-me-1 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem disabled>Month</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                className="max-[479px]:aspect-square max-[479px]:p-0!"
              >
                <Plus className="opacity-60 sm:-ms-1" />
                <span className="max-sm:sr-only">New bill</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => openCreate('domain-invoices')}>
                Domain invoice
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openCreate('server-invoices')}>
                Server invoice
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => openCreate('subscription-invoices')}
              >
                Subscription invoice
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openCreate('subscriptions')}>
                Subscription
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openCreate('payouts')}>
                Payout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {error ? (
        <div className="mx-4 mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Failed to load finance calendar: {error.message}
        </div>
      ) : null}

      <div className="flex flex-1 flex-col">
        <div data-slot="month-view" className="contents">
          <div className="border-border/70 grid grid-cols-7 border-b">
            {WEEKDAY_LABELS.map((label) => (
              <div
                key={label}
                className="text-muted-foreground/70 py-2 text-center text-sm"
              >
                {label}
              </div>
            ))}
          </div>

          <div className="grid flex-1 auto-rows-fr">
            {weeks.map((week, weekIndex) => (
              <div
                key={weekIndex}
                className="grid grid-cols-7 [&:last-child>*]:border-b-0"
              >
                {week.map((day) => {
                  const dayEvents = eventsForDay(events, day.dateKey)
                  const visibleEvents = dayEvents.slice(0, eventLimit)
                  const hiddenCount = Math.max(
                    dayEvents.length - visibleEvents.length,
                    0,
                  )

                  return (
                    <div
                      key={day.dateKey}
                      className="group border-border/70 data-outside-cell:bg-muted/25 data-outside-cell:text-muted-foreground/70 border-r border-b last:border-r-0"
                      data-outside-cell={day.isCurrentMonth ? undefined : true}
                      data-today={day.isToday ? true : undefined}
                    >
                      <button
                        type="button"
                        className="data-dragging:bg-accent flex h-full w-full flex-col overflow-hidden px-0.5 py-1 text-left sm:px-1"
                        onClick={() => {
                          if (dayEvents.length === 1) {
                            const [onlyEvent] = dayEvents
                            setSelectedEvent(onlyEvent)
                            return
                          }

                          openCreate('domain-invoices', day.dateKey)
                        }}
                      >
                        <div
                          className={cn(
                            'mt-1 inline-flex size-6 items-center justify-center rounded-full text-sm',
                            day.isToday &&
                              'bg-primary text-primary-foreground',
                          )}
                        >
                          {day.dayOfMonth}
                        </div>

                        <div className="min-h-[calc((var(--event-height)+var(--event-gap))*2)] sm:min-h-[calc((var(--event-height)+var(--event-gap))*3)] lg:min-h-[calc((var(--event-height)+var(--event-gap))*4)]">
                          {isLoading ? null : (
                            <>
                              {visibleEvents.map((event) => (
                                <FinanceCalendarEventButton
                                  key={event.id}
                                  event={event}
                                  onSelect={setSelectedEvent}
                                />
                              ))}
                              {hiddenCount > 0 ? (
                                <button
                                  type="button"
                                  className="text-muted-foreground mt-[var(--event-gap)] w-full truncate px-1 text-left text-[10px] hover:text-foreground sm:px-2 sm:text-xs"
                                  onClick={(clickEvent) => {
                                    clickEvent.stopPropagation()
                                    openCreate('domain-invoices', day.dateKey)
                                  }}
                                >
                                  + {hiddenCount} more
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                      </button>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t px-4 py-3">
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          <LegendDot className="bg-sky-200/80 dark:bg-sky-400/30" label="Domain invoice" />
          <LegendDot className="bg-emerald-200/80 dark:bg-emerald-400/30" label="Server invoice" />
          <LegendDot className="bg-pink-200/80 dark:bg-pink-400/30" label="Subscription invoice" />
          <LegendDot className="bg-rose-200/80 dark:bg-rose-400/30" label="Subscription" />
          <LegendDot className="bg-teal-200/80 dark:bg-teal-400/30" label="Payout" />
          <LegendDot className="bg-orange-200/80 dark:bg-orange-400/30" label="Domain renewal" />
          <LegendDot className="bg-violet-200/80 dark:bg-violet-400/30" label="Server renewal" />
        </div>
      </div>

      <FinanceCalendarEventModal
        event={selectedEvent}
        open={selectedEvent !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedEvent(null)
          }
        }}
      />

      {createSection ? (
        <AddModal
          section={createSection}
          open
          onOpenChange={(open) => {
            if (!open) {
              setCreateTarget(null)
            }
          }}
          initialValues={
            createTarget?.dueDate
              ? createTarget.sectionId === 'subscriptions'
                ? { next_billing_date: createTarget.dueDate }
                : createTarget.sectionId === 'payouts'
                  ? {
                      next_payment_date: createTarget.dueDate,
                      // Prefill day-of-month from the clicked calendar day.
                      payment_day: Number(createTarget.dueDate.slice(8, 10)),
                    }
                  : { due_date: createTarget.dueDate }
              : undefined
          }
          onCreated={() => {
            queryClient.invalidateQueries({ queryKey: ['finance-calendar'] })
            setCreateTarget(null)
          }}
        />
      ) : null}
    </div>
  )
}

function LegendDot({
  className,
  label,
}: {
  className: string
  label: string
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-2.5 rounded-full', className)} />
      {label}
    </span>
  )
}

export function FinanceCalendarCard() {
  return (
    <Link
      to="/finance/calendar"
      style={{ width: 225, height: 180, maxWidth: '100%', flex: 'none' }}
      className={cn(
        'group relative flex h-[180px] w-[225px] max-w-full flex-none items-end overflow-hidden rounded-2xl border bg-card px-5 pb-5 shadow-xs transition-all',
        'hover:border-primary/30 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
      />
      <CalendarDays
        aria-hidden
        className="pointer-events-none absolute -right-5 -bottom-5 size-44 text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]"
        strokeWidth={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <span className="relative z-10 text-base font-medium tracking-tight">
        Finance Calendar
      </span>
    </Link>
  )
}