import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconLoader2, IconPlus, IconTrash } from '@tabler/icons-react'

import { AddModal } from '@/components/add-modal'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { relationLabel } from '@/form-builder/values'
import { apiGet } from '@/lib/api'
import {
  buildInvoiceItemUpdate,
  draftFromInvoiceItem,
  parseInvoiceItemNumber,
  type HetznerInvoiceItemDraft,
} from '@/lib/hetzner-invoice-item-drafts'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import {
  createHetznerInvoiceItem,
  deleteHetznerInvoiceItem,
  updateHetznerInvoiceItem,
  type HetznerInvoiceItemRecord,
} from '@/lib/hetzner-invoice-items-api'
import {
  guessServerNameFromProduct,
  guessServerTypeFromProduct,
  isPrimaryServerInvoiceItem,
} from '@/lib/hetzner-invoice-server-link'
import { notify } from '@/lib/notifications'
import { findSection } from '@/sections'

const serversSection = findSection('servers')!

type HetznerInvoiceItemEditDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create' | 'edit'
  item?: HetznerInvoiceItemRecord | null
  invoiceId: string
  hetznerAccountId: string
  currency: string
  nextPosition: number
  allItems?: HetznerInvoiceItemRecord[]
  onCompleted?: () => void
}

const emptyDraft = (): HetznerInvoiceItemDraft => ({
  description: '',
  product_code: '',
  quantity: '1',
  unit: 'Months',
  total_excl_vat: '0',
})

export function HetznerInvoiceItemEditDialog({
  open,
  onOpenChange,
  mode,
  item,
  invoiceId,
  hetznerAccountId,
  currency,
  nextPosition,
  allItems = [],
  onCompleted,
}: HetznerInvoiceItemEditDialogProps) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = React.useState<HetznerInvoiceItemDraft>(emptyDraft)
  const [serverId, setServerId] = React.useState<string>('')
  const [createServerOpen, setCreateServerOpen] = React.useState(false)

  const serversQuery = useQuery({
    queryKey: ['hetzner-invoice-server-options', hetznerAccountId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/servers?hetzner_account_id=${encodeURIComponent(hetznerAccountId)}`,
      ),
    enabled: open && Boolean(hetznerAccountId),
  })

  const serverOptions = serversQuery.data ?? []

  React.useEffect(() => {
    if (!open) {
      return
    }

    if (mode === 'edit' && item) {
      setDraft(draftFromInvoiceItem(item))
      setServerId(item.server_id ? String(item.server_id) : '')
      return
    }

    setDraft(emptyDraft())
    setServerId('')
  }, [open, mode, item])

  const invalidate = React.useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ['hetzner-invoice-items', invoiceId],
    })
    queryClient.invalidateQueries({
      queryKey: ['entity-detail', 'hetzner-invoices', invoiceId],
    })
    queryClient.invalidateQueries({
      queryKey: ['entity-detail', 'servers'],
    })
    onCompleted?.()
  }, [invoiceId, onCompleted, queryClient])

  const saveMutation = useMutation({
    mutationFn: async () => {
      const total = parseInvoiceItemNumber(draft.total_excl_vat)
      if (total == null) {
        throw new Error('Amount must be a valid number')
      }

      if (mode === 'create') {
        const quantity = parseInvoiceItemNumber(draft.quantity)
        return createHetznerInvoiceItem({
          hetzner_invoice_id: invoiceId,
          position: nextPosition,
          product_code: draft.product_code.trim() || 'Line item',
          description: draft.description.trim() || null,
          unit: draft.unit.trim() || null,
          quantity: quantity == null ? null : Math.trunc(quantity),
          unit_price_excl_vat: total,
          total_excl_vat: total,
          server_id: serverId || null,
        })
      }

      if (!item) {
        throw new Error('Missing line item')
      }

      const fieldUpdates = buildInvoiceItemUpdate(item, draft)
      const nextServerId = serverId || null
      const serverChanged = (item.server_id ?? null) !== nextServerId

      if (!fieldUpdates && !serverChanged) {
        return item
      }

      return updateHetznerInvoiceItem(item.id, {
        ...fieldUpdates,
        ...(serverChanged ? { server_id: nextServerId } : {}),
      })
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<HetznerInvoiceItemRecord[]>(
        ['hetzner-invoice-items', invoiceId],
        (current) => {
          const list = current ?? []
          if (mode === 'create') {
            return [...list, saved]
          }
          return list.map((entry) => (entry.id === saved.id ? saved : entry))
        },
      )
      invalidate()
      notify.success(mode === 'create' ? 'Line item added' : 'Line item saved')
      onOpenChange(false)
    },
    onError: (error: Error) => notify.error(error.message),
  })

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!item) {
        throw new Error('Missing line item')
      }
      return deleteHetznerInvoiceItem(item.id)
    },
    onSuccess: () => {
      if (item) {
        queryClient.setQueryData<HetznerInvoiceItemRecord[]>(
          ['hetzner-invoice-items', invoiceId],
          (current) => (current ?? []).filter((entry) => entry.id !== item.id),
        )
      }
      invalidate()
      notify.success('Line item removed')
      onOpenChange(false)
    },
    onError: (error: Error) => notify.error(error.message),
  })

  const setField = (field: keyof HetznerInvoiceItemDraft, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }))
  }

  const isPending = saveMutation.isPending || deleteMutation.isPending
  const isPrimary = item ? isPrimaryServerInvoiceItem(item) : true
  const productForCreate = draft.product_code.trim()

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    saveMutation.mutate()
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && isPending) {
            return
          }
          onOpenChange(nextOpen)
        }}
      >
        <DialogContent
          className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-lg dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]"
          showCloseButton={!isPending}
        >
          <form onSubmit={handleSubmit}>
            <DialogHeader className="space-y-2 border-b border-border/60 px-6 py-4 pr-12">
              <div className="flex items-center gap-2">
                <div
                  className="flex size-8 items-center justify-center rounded-md"
                  style={{
                    backgroundColor: `${hetznerBrandColor}22`,
                    color: hetznerBrandColor,
                  }}
                >
                  <HetznerBrandIcon size="md" />
                </div>
                <div>
                  <DialogTitle className="text-[15px] font-semibold tracking-tight">
                    {mode === 'create' ? 'Add line item' : 'Edit line item'}
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    {mode === 'create'
                      ? 'Describe what this invoice line bills for.'
                      : 'Update description, amount, and server link.'}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4 px-6 py-5">
              <div className="space-y-1.5">
                <Label htmlFor="invoice-item-description">Description</Label>
                <Input
                  id="invoice-item-description"
                  value={draft.description}
                  onChange={(event) =>
                    setField('description', event.target.value)
                  }
                  placeholder="e.g. Dedicated Server AX52"
                  disabled={isPending}
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="invoice-item-product">Product code</Label>
                <Input
                  id="invoice-item-product"
                  value={draft.product_code}
                  onChange={(event) =>
                    setField('product_code', event.target.value)
                  }
                  placeholder="e.g. AX52"
                  disabled={isPending}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="invoice-item-quantity">Quantity</Label>
                  <Input
                    id="invoice-item-quantity"
                    value={draft.quantity}
                    onChange={(event) =>
                      setField('quantity', event.target.value)
                    }
                    placeholder="1"
                    inputMode="numeric"
                    disabled={isPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="invoice-item-unit">Unit</Label>
                  <Input
                    id="invoice-item-unit"
                    value={draft.unit}
                    onChange={(event) => setField('unit', event.target.value)}
                    placeholder="Months"
                    disabled={isPending}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="invoice-item-amount">
                  Amount <span className="text-muted-foreground">(excl. VAT)</span>
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="invoice-item-amount"
                    value={draft.total_excl_vat}
                    onChange={(event) =>
                      setField('total_excl_vat', event.target.value)
                    }
                    placeholder="0.00"
                    inputMode="decimal"
                    className="tabular-nums"
                    disabled={isPending}
                  />
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {currency}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="invoice-item-server">Linked server</Label>
                <div className="flex items-center gap-2">
                  <Select
                    value={serverId || '__none__'}
                    onValueChange={(value) =>
                      setServerId(value === '__none__' ? '' : value)
                    }
                    disabled={serversQuery.isLoading || isPending}
                  >
                    <SelectTrigger id="invoice-item-server" className="flex-1">
                      <SelectValue placeholder="No server linked" />
                    </SelectTrigger>
                    <SelectContent position="popper" className="z-[120]">
                      <SelectItem value="__none__">No server</SelectItem>
                      {serverOptions.map((server) => {
                        const id = String(server.id ?? '')
                        return (
                          <SelectItem key={id} value={id}>
                            {relationLabel(server, ['name', 'hostname'])}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                  {isPrimary ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 gap-1"
                      onClick={() => setCreateServerOpen(true)}
                      disabled={isPending}
                    >
                      <IconPlus className="size-3.5" />
                      Create
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            <DialogFooter className="border-t px-6 py-4">
              {mode === 'edit' ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="mr-auto text-destructive hover:text-destructive"
                  onClick={() => deleteMutation.mutate()}
                  disabled={isPending}
                >
                  <IconTrash className="size-4" />
                  Remove
                </Button>
              ) : (
                <div className="mr-auto" />
              )}
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                style={{ backgroundColor: hetznerBrandColor }}
                className="hover:opacity-90"
              >
                {saveMutation.isPending ? (
                  <>
                    <IconLoader2 className="size-4 animate-spin" />
                    Saving…
                  </>
                ) : mode === 'create' ? (
                  'Add line item'
                ) : (
                  'Save changes'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AddModal
        section={serversSection}
        open={createServerOpen}
        onOpenChange={setCreateServerOpen}
        nested
        initialValues={{
          hetzner_account_id: hetznerAccountId,
          server_type:
            guessServerTypeFromProduct(
              mode === 'edit' && item
                ? item.product_code
                : productForCreate,
            ) ?? '',
          name:
            (guessServerNameFromProduct(
              mode === 'edit' && item
                ? item.product_code
                : productForCreate,
            ) ??
              (mode === 'edit' && item ? item.product_code : productForCreate)) ||
            'Server',
          monthly_cost:
            mode === 'edit' && item
              ? (item.unit_price_excl_vat ?? '')
              : (parseInvoiceItemNumber(draft.total_excl_vat) ?? ''),
          currency,
          status: 'active',
        }}
        onCreated={(record) => {
          const nextId = String(record.id ?? '')
          if (!nextId) {
            return
          }

          void queryClient.invalidateQueries({
            queryKey: ['hetzner-invoice-server-options', hetznerAccountId],
          })

          setServerId(nextId)

          if (
            mode === 'edit' &&
            item &&
            isPrimaryServerInvoiceItem(item)
          ) {
            for (const entry of allItems) {
              if (
                entry.id !== item.id &&
                !entry.server_id &&
                !isPrimaryServerInvoiceItem(entry)
              ) {
                void updateHetznerInvoiceItem(entry.id, {
                  server_id: nextId,
                }).then(() => invalidate())
              }
            }
          }

          setCreateServerOpen(false)
          notify.success('Server created — save to link this line item.')
        }}
      />
    </>
  )
}