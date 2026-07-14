import type { HetznerInvoiceItemRecord } from '@/lib/hetzner-invoice-items-api'

export function isPrimaryServerInvoiceItem(item: HetznerInvoiceItemRecord): boolean {
  const product = item.product_code.toLowerCase()
  return product.includes('dedicated server') || product.includes('cloud server')
}

export function guessServerTypeFromProduct(productCode: string): string | undefined {
  const match = productCode.trim().match(/^([A-Za-z]+\d+)/)
  return match ? match[1]!.toLowerCase() : undefined
}

export function guessServerNameFromProduct(productCode: string): string | undefined {
  const serverType = guessServerTypeFromProduct(productCode)
  if (!serverType) {
    return undefined
  }
  return serverType
}

export function unlinkedInvoiceItems(
  items: HetznerInvoiceItemRecord[] | null | undefined,
): HetznerInvoiceItemRecord[] {
  return (items ?? []).filter((item) => !item.server_id)
}

export function needsServerLinking(
  items: HetznerInvoiceItemRecord[] | null | undefined,
): boolean {
  return unlinkedInvoiceItems(items).length > 0
}