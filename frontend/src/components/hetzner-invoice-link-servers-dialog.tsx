import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconLoader2, IconPlus, IconServer } from '@tabler/icons-react'

import { AddModal } from '@/components/add-modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
  clearDraftRecord,
  draftFromInvoiceItem,
  draftsFromInvoiceItems,
  parseInvoiceItemNumber,
  type HetznerInvoiceItemDraft,
} from '@/lib/hetzner-invoice-item-drafts'
import {
  fetchHetznerInvoiceItems,
  updateHetznerInvoiceItem,
  type HetznerInvoiceItemRecord,
} from '@/lib/hetzner-invoice-items-api'
import {
  guessServerNameFromProduct,
  guessServerTypeFromProduct,
  isPrimaryServerInvoiceItem,
  unlinkedInvoiceItems,
} from '@/lib/hetzner-invoice-server-link'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import { notify } from '@/lib/notifications'
import { findSection } from '@/sections'

const serversSection = findSection('servers')!

type HetznerInvoiceLinkServersDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoiceId: string
  accountId: string
  currency: string
  invoiceNumber?: string
  onCompleted?: () => void
}

function itemLabel(item: HetznerInvoiceItemRecord): string {
  const description = String(item.description ?? '').trim()
  if (description) {
    return description
  }
  return item.product_code
}

export function HetznerInvoiceLinkServersDialog({
  open,
  onOpenChange,
  invoiceId,
  accountId,
  currency,
  invoiceNumber,
  onCompleted,
}: HetznerInvoiceLinkServersDialogProps) {
  const queryClient = useQueryClient()
  const [createForItemId, setCreateForItemId] = React.useState<string | null>(
    null,
  )
  const [pendingServerIds, setPendingServerIds] = React.useState<
    Record<string, string>
  >({})
  const [pendingDrafts, setPendingDrafts] = React.useState<
    Record<string, HetznerInvoiceItemDraft>
  >({})

  const itemsQuery = useQuery({
    queryKey: ['hetzner-invoice-items', invoiceId],
    queryFn: () => fetchHetznerInvoiceItems(invoiceId),
    enabled: open && Boolean(invoiceId),
  })

  const serversQuery = useQuery({
    queryKey: ['hetzner-invoice-server-options', accountId],
    queryFn: () =>
      apiGet<Record<string, unknown>[]>(
        `/api/v1/servers?hetzner_account_id=${encodeURIComponent(accountId)}`,
      ),
    enabled: open && Boolean(accountId),
  })

  const serverOptions = serversQuery.data ?? []

  const items = React.useMemo(
    () => [...(itemsQuery.data ?? [])].sort((a, b) => a.position - b.position),
    [itemsQuery.data],
  )

  const unlinkedItems = React.useMemo(
    () => unlinkedInvoiceItems(items),
    [items],
  )

  const unlinkedItemIdsKey = React.useMemo(
    () => unlinkedItems.map((item) => item.id).join(','),
    [unlinkedItems],
  )

  const prevOpenRef = React.useRef(open)
  const prevUnlinkedItemIdsKeyRef = React.useRef(unlinkedItemIdsKey)

  React.useEffect(() => {
    const wasOpen = prevOpenRef.current
    const previousUnlinkedItemIdsKey = prevUnlinkedItemIdsKeyRef.current
    prevOpenRef.current = open
    prevUnlinkedItemIdsKeyRef.current = unlinkedItemIdsKey

    if (!open) {
      if (wasOpen) {
        setCreateForItemId(null)
        setPendingServerIds(clearDraftRecord)
        setPendingDrafts(clearDraftRecord)
      }
      return
    }

    if (!wasOpen || previousUnlinkedItemIdsKey !== unlinkedItemIdsKey) {
      setPendingDrafts((current) =>
        draftsFromInvoiceItems(unlinkedItems, current),
      )
    }
  }, [open, unlinkedItemIdsKey, unlinkedItems])

  const linkMutation = useMutation({
    mutationFn: async () => {
      for (const item of unlinkedItems) {
        const draft = pendingDrafts[item.id] ?? draftFromInvoiceItem(item)
        const fieldUpdates = buildInvoiceItemUpdate(item, draft)
        if (!fieldUpdates && parseInvoiceItemNumber(draft.total_excl_vat) == null) {
          throw new Error(`Invalid amount for ${itemLabel(item)}`)
        }
        if (fieldUpdates) {
          await updateHetznerInvoiceItem(item.id, fieldUpdates)
        }

        const serverId = pendingServerIds[item.id]
        if (!serverId) {
          throw new Error(`Choose a server for ${itemLabel(item)}`)
        }
        await updateHetznerInvoiceItem(item.id, { server_id: serverId })
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['hetzner-invoice-items', invoiceId],
      })
      setPendingServerIds({})
      setPendingDrafts({})
      queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'hetzner-invoices', invoiceId],
      })
      queryClient.invalidateQueries({
        queryKey: ['entity-detail', 'servers'],
      })
      onCompleted?.()
    },
    onError: (error: Error) => notify.error(error.message),
  })

  const createTargetItem = React.useMemo(
    () => items.find((item) => item.id === createForItemId) ?? null,
    [createForItemId, items],
  )

  const handleServerChange = (itemId: string, serverId: string) => {
    setPendingServerIds((current) => ({ ...current, [itemId]: serverId }))
  }

  const handleApplyToAll = (serverId: string) => {
    const next: Record<string, string> = {}
    for (const item of unlinkedItems) {
      next[item.id] = serverId
    }
    setPendingServerIds((current) => ({ ...current, ...next }))
  }

  const setDraftField = (
    itemId: string,
    field: keyof HetznerInvoiceItemDraft,
    value: string,
  ) => {
    setPendingDrafts((current) => ({
      ...current,
      [itemId]: {
        ...(current[itemId] ?? {
          description: '',
          product_code: '',
          quantity: '',
          unit: '',
          total_excl_vat: '',
        }),
        [field]: value,
      },
    }))
  }

  const handleSave = async () => {
    const missingServer = unlinkedItems.some((item) => !pendingServerIds[item.id])
    if (missingServer) {
      notify.error('Choose a server for each line item, or create one first.')
      return
    }

    await linkMutation.mutateAsync()
    onOpenChange(false)
  }

  const handleSkip = () => {
    onOpenChange(false)
    onCompleted?.()
  }

  const isLoading = itemsQuery.isLoading || serversQuery.isLoading
  const hasServers = serverOptions.length > 0
  const allLinked = unlinkedItems.length === 0

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && linkMutation.isPending) {
            return
          }
          onOpenChange(nextOpen)
        }}
      >
        <DialogContent
          className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-4xl dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]"
          showCloseButton={!linkMutation.isPending}
          onInteractOutside={(event) => {
            if (linkMutation.isPending || (!allLinked && unlinkedItems.length > 0)) {
              event.preventDefault()
            }
          }}
        >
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
                  Link invoice to servers
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {invoiceNumber
                    ? `Invoice ${invoiceNumber} — review line text and amounts, then link each item to a server.`
                    : 'Edit line details and connect each item to an existing server or create one.'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4 px-6 py-5">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <IconLoader2 className="size-4 animate-spin" />
                Loading line items…
              </div>
            ) : allLinked ? (
              <p className="text-sm text-muted-foreground">
                All line items are already linked to servers.
              </p>
            ) : (
              <>
                {!hasServers ? (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
                    No servers on this Hetzner account yet. Create a server for
                    the main line item, then link add-ons like IPv4 or subnets
                    to the same server.
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      Apply one server to all unlinked items:
                    </span>
                    <Select
                      onValueChange={handleApplyToAll}
                      disabled={linkMutation.isPending}
                    >
                      <SelectTrigger className="h-8 w-[12rem]">
                        <SelectValue placeholder="Choose server" />
                      </SelectTrigger>
                      <SelectContent position="popper" className="z-[120]">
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
                  </div>
                )}

                <div className="overflow-hidden rounded-lg border border-border/60">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border/60 bg-muted/30 text-left text-xs tracking-wide text-muted-foreground uppercase">
                        <th className="px-4 py-2.5 font-medium">Description</th>
                        <th className="hidden px-4 py-2.5 font-medium sm:table-cell">
                          Product
                        </th>
                        <th className="px-4 py-2.5 text-right font-medium">
                          Amount
                        </th>
                        <th className="px-4 py-2.5 font-medium">Server</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {unlinkedItems.map((item) => {
                        const selectedServerId = pendingServerIds[item.id] ?? ''
                        const draft =
                          pendingDrafts[item.id] ?? draftFromInvoiceItem(item)
                        const serverType = guessServerTypeFromProduct(
                          item.product_code,
                        )

                        return (
                          <tr key={item.id} className="align-top">
                            <td className="px-4 py-3">
                              <Input
                                value={draft.description}
                                onChange={(event) =>
                                  setDraftField(
                                    item.id,
                                    'description',
                                    event.target.value,
                                  )
                                }
                                placeholder="Description"
                                className="h-8"
                                disabled={linkMutation.isPending}
                              />
                            </td>
                            <td className="hidden px-4 py-3 sm:table-cell">
                              <Input
                                value={draft.product_code}
                                onChange={(event) =>
                                  setDraftField(
                                    item.id,
                                    'product_code',
                                    event.target.value,
                                  )
                                }
                                placeholder="Product"
                                className="h-8"
                                disabled={linkMutation.isPending}
                              />
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              <div className="flex items-center justify-end gap-1.5">
                                <Input
                                  value={draft.total_excl_vat}
                                  onChange={(event) =>
                                    setDraftField(
                                      item.id,
                                      'total_excl_vat',
                                      event.target.value,
                                    )
                                  }
                                  placeholder="0.00"
                                  className="h-8 w-24 text-right"
                                  inputMode="decimal"
                                  disabled={linkMutation.isPending}
                                />
                                <span className="text-xs text-muted-foreground">
                                  {currency}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <Select
                                  value={selectedServerId || undefined}
                                  onValueChange={(value) =>
                                    handleServerChange(item.id, value)
                                  }
                                  disabled={
                                    serversQuery.isLoading ||
                                    linkMutation.isPending ||
                                    !hasServers
                                  }
                                >
                                  <SelectTrigger className="h-8 min-w-[10rem] flex-1">
                                    <SelectValue placeholder="Choose server" />
                                  </SelectTrigger>
                                  <SelectContent
                                    position="popper"
                                    className="z-[120]"
                                  >
                                    {serverOptions.map((server) => {
                                      const id = String(server.id ?? '')
                                      return (
                                        <SelectItem key={id} value={id}>
                                          {relationLabel(server, [
                                            'name',
                                            'hostname',
                                          ])}
                                        </SelectItem>
                                      )
                                    })}
                                  </SelectContent>
                                </Select>
                                {isPrimaryServerInvoiceItem(item) ? (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="shrink-0 gap-1"
                                    onClick={() => setCreateForItemId(item.id)}
                                    disabled={linkMutation.isPending}
                                  >
                                    <IconPlus className="size-3.5" />
                                    Create
                                  </Button>
                                ) : null}
                              </div>
                              {!hasServers &&
                              isPrimaryServerInvoiceItem(item) ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="mt-2 gap-1.5"
                                  style={{ backgroundColor: hetznerBrandColor }}
                                  onClick={() => setCreateForItemId(item.id)}
                                  disabled={linkMutation.isPending}
                                >
                                  <IconServer className="size-3.5" />
                                  Create server
                                  {serverType ? ` (${serverType})` : ''}
                                </Button>
                              ) : null}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          <DialogFooter className="border-t px-6 py-4">
            <Button
              type="button"
              variant="ghost"
              onClick={handleSkip}
              disabled={linkMutation.isPending}
            >
              {allLinked ? 'Close' : 'Skip for now'}
            </Button>
            {!allLinked ? (
              <Button
                type="button"
                onClick={() => void handleSave()}
                disabled={linkMutation.isPending || isLoading}
                style={{ backgroundColor: hetznerBrandColor }}
                className="hover:opacity-90"
              >
                {linkMutation.isPending ? 'Saving…' : 'Save'}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AddModal
        section={serversSection}
        open={Boolean(createForItemId)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setCreateForItemId(null)
          }
        }}
        nested
        initialValues={{
          hetzner_account_id: accountId,
          ...(createTargetItem
            ? {
                server_type:
                  guessServerTypeFromProduct(createTargetItem.product_code) ??
                  '',
                name:
                  guessServerNameFromProduct(createTargetItem.product_code) ??
                  createTargetItem.product_code,
                monthly_cost: createTargetItem.unit_price_excl_vat ?? undefined,
                currency,
                status: 'active',
              }
            : {}),
        }}
        onCreated={(record) => {
          const serverId = String(record.id ?? '')
          if (!serverId || !createForItemId) {
            return
          }

          void queryClient.invalidateQueries({
            queryKey: ['hetzner-invoice-server-options', accountId],
          })

          const targetItem = items.find((item) => item.id === createForItemId)
          const next: Record<string, string> = {
            [createForItemId]: serverId,
          }

          if (targetItem && isPrimaryServerInvoiceItem(targetItem)) {
            for (const item of unlinkedItems) {
              if (!isPrimaryServerInvoiceItem(item)) {
                next[item.id] = serverId
              }
            }
          }

          setPendingServerIds((current) => ({ ...current, ...next }))
          setCreateForItemId(null)
          notify.success('Server created — review the links and save.')
        }}
      />
    </>
  )
}