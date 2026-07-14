import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconLink,
  IconPencil,
  IconPlus,
  IconReceipt,
} from '@tabler/icons-react'

import { EntityRelationLink } from '@/components/entity-relation-link'
import { HetznerInvoiceItemEditDialog } from '@/components/hetzner-invoice-item-edit-dialog'
import { HetznerInvoiceLinkServersDialog } from '@/components/hetzner-invoice-link-servers-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { apiGet } from '@/lib/api'
import {
  fetchHetznerInvoiceItems,
  syncHetznerInvoiceItems,
  type HetznerInvoiceItemRecord,
} from '@/lib/hetzner-invoice-items-api'
import { needsServerLinking } from '@/lib/hetzner-invoice-server-link'
import { cn } from '@/lib/utils'

type HetznerInvoiceLineItemsProps = {
  invoiceId: string
  hetznerAccountId: string
  currency: string
  invoiceNumber?: string
  onUpdated?: () => void
}

type ItemDialogState =
  | { mode: 'create' }
  | { mode: 'edit'; item: HetznerInvoiceItemRecord }
  | null

function formatMoney(amount: number | null | undefined, currency: string): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) {
    return '—'
  }
  return `${amount.toFixed(2)} ${currency}`
}

function itemLabel(item: HetznerInvoiceItemRecord): string {
  const description = String(item.description ?? '').trim()
  if (description) {
    return description
  }
  return item.product_code
}

function nextItemPosition(items: HetznerInvoiceItemRecord[]): number {
  if (items.length === 0) {
    return 1
  }
  return Math.max(...items.map((item) => item.position)) + 1
}

export function HetznerInvoiceLineItems({
  invoiceId,
  hetznerAccountId,
  currency,
  invoiceNumber,
  onUpdated,
}: HetznerInvoiceLineItemsProps) {
  const queryClient = useQueryClient()
  const [linkDialogOpen, setLinkDialogOpen] = React.useState(false)
  const [itemDialog, setItemDialog] = React.useState<ItemDialogState>(null)

  const itemsQuery = useQuery({
    queryKey: ['hetzner-invoice-items', invoiceId],
    queryFn: () => fetchHetznerInvoiceItems(invoiceId),
  })

  const syncRequestedRef = React.useRef(false)

  const syncMutation = useMutation({
    mutationFn: () => syncHetznerInvoiceItems(invoiceId),
    onSuccess: (items) => {
      queryClient.setQueryData(
        ['hetzner-invoice-items', invoiceId],
        items ?? [],
      )
      onUpdated?.()
    },
  })

  const syncMutateRef = React.useRef(syncMutation.mutate)
  syncMutateRef.current = syncMutation.mutate

  const itemCount = itemsQuery.data?.length ?? 0

  React.useEffect(() => {
    if (
      itemsQuery.isSuccess &&
      itemCount === 0 &&
      !syncRequestedRef.current
    ) {
      syncRequestedRef.current = true
      syncMutateRef.current()
    }
  }, [itemsQuery.isSuccess, itemCount])

  const serversQuery = useQuery({
    queryKey: ['hetzner-invoice-server-options', hetznerAccountId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/servers?hetzner_account_id=${encodeURIComponent(hetznerAccountId)}`,
      ),
    enabled: Boolean(hetznerAccountId),
  })

  const serverOptions = serversQuery.data ?? []

  const serverById = React.useMemo(() => {
    const map = new Map<string, Record<string, unknown>>()
    for (const server of serverOptions) {
      const id = String(server.id ?? '')
      if (id) {
        map.set(id, server)
      }
    }
    return map
  }, [serverOptions])

  const items = React.useMemo(
    () =>
      [...(itemsQuery.data ?? [])].sort(
        (left, right) => left.position - right.position,
      ),
    [itemsQuery.data],
  )

  const totalAmount = React.useMemo(
    () =>
      items.reduce((sum, item) => {
        const amount = item.total_excl_vat
        return typeof amount === 'number' && !Number.isNaN(amount)
          ? sum + amount
          : sum
      }, 0),
    [items],
  )

  const hasUnlinkedItems = needsServerLinking(items)

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <IconReceipt className="size-4 shrink-0" stroke={1.75} />
        <h2 className="font-medium text-foreground">Line items</h2>
        <span className="text-xs tabular-nums">{items.length}</span>
        <div className="ml-auto flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={() => setItemDialog({ mode: 'create' })}
          >
            <IconPlus className="size-3.5" />
            Add line item
          </Button>
          {hasUnlinkedItems ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 text-xs"
              onClick={() => setLinkDialogOpen(true)}
            >
              <IconLink className="size-3.5" />
              Link servers
            </Button>
          ) : null}
        </div>
      </div>

      {hasUnlinkedItems ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
          Some line items are not linked to a server yet.{' '}
          <button
            type="button"
            className="font-medium underline underline-offset-2 hover:no-underline"
            onClick={() => setLinkDialogOpen(true)}
          >
            Link them now
          </button>{' '}
          so billing connects to your infrastructure.
        </p>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/70 px-4 py-8 text-center">
          <p className="text-sm text-muted-foreground">
            No line items on this invoice yet.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3 gap-1.5"
            onClick={() => setItemDialog({ mode: 'create' })}
          >
            <IconPlus className="size-3.5" />
            Add line item
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border/60">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/60 bg-muted/30 text-left text-xs tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-2.5 font-medium">Item</th>
                <th className="hidden px-4 py-2.5 font-medium sm:table-cell">
                  Product
                </th>
                <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                <th className="px-4 py-2.5 font-medium">Server</th>
                <th className="w-10 px-2 py-2.5">
                  <span className="sr-only">Edit</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {items.map((item) => {
                const serverId = item.server_id ? String(item.server_id) : ''
                const linkedServer = serverId ? serverById.get(serverId) : undefined

                return (
                  <tr
                    key={item.id}
                    className="group cursor-pointer transition-colors hover:bg-muted/20"
                    onClick={() => setItemDialog({ mode: 'edit', item })}
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {itemLabel(item)}
                      </p>
                      {item.quantity != null && item.unit ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {item.quantity} {item.unit}
                        </p>
                      ) : null}
                    </td>
                    <td className="hidden px-4 py-3 sm:table-cell">
                      <Badge
                        variant="secondary"
                        className="font-mono text-[11px] font-normal"
                      >
                        {item.product_code}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">
                      {formatMoney(item.total_excl_vat, currency)}
                    </td>
                    <td
                      className="px-4 py-3"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {serverId && linkedServer ? (
                        <EntityRelationLink
                          sectionId="servers"
                          recordId={serverId}
                          record={linkedServer}
                          compact
                        />
                      ) : serverId ? (
                        <span className="text-muted-foreground">{serverId}</span>
                      ) : (
                        <span className="text-xs text-amber-700 dark:text-amber-300">
                          Unlinked
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-3 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className={cn(
                          'size-8 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100',
                          'focus-visible:opacity-100',
                        )}
                        onClick={(event) => {
                          event.stopPropagation()
                          setItemDialog({ mode: 'edit', item })
                        }}
                        aria-label={`Edit ${itemLabel(item)}`}
                        title="Edit line item"
                      >
                        <IconPencil className="size-3.5" />
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-border/60 bg-muted/20">
                <td
                  colSpan={2}
                  className="px-4 py-2.5 text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                  Subtotal (excl. VAT)
                </td>
                <td className="px-4 py-2.5 text-right text-sm font-semibold tabular-nums">
                  {formatMoney(totalAmount, currency)}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <HetznerInvoiceItemEditDialog
        open={itemDialog != null}
        onOpenChange={(open) => {
          if (!open) {
            setItemDialog(null)
          }
        }}
        mode={itemDialog?.mode ?? 'create'}
        item={itemDialog?.mode === 'edit' ? itemDialog.item : null}
        invoiceId={invoiceId}
        hetznerAccountId={hetznerAccountId}
        currency={currency}
        nextPosition={nextItemPosition(items)}
        allItems={items}
        onCompleted={onUpdated}
      />

      <HetznerInvoiceLinkServersDialog
        open={linkDialogOpen}
        onOpenChange={setLinkDialogOpen}
        invoiceId={invoiceId}
        accountId={hetznerAccountId}
        currency={currency}
        invoiceNumber={invoiceNumber}
        onCompleted={onUpdated}
      />
    </section>
  )
}