import { apiPostForm } from '@/lib/api'

export type HetznerInvoiceExtract = {
  invoice: {
    number: string
    date: string
    customer_id: string
  }
  seller: {
    name: string
    address: {
      street: string
      city: string
      country: string
    }
    contact?: {
      tel: string
      fax: string
      email: string
      website: string
    }
  }
  buyer: {
    name: string
    address: {
      street: string
      city: string
      country: string
    }
  }
  items: Array<{
    position: number
    product_code: string
    description: string
    unit: string
    quantity: number
    unit_price_excl_vat: number
    total_excl_vat: number
  }>
  summary: {
    subtotal_excl_vat: number
    tax: {
      rate: number
      amount: number
      code: string
    }
    total_incl_vat: number
  }
  currency: string
  payment_note?: string | null
}

export type HetznerInvoiceRecord = {
  id: string
  hetzner_account_id: string
  invoice_number: string
  invoice_date?: string | null
  customer_id?: string | null
  currency: string
  subtotal_excl_vat?: number | null
  tax_rate?: number | null
  tax_amount?: number | null
  tax_code?: string | null
  total_incl_vat: number
  payment_note?: string | null
  source_filename?: string | null
  blob_id?: string | null
  extracted_data: string
  status: string
}

export type ImportHetznerInvoiceResponse = {
  invoice: HetznerInvoiceRecord
  extracted: HetznerInvoiceExtract
  created: boolean
}

export function importHetznerInvoicePdf(
  accountId: string,
  file: File,
): Promise<ImportHetznerInvoiceResponse> {
  const formData = new FormData()
  formData.append('file', file, file.name)
  return apiPostForm<ImportHetznerInvoiceResponse>(
    `/api/v1/hetzner-accounts/${accountId}/invoices/import`,
    formData,
  )
}