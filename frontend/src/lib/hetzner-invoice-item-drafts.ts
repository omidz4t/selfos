import type { UpdateHetznerInvoiceItemInput } from '@/lib/hetzner-invoice-items-api'
import type { HetznerInvoiceItemRecord } from '@/lib/hetzner-invoice-items-api'

export type HetznerInvoiceItemDraft = {
  description: string
  product_code: string
  quantity: string
  unit: string
  total_excl_vat: string
}

export function draftFromInvoiceItem(
  item: HetznerInvoiceItemRecord,
): HetznerInvoiceItemDraft {
  return {
    description: String(item.description ?? ''),
    product_code: item.product_code,
    quantity:
      item.quantity == null || Number.isNaN(item.quantity)
        ? ''
        : String(item.quantity),
    unit: String(item.unit ?? ''),
    total_excl_vat:
      typeof item.total_excl_vat === 'number' && !Number.isNaN(item.total_excl_vat)
        ? String(item.total_excl_vat)
        : '',
  }
}

export function parseInvoiceItemNumber(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

export function buildInvoiceItemUpdate(
  item: HetznerInvoiceItemRecord,
  draft: HetznerInvoiceItemDraft,
): UpdateHetznerInvoiceItemInput | null {
  const total = parseInvoiceItemNumber(draft.total_excl_vat)
  const quantity = parseInvoiceItemNumber(draft.quantity)

  if (total == null) {
    return null
  }

  const payload: UpdateHetznerInvoiceItemInput = {
    description: draft.description.trim() || null,
    product_code: draft.product_code.trim() || item.product_code,
    unit: draft.unit.trim() || null,
    quantity: quantity == null ? null : Math.trunc(quantity),
    total_excl_vat: total,
    unit_price_excl_vat: total,
  }

  const unchanged =
    payload.description === (item.description ?? null) &&
    payload.product_code === item.product_code &&
    payload.unit === (item.unit ?? null) &&
    payload.quantity === (item.quantity ?? null) &&
    payload.total_excl_vat === item.total_excl_vat

  return unchanged ? null : payload
}

export function draftsFromInvoiceItems(
  items: HetznerInvoiceItemRecord[],
  current: Record<string, HetznerInvoiceItemDraft> = {},
): Record<string, HetznerInvoiceItemDraft> {
  const itemIds = items.map((item) => item.id)
  const currentIds = Object.keys(current)

  if (
    itemIds.length === currentIds.length &&
    itemIds.every((id) => current[id] != null)
  ) {
    return current
  }

  const next: Record<string, HetznerInvoiceItemDraft> = {}
  for (const item of items) {
    next[item.id] = current[item.id] ?? draftFromInvoiceItem(item)
  }
  return next
}

export function clearDraftRecord<T>(
  current: Record<string, T>,
): Record<string, T> {
  return Object.keys(current).length ? {} : current
}