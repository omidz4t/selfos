export type FinanceEventKind =
  | 'domain-invoice'
  | 'server-invoice'
  | 'subscription-invoice'
  | 'domain-renewal'
  | 'server-renewal'
  | 'subscription'
  | 'subscription-cancel-reminder'
  | 'payout'

/** Linked resource shown on calendar event modals (e.g. Linode prebill servers). */
export type FinanceCalendarServiceRef = {
  name: string
  sectionId?: string
  recordId?: string
}

export type FinanceCalendarEvent = {
  id: string
  dateKey: string
  title: string
  amountLabel?: string
  status?: string
  /** Services / instances covered (e.g. Linode prebill rollup). */
  services?: FinanceCalendarServiceRef[]
  kind: FinanceEventKind
  sectionId: string
  recordId: string
  isPast: boolean
}

/** Parse "… · N instances: a, b, c" style prebill descriptions. */
export function parseServicesFromDescription(
  description: unknown,
): string[] | undefined {
  if (typeof description !== 'string' || !description.trim()) {
    return undefined
  }

  const match = description.match(/(?:instances?|servers?)\s*:\s*(.+)$/i)
  const rawList = match?.[1]
    ? match[1]
    : description.match(/\(([^)]+)\)\s*$/)?.[1]

  if (!rawList) {
    return undefined
  }

  // Drop truncation markers like "; +2" from older prebill descriptions.
  const cleaned = rawList.replace(/;\s*\+\d+\s*$/, '')
  const services = cleaned
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !/^\+\d+$/.test(part))

  return services.length > 0 ? services : undefined
}

/** Shorter chip title when the full description lists many services. */
export function shortInvoiceTitle(
  description: unknown,
  fallback: string,
): string {
  if (typeof description !== 'string' || !description.trim()) {
    return fallback
  }

  const trimmed = description.trim()
  // "Prebill · Linode acct · 6 instances: a, b, c" → "Prebill · Linode acct"
  const cut = trimmed.match(
    /^(Prebill\s*·\s*Linode\s+.+?)\s*·\s*\d+\s+instances?\s*:/i,
  )
  if (cut?.[1]) {
    return cut[1].trim()
  }

  // Drop trailing ": a, b, c" or "(a, b, c)" for display chips
  return trimmed
    .replace(/\s*·\s*\d+\s+instances?\s*:.+$/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim() || fallback
}

export type CalendarDay = {
  date: Date
  dateKey: string
  dayOfMonth: number
  isCurrentMonth: boolean
  isToday: boolean
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})/

export function toDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDateKey(key: string): Date | null {
  const match = key.match(DATE_KEY_RE)
  if (!match) {
    return null
  }

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

export function normalizeDateValue(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) {
    return null
  }

  const match = value.trim().match(DATE_KEY_RE)
  return match ? match[0] : null
}

export function formatMonthYear(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

export function addMonths(anchor: Date, delta: number): Date {
  return new Date(anchor.getFullYear(), anchor.getMonth() + delta, 1)
}

const MONTH_HASH_RE = /^#?(\d{4})-(\d{2})$/

export function normalizeCalendarMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export function monthToHash(date: Date): string {
  const normalized = normalizeCalendarMonth(date)
  const year = normalized.getFullYear()
  const month = String(normalized.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

export function parseMonthHash(hash: string): Date | null {
  const normalized = hash.trim().replace(/^#/, '')
  const match = normalized.match(MONTH_HASH_RE)
  if (!match) {
    return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  if (!Number.isInteger(year) || month < 1 || month > 12) {
    return null
  }

  return new Date(year, month - 1, 1)
}

export function sameCalendarMonth(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth()
  )
}

export function readMonthFromHash(hash: string): Date {
  return parseMonthHash(hash) ?? normalizeCalendarMonth(new Date())
}

export function monthHashFromLocation(
  hash: string = typeof window === 'undefined' ? '' : window.location.hash,
): string {
  return monthToHash(readMonthFromHash(hash))
}

export function pushMonthHash(date: Date): void {
  if (typeof window === 'undefined') {
    return
  }

  const nextHash = `#${monthToHash(date)}`
  if (window.location.hash === nextHash) {
    return
  }

  window.history.pushState(null, '', nextHash)
}

export function replaceMonthHash(date: Date): void {
  if (typeof window === 'undefined') {
    return
  }

  const nextHash = `#${monthToHash(date)}`
  if (window.location.hash === nextHash) {
    return
  }

  window.history.replaceState(null, '', nextHash)
}

export function buildMonthGrid(anchor: Date): CalendarDay[][] {
  const year = anchor.getFullYear()
  const month = anchor.getMonth()
  const todayKey = toDateKey(new Date())
  const firstOfMonth = new Date(year, month, 1)
  const gridStart = new Date(year, month, 1 - firstOfMonth.getDay())

  const weeks: CalendarDay[][] = []
  const cursor = new Date(gridStart)

  for (let weekIndex = 0; weekIndex < 6; weekIndex += 1) {
    const week: CalendarDay[] = []

    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const dateKey = toDateKey(cursor)
      week.push({
        date: new Date(cursor),
        dateKey,
        dayOfMonth: cursor.getDate(),
        isCurrentMonth: cursor.getMonth() === month,
        isToday: dateKey === todayKey,
      })
      cursor.setDate(cursor.getDate() + 1)
    }

    weeks.push(week)

    if (weekIndex >= 4 && cursor.getMonth() !== month) {
      break
    }
  }

  return weeks
}

export function formatAmount(amount: unknown, currency: unknown): string | undefined {
  const value = Number(amount)
  if (!Number.isFinite(value)) {
    return undefined
  }

  const code = typeof currency === 'string' && currency.trim() ? currency : 'USD'
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return `${value.toFixed(2)} ${code}`
  }
}

export function eventKindLabel(kind: FinanceEventKind): string {
  switch (kind) {
    case 'domain-invoice':
      return 'Domain invoice'
    case 'server-invoice':
      return 'Server invoice'
    case 'subscription-invoice':
      return 'Subscription invoice'
    case 'domain-renewal':
      return 'Domain renewal'
    case 'server-renewal':
      return 'Server renewal'
    case 'subscription':
      return 'Subscription'
    case 'subscription-cancel-reminder':
      return 'Cancel reminder'
    case 'payout':
      return 'Payout'
    default:
      return 'Finance event'
  }
}

export function formatEventDate(dateKey: string): string {
  const date = parseDateKey(dateKey)
  if (!date) {
    return dateKey
  }

  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export function eventColorClass(kind: FinanceEventKind, status?: string): string {
  const normalized = status?.toLowerCase()
  const paid = normalized === 'paid'
  const prebill = normalized === 'prebill'

  if (paid) {
    return 'bg-muted/70 hover:bg-muted/60 text-muted-foreground shadow-muted-foreground/8'
  }

  // Estimated future bills (e.g. Linode prebills) — amber + dashed so they read as provisional.
  if (prebill) {
    return 'border border-dashed border-amber-500/50 bg-amber-200/40 hover:bg-amber-200/50 text-amber-950/90 dark:border-amber-400/40 dark:bg-amber-400/15 dark:hover:bg-amber-400/20 dark:text-amber-100 shadow-amber-700/8'
  }

  switch (kind) {
    case 'domain-invoice':
      return 'bg-sky-200/50 hover:bg-sky-200/40 text-sky-950/80 dark:bg-sky-400/25 dark:hover:bg-sky-400/20 dark:text-sky-200 shadow-sky-700/8'
    case 'server-invoice':
      return 'bg-emerald-200/50 hover:bg-emerald-200/40 text-emerald-950/80 dark:bg-emerald-400/25 dark:hover:bg-emerald-400/20 dark:text-emerald-200 shadow-emerald-700/8'
    case 'subscription-invoice':
      return 'bg-pink-200/50 hover:bg-pink-200/40 text-pink-950/80 dark:bg-pink-400/25 dark:hover:bg-pink-400/20 dark:text-pink-200 shadow-pink-700/8'
    case 'domain-renewal':
      return 'bg-orange-200/50 hover:bg-orange-200/40 text-orange-950/80 dark:bg-orange-400/25 dark:hover:bg-orange-400/20 dark:text-orange-200 shadow-orange-700/8'
    case 'server-renewal':
      return 'bg-violet-200/50 hover:bg-violet-200/40 text-violet-950/80 dark:bg-violet-400/25 dark:hover:bg-violet-400/20 dark:text-violet-200 shadow-violet-700/8'
    case 'subscription':
      return 'bg-rose-200/50 hover:bg-rose-200/40 text-rose-950/80 dark:bg-rose-400/25 dark:hover:bg-rose-400/20 dark:text-rose-200 shadow-rose-700/8'
    case 'subscription-cancel-reminder':
      return 'border border-dashed border-amber-500/50 bg-amber-200/45 hover:bg-amber-200/55 text-amber-950/90 dark:border-amber-400/40 dark:bg-amber-400/15 dark:hover:bg-amber-400/22 dark:text-amber-100 shadow-amber-700/8'
    case 'payout':
      return 'bg-teal-200/50 hover:bg-teal-200/40 text-teal-950/80 dark:bg-teal-400/25 dark:hover:bg-teal-400/20 dark:text-teal-200 shadow-teal-700/8'
    default:
      return 'bg-muted/70 hover:bg-muted/60 text-foreground shadow-muted-foreground/8'
  }
}

export function eventsForDay(
  events: FinanceCalendarEvent[],
  dateKey: string,
): FinanceCalendarEvent[] {
  return events
    .filter((event) => event.dateKey === dateKey)
    .sort((left, right) => left.title.localeCompare(right.title))
}