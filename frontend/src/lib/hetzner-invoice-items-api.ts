import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api'

export type HetznerInvoiceItemRecord = {
  id: string
  hetzner_invoice_id: string
  position: number
  product_code: string
  description?: string | null
  unit?: string | null
  quantity?: number | null
  unit_price_excl_vat?: number | null
  total_excl_vat: number
  server_id?: string | null
}

export async function fetchHetznerInvoiceItems(
  invoiceId: string,
): Promise<HetznerInvoiceItemRecord[]> {
  const items = await apiGet<HetznerInvoiceItemRecord[]>(
    `/api/v1/hetzner-invoice-items?hetzner_invoice_id=${encodeURIComponent(invoiceId)}`,
  )
  return items ?? []
}

export async function syncHetznerInvoiceItems(
  invoiceId: string,
): Promise<HetznerInvoiceItemRecord[]> {
  const response = await apiPost<{ items: HetznerInvoiceItemRecord[] }>(
    `/api/v1/hetzner-invoices/${invoiceId}/sync-items`,
    {},
  )
  return response.items ?? []
}

export type UpdateHetznerInvoiceItemInput = {
  position?: number
  product_code?: string
  description?: string | null
  unit?: string | null
  quantity?: number | null
  unit_price_excl_vat?: number | null
  total_excl_vat?: number
  server_id?: string | null
}

export type CreateHetznerInvoiceItemInput = {
  hetzner_invoice_id: string
  position: number
  product_code: string
  description?: string | null
  unit?: string | null
  quantity?: number | null
  unit_price_excl_vat?: number | null
  total_excl_vat: number
  server_id?: string | null
}

export async function createHetznerInvoiceItem(
  input: CreateHetznerInvoiceItemInput,
): Promise<HetznerInvoiceItemRecord> {
  return apiPost<HetznerInvoiceItemRecord>(
    '/api/v1/hetzner-invoice-items',
    input,
  )
}

export async function updateHetznerInvoiceItem(
  itemId: string,
  input: UpdateHetznerInvoiceItemInput,
): Promise<HetznerInvoiceItemRecord> {
  return apiPatch<HetznerInvoiceItemRecord>(
    `/api/v1/hetzner-invoice-items/${itemId}`,
    input,
  )
}

export async function updateHetznerInvoiceItemServer(
  itemId: string,
  serverId: string | null,
): Promise<HetznerInvoiceItemRecord> {
  return updateHetznerInvoiceItem(itemId, { server_id: serverId })
}

export async function deleteHetznerInvoiceItem(itemId: string): Promise<void> {
  await apiDelete(`/api/v1/hetzner-invoice-items/${itemId}`)
}