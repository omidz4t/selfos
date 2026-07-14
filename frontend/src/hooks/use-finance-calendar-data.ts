import { useQuery } from '@tanstack/react-query'

import { apiGet } from '@/lib/api'
import { entityIdFrom } from '@/lib/entity-id'
import {
  formatAmount,
  normalizeDateValue,
  parseServicesFromDescription,
  shortInvoiceTitle,
  type FinanceCalendarEvent,
  type FinanceCalendarServiceRef,
} from '@/lib/finance-calendar'

type ApiRecord = Record<string, unknown>

function recordName(
  records: ApiRecord[],
  id: unknown,
  fields: string[],
): string | undefined {
  const entityId = entityIdFrom(id)
  if (!entityId) {
    return undefined
  }

  const record = records.find((entry) => entityIdFrom(entry.id) === entityId)
  if (!record) {
    return undefined
  }

  for (const field of fields) {
    const value = record[field]
    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }

  return undefined
}

function invoiceTitle(
  prefix: string,
  entityName: string | undefined,
  description: unknown,
  invoiceNumber: unknown,
): string {
  if (typeof description === 'string' && description.trim()) {
    return description.trim()
  }

  if (typeof invoiceNumber === 'string' && invoiceNumber.trim()) {
    return invoiceNumber.trim()
  }

  if (entityName) {
    return `${prefix}: ${entityName}`
  }

  return prefix
}

function buildInvoiceEvents(
  invoices: ApiRecord[],
  sectionId: 'domain-invoices' | 'server-invoices' | 'subscription-invoices',
  kind: 'domain-invoice' | 'server-invoice' | 'subscription-invoice',
  entityKey: 'domain_id' | 'server_id' | 'subscription_id',
  entityRecords: ApiRecord[],
  entityNameFields: string[],
  prefix: string,
  todayKey: string,
): FinanceCalendarEvent[] {
  const events: FinanceCalendarEvent[] = []

  for (const invoice of invoices) {
    const dateKey = normalizeDateValue(invoice.due_date)
    if (!dateKey) {
      continue
    }

    const recordId = entityIdFrom(invoice.id)
    if (!recordId) {
      continue
    }

    const entityName = recordName(
      entityRecords,
      invoice[entityKey],
      entityNameFields,
    )

    const status =
      typeof invoice.status === 'string' ? invoice.status : undefined
    const fullTitle = invoiceTitle(
      prefix,
      entityName,
      invoice.description,
      invoice.invoice_number,
    )
    const serviceNames =
      status?.toLowerCase() === 'prebill'
        ? parseServicesFromDescription(invoice.description)
        : undefined

    let resolvedServices: FinanceCalendarServiceRef[] | undefined
    if (serviceNames && serviceNames.length > 0 && kind === 'server-invoice') {
      // Prebill rollups list instance names — resolve to server records for links.
      resolvedServices = serviceNames.map((name) => {
        const match = findServerByLabel(entityRecords, name)
        return match
          ? { name, sectionId: 'servers', recordId: match }
          : { name }
      })
    } else if (kind === 'server-invoice' && entityName) {
      const serverId = entityIdFrom(invoice.server_id)
      resolvedServices = [
        {
          name: entityName,
          sectionId: 'servers',
          recordId: serverId,
        },
      ]
    } else if (kind === 'domain-invoice' && entityName) {
      const domainId = entityIdFrom(invoice.domain_id)
      resolvedServices = [
        {
          name: entityName,
          sectionId: 'domains',
          recordId: domainId,
        },
      ]
    } else if (kind === 'subscription-invoice' && entityName) {
      const subId = entityIdFrom(invoice.subscription_id)
      resolvedServices = [
        {
          name: entityName,
          sectionId: 'subscriptions',
          recordId: subId,
        },
      ]
    }

    events.push({
      id: `${kind}-${recordId}`,
      dateKey,
      title:
        status?.toLowerCase() === 'prebill'
          ? shortInvoiceTitle(invoice.description, fullTitle)
          : fullTitle,
      amountLabel: formatAmount(invoice.amount, invoice.currency),
      status,
      services: resolvedServices,
      kind,
      sectionId,
      recordId,
      isPast: dateKey < todayKey,
    })
  }

  return events
}

/** Match prebill service labels to server records by name / hostname. */
function findServerByLabel(
  servers: ApiRecord[],
  label: string,
): string | undefined {
  const target = label.trim().toLowerCase()
  if (!target) {
    return undefined
  }

  const exact = servers.find((server) => {
    const name =
      typeof server.name === 'string' ? server.name.trim().toLowerCase() : ''
    const hostname =
      typeof server.hostname === 'string'
        ? server.hostname.trim().toLowerCase()
        : ''
    return name === target || hostname === target
  })
  if (exact) {
    return entityIdFrom(exact.id)
  }

  // Fallback: unique partial match (e.g. label without domain suffix).
  const partial = servers.filter((server) => {
    const name =
      typeof server.name === 'string' ? server.name.trim().toLowerCase() : ''
    const hostname =
      typeof server.hostname === 'string'
        ? server.hostname.trim().toLowerCase()
        : ''
    return (
      (name && (name.includes(target) || target.includes(name))) ||
      (hostname && (hostname.includes(target) || target.includes(hostname)))
    )
  })
  if (partial.length === 1) {
    return entityIdFrom(partial[0]?.id)
  }

  return undefined
}

function buildRenewalEvents(
  records: ApiRecord[],
  dateField: 'expiry_date' | 'renewal_date',
  sectionId: 'domains' | 'servers',
  kind: 'domain-renewal' | 'server-renewal',
  nameFields: string[],
  label: string,
  todayKey: string,
): FinanceCalendarEvent[] {
  const events: FinanceCalendarEvent[] = []

  for (const record of records) {
    const dateKey = normalizeDateValue(record[dateField])
    if (!dateKey) {
      continue
    }

    const recordId = entityIdFrom(record.id)
    if (!recordId) {
      continue
    }

    const name = recordName(records, recordId, nameFields)
    const amountField = kind === 'domain-renewal' ? 'renewal_price' : 'monthly_cost'
    const currencyField =
      kind === 'domain-renewal' ? 'renewal_currency' : 'currency'

    events.push({
      id: `${kind}-${recordId}-${dateKey}`,
      dateKey,
      title: name ? `${label}: ${name}` : label,
      amountLabel: formatAmount(record[amountField], record[currencyField]),
      status: typeof record.status === 'string' ? record.status : undefined,
      kind,
      sectionId,
      recordId,
      isPast: dateKey < todayKey,
    })
  }

  return events
}

function buildSubscriptionEvents(
  subscriptions: ApiRecord[],
  subscriptionInvoices: ApiRecord[],
  todayKey: string,
): FinanceCalendarEvent[] {
  const events: FinanceCalendarEvent[] = []

  // Skip standalone subscription chips when a real invoice already covers that day.
  const invoiceCovered = new Set<string>()
  for (const invoice of subscriptionInvoices) {
    const subId = entityIdFrom(invoice.subscription_id)
    const due = normalizeDateValue(invoice.due_date)
    if (subId && due) {
      invoiceCovered.add(`${subId}:${due}`)
    }
  }

  for (const subscription of subscriptions) {
    const status =
      typeof subscription.status === 'string'
        ? subscription.status.toLowerCase()
        : ''
    if (status === 'cancelled' || status === 'canceled') {
      continue
    }

    const dateKey = normalizeDateValue(subscription.next_billing_date)
    if (!dateKey) {
      continue
    }

    const recordId = entityIdFrom(subscription.id)
    if (!recordId) {
      continue
    }

    if (invoiceCovered.has(`${recordId}:${dateKey}`)) {
      continue
    }

    const name =
      typeof subscription.name === 'string' && subscription.name.trim()
        ? subscription.name.trim()
        : 'Subscription'

    events.push({
      id: `subscription-${recordId}`,
      dateKey,
      title: name,
      amountLabel: formatAmount(subscription.amount, subscription.currency),
      status: typeof subscription.status === 'string' ? subscription.status : undefined,
      kind: 'subscription',
      sectionId: 'subscriptions',
      recordId,
      isPast: dateKey < todayKey,
    })
  }

  return events
}

function buildSubscriptionCancelReminderEvents(
  subscriptions: ApiRecord[],
  todayKey: string,
): FinanceCalendarEvent[] {
  const events: FinanceCalendarEvent[] = []

  for (const subscription of subscriptions) {
    const status =
      typeof subscription.status === 'string'
        ? subscription.status.toLowerCase()
        : ''
    if (status === 'cancelled' || status === 'canceled') {
      continue
    }

    const dateKey = normalizeDateValue(subscription.cancel_reminder_date)
    if (!dateKey) {
      continue
    }

    const recordId = entityIdFrom(subscription.id)
    if (!recordId) {
      continue
    }

    const name =
      typeof subscription.name === 'string' && subscription.name.trim()
        ? subscription.name.trim()
        : 'Subscription'

    events.push({
      id: `subscription-cancel-reminder-${recordId}`,
      dateKey,
      title: `Cancel by: ${name}`,
      amountLabel: formatAmount(subscription.amount, subscription.currency),
      status: typeof subscription.status === 'string' ? subscription.status : undefined,
      kind: 'subscription-cancel-reminder',
      sectionId: 'subscriptions',
      recordId,
      isPast: dateKey < todayKey,
    })
  }

  return events
}

function paymentDayNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 31) {
    return value
  }
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.trim())
    if (Number.isInteger(n) && n >= 1 && n <= 31) {
      return n
    }
  }
  return null
}

function isOneTimePayoutFrequency(frequency: string): boolean {
  const f = frequency.trim().toLowerCase()
  return (
    f === 'one_time' ||
    f === 'onetime' ||
    f === 'one-time' ||
    f === 'once' ||
    f === 'single'
  )
}

function isMonthlyPayoutFrequency(frequency: string): boolean {
  const f = frequency.trim().toLowerCase()
  return !f || f === 'monthly' || f === 'month' || f === '1m' || f === 'mo'
}

/** Last day number of a calendar month (1-indexed month). */
function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function toYmd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Dates to pin a payout on the calendar.
 * - one_time → next_payment_date or start_date
 * - monthly + payment_day → expand ~3 months back … 15 months ahead
 * - otherwise → next_payment_date when set
 */
function collectPayoutDateKeys(payout: ApiRecord, todayKey: string): string[] {
  const keys = new Set<string>()
  const frequency =
    typeof payout.frequency === 'string' ? payout.frequency : 'monthly'
  const startKey = normalizeDateValue(payout.start_date)
  const endKey = normalizeDateValue(payout.end_date)
  const nextKey = normalizeDateValue(payout.next_payment_date)
  const paymentDay = paymentDayNumber(payout.payment_day)

  const inWindow = (dateKey: string): boolean => {
    if (startKey && dateKey < startKey) return false
    if (endKey && dateKey > endKey) return false
    return true
  }

  if (isOneTimePayoutFrequency(frequency)) {
    const due = nextKey ?? startKey
    if (due && inWindow(due)) {
      keys.add(due)
    }
    return Array.from(keys)
  }

  if (nextKey && inWindow(nextKey)) {
    keys.add(nextKey)
  }

  if (isMonthlyPayoutFrequency(frequency) && paymentDay !== null) {
    const today = new Date(`${todayKey}T12:00:00`)
    if (!Number.isNaN(today.getTime())) {
      const start = new Date(today.getFullYear(), today.getMonth() - 3, 1)
      const end = new Date(today.getFullYear(), today.getMonth() + 16, 0)
      const cursor = new Date(start.getFullYear(), start.getMonth(), 1)
      while (cursor <= end) {
        const year = cursor.getFullYear()
        const month = cursor.getMonth() + 1
        const day = Math.min(paymentDay, daysInMonth(year, month))
        const dateKey = toYmd(year, month, day)
        if (inWindow(dateKey)) {
          keys.add(dateKey)
        }
        cursor.setMonth(cursor.getMonth() + 1)
      }
    }
  }

  return Array.from(keys).sort()
}

function buildPayoutEvents(
  payouts: ApiRecord[],
  people: ApiRecord[],
  todayKey: string,
): FinanceCalendarEvent[] {
  const events: FinanceCalendarEvent[] = []

  for (const payout of payouts) {
    const statusRaw =
      typeof payout.status === 'string' ? payout.status : undefined
    const status = statusRaw?.toLowerCase() ?? 'active'
    if (status === 'ended' || status === 'cancelled' || status === 'canceled') {
      continue
    }

    const recordId = entityIdFrom(payout.id)
    if (!recordId) {
      continue
    }

    const name =
      typeof payout.name === 'string' && payout.name.trim()
        ? payout.name.trim()
        : 'Payout'
    const personId = entityIdFrom(payout.person_id)
    const personName = personId
      ? recordName(people, personId, ['full_name', 'email'])
      : undefined
    const title = personName && !name.toLowerCase().includes(personName.toLowerCase())
      ? `${name} · ${personName}`
      : name

    const services: FinanceCalendarServiceRef[] | undefined = personId
      ? [
          {
            name: personName ?? 'Person',
            sectionId: 'people',
            recordId: personId,
          },
        ]
      : undefined

    for (const dateKey of collectPayoutDateKeys(payout, todayKey)) {
      events.push({
        id: `payout-${recordId}-${dateKey}`,
        dateKey,
        title,
        amountLabel: formatAmount(payout.amount, payout.currency),
        status: statusRaw,
        services,
        kind: 'payout',
        sectionId: 'payouts',
        recordId,
        isPast: dateKey < todayKey,
      })
    }
  }

  return events
}

async function fetchFinanceCalendarEvents(): Promise<FinanceCalendarEvent[]> {
  const [
    domainInvoices,
    serverInvoices,
    subscriptionInvoices,
    subscriptions,
    domains,
    servers,
    payouts,
    people,
  ] = await Promise.all([
    apiGet<ApiRecord[]>('/api/v1/domain-invoices'),
    apiGet<ApiRecord[]>('/api/v1/server-invoices'),
    apiGet<ApiRecord[]>('/api/v1/subscription-invoices'),
    apiGet<ApiRecord[]>('/api/v1/subscriptions'),
    apiGet<ApiRecord[]>('/api/v1/domains'),
    apiGet<ApiRecord[]>('/api/v1/servers'),
    apiGet<ApiRecord[]>('/api/v1/payouts'),
    apiGet<ApiRecord[]>('/api/v1/people'),
  ])

  const todayKey = new Date().toISOString().slice(0, 10)

  return [
    ...buildInvoiceEvents(
      domainInvoices,
      'domain-invoices',
      'domain-invoice',
      'domain_id',
      domains,
      ['name'],
      'Domain invoice',
      todayKey,
    ),
    ...buildInvoiceEvents(
      serverInvoices,
      'server-invoices',
      'server-invoice',
      'server_id',
      servers,
      ['name', 'hostname'],
      'Server invoice',
      todayKey,
    ),
    ...buildInvoiceEvents(
      subscriptionInvoices,
      'subscription-invoices',
      'subscription-invoice',
      'subscription_id',
      subscriptions,
      ['name'],
      'Subscription invoice',
      todayKey,
    ),
    ...buildSubscriptionEvents(subscriptions, subscriptionInvoices, todayKey),
    ...buildSubscriptionCancelReminderEvents(subscriptions, todayKey),
    ...buildPayoutEvents(payouts, people, todayKey),
    ...buildRenewalEvents(
      domains,
      'expiry_date',
      'domains',
      'domain-renewal',
      ['name'],
      'Domain renewal',
      todayKey,
    ),
    ...buildRenewalEvents(
      servers,
      'renewal_date',
      'servers',
      'server-renewal',
      ['name', 'hostname'],
      'Server renewal',
      todayKey,
    ),
  ]
}

export function useFinanceCalendarData() {
  return useQuery({
    queryKey: ['finance-calendar'],
    queryFn: fetchFinanceCalendarEvents,
  })
}