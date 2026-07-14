# Finance Calendar

**Last updated:** 2026-07-13

Month-view calendar of domain and server invoice due dates, renewals, and billing events.

**Route:** `/finance/calendar`  
**Entry:** Finance group card on `/groups/finance`

See also: [schema.md](./schema.md), [frontend.md](./frontend.md).

## Overview

The finance calendar aggregates `domain-invoices` and `server-invoices` by `due_date` (and renewal-related dates) into a single month grid. Click a day to see events; click an event to open the invoice detail page or create a new invoice.

## Data sources

| Section | Date field | Event types |
|---------|------------|-------------|
| `domain-invoices` | `due_date` | Pending, paid, overdue |
| `server-invoices` | `due_date` | Pending, paid, overdue |
| `subscription-invoices` | `due_date` | Subscription invoice lines (preferred) |
| `subscriptions` | `next_billing_date` | Recurring subscription (only if no invoice covers that day) |
| `payouts` | `next_payment_date` / monthly `payment_day` | People payouts (teal) |

**Subscription auto-bills:** creating or updating a subscription ensures:

1. A **paid** (or pending if start is still future) invoice on `start_date` for the first period (one month / cycle paid upfront).
2. A **pending** invoice on `next_billing_date` for the next cycle.

If only `start_date` is set, `next_billing_date` is filled as `start_date + billing_cycle`.
| `domains` | `expiry_date` | Domain renewals |
| `servers` | `renewal_date` | Server renewals |

`hooks/use-finance-calendar-data.ts` fetches these sections and normalizes into `FinanceCalendarEvent` objects.

**Payouts:** active (non-ended) rows appear on the calendar. Monthly payouts with `payment_day` expand across ~3 months past through ~15 months ahead (clamped by `start_date` / `end_date`). One-time uses `next_payment_date` or `start_date`.

## Event model

`frontend/src/lib/finance-calendar.ts`:

```typescript
type FinanceCalendarEvent = {
  id: string
  sectionId: 'domain-invoices' | 'server-invoices'
  title: string
  dueDate: string       // ISO date
  status: string
  amount?: number
  currency?: string
  colorClass: string    // status-based styling
}
```

Helper functions: `buildMonthGrid()`, `eventsForDay()`, `eventColorClass()`, `addMonths()`, `formatMonthYear()`.

## Frontend files

| File | Role |
|------|------|
| `routes/finance/calendar.tsx` | Route page |
| `components/finance-calendar.tsx` | Month grid UI |
| `components/finance-calendar-event-modal.tsx` | Day/event detail modal |
| `components/finance-calendar-card.tsx` | Entry tile on finance group |
| `hooks/use-finance-calendar-data.ts` | Fetch + normalize events |
| `hooks/use-finance-calendar-month.ts` | Month navigation state |

## UI behavior

- **Month navigation** — chevron prev/next, dropdown for quick month jump
- **Week grid** — Sun–Sat headers, responsive event density (2/3/4 visible events by breakpoint)
- **Overflow** — "+N more" opens day modal
- **Event click** — navigate to `/$sectionId/$recordId` or open detail modal
- **Create** — **+** on a day opens `AddModal` for `domain-invoices` or `server-invoices` with `due_date` prefilled

## Color coding

Events are colored by invoice `status`:

| Status | Typical color |
|--------|---------------|
| `pending` | Kind color (solid) |
| `paid` | Muted / struck through |
| `prebill` | Amber dashed border (estimated future bill) |
| `overdue` | Kind color (past + unpaid) |

Exact classes from `eventColorClass()` in `finance-calendar.ts`.

**Linode prebills:** account sync creates **one** `server_invoices` row per Linode account per open service month (`status = prebill`), amount summed across instances. Due date is the **1st of the next month** (Linode billing day). See [provider-wizards.md](./provider-wizards.md).

## Query keys

| Key | Data |
|-----|------|
| Finance calendar data hook | Combined invoice events for visible range |

Invalidated when invoices are created/updated via `AddModal`.

## Related entities

- **Hetzner invoices** — separate section (`hetzner-invoices`); PDF imports, not shown on this calendar unless linked via `server-invoices`
- **Exchange rates** — used elsewhere for currency display, not calendar-specific

## Verify

```bash
make dev
# Create domain-invoice with due_date → open /finance/calendar → confirm event on correct day
```