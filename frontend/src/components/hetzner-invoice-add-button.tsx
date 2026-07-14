import * as React from 'react'
import {
  IconChevronLeft,
  IconFileTypePdf,
  IconLoader2,
  IconPencil,
  IconPlus,
} from '@tabler/icons-react'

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
import { HetznerInvoiceLinkServersDialog } from '@/components/hetzner-invoice-link-servers-dialog'
import { fetchHetznerInvoiceItems } from '@/lib/hetzner-invoice-items-api'
import { importHetznerInvoicePdf } from '@/lib/hetzner-invoice-import-api'
import { needsServerLinking } from '@/lib/hetzner-invoice-server-link'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import { notify } from '@/lib/notifications'
import { cn } from '@/lib/utils'
import { findSection } from '@/sections'

type HetznerInvoiceAddView = 'picker' | 'choose-pdf' | 'manual-entry'

const hetznerInvoicesSection = findSection('hetzner-invoices')!

type HetznerInvoiceAddButtonProps = {
  accountId: string
  initialAccountLabel?: string
  onCompleted?: () => void
  variant?: 'inline' | 'outline'
}

function AddOptionCard({
  label,
  description,
  icon: Icon,
  accentClass,
  onSelect,
}: {
  label: string
  description: string
  icon: typeof IconFileTypePdf
  accentClass?: string
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'group relative flex min-h-[8.4em] w-full flex-none flex-col justify-end overflow-hidden rounded-[1.25em] border bg-card px-[1.25em] pb-[1.25em] text-left shadow-xs transition-all',
        'hover:border-primary/30 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-muted/70"
      />
      <Icon
        aria-hidden
        className={cn(
          'pointer-events-none absolute -right-[1.1em] -bottom-[1.1em] h-[8.25em] w-[8.25em] text-foreground/[0.08] transition-opacity group-hover:text-foreground/[0.12]',
          accentClass,
        )}
        stroke={1}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />
      <div className="relative z-10 space-y-1">
        <span className="font-medium tracking-tight">{label}</span>
        <p className="text-[0.72em] leading-snug text-muted-foreground">
          {description}
        </p>
      </div>
    </button>
  )
}

export function HetznerInvoiceAddButton({
  accountId,
  initialAccountLabel,
  onCompleted,
  variant = 'inline',
}: HetznerInvoiceAddButtonProps) {
  const [open, setOpen] = React.useState(false)
  const [view, setView] = React.useState<HetznerInvoiceAddView>('picker')
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [isImporting, setIsImporting] = React.useState(false)
  const [linkDialogOpen, setLinkDialogOpen] = React.useState(false)
  const [linkedInvoice, setLinkedInvoice] = React.useState<{
    id: string
    number: string
    currency: string
  } | null>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)

  const reset = React.useCallback(() => {
    setView('picker')
    setSelectedFile(null)
    setIsImporting(false)
    setLinkDialogOpen(false)
    setLinkedInvoice(null)
  }, [])

  React.useEffect(() => {
    if (!open) {
      reset()
    }
  }, [open, reset])

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isImporting) {
      return
    }
    setOpen(nextOpen)
  }

  const handleFlowOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset()
      setOpen(false)
    }
  }

  const handleBackToPicker = () => {
    setSelectedFile(null)
    setView('picker')
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    setSelectedFile(file)
    event.target.value = ''
  }

  const handleImportPdf = async () => {
    if (!selectedFile) {
      return
    }

    if (!selectedFile.name.toLowerCase().endsWith('.pdf')) {
      notify.error('Only PDF invoices are supported')
      return
    }

    setIsImporting(true)

    try {
      const response = await importHetznerInvoicePdf(accountId, selectedFile)
      const action = response.created ? 'Imported' : 'Updated'
      notify.success(
        `${action} invoice ${response.extracted.invoice.number}`,
        {
          description: `${response.extracted.summary.total_incl_vat.toFixed(2)} ${response.extracted.currency}`,
        },
      )

      let items: Awaited<ReturnType<typeof fetchHetznerInvoiceItems>> = []
      try {
        items = await fetchHetznerInvoiceItems(response.invoice.id)
      } catch {
        items = []
      }
      if (needsServerLinking(items)) {
        setLinkedInvoice({
          id: response.invoice.id,
          number: response.extracted.invoice.number,
          currency: response.extracted.currency,
        })
        setOpen(false)
        setView('picker')
        setSelectedFile(null)
        setLinkDialogOpen(true)
      } else {
        onCompleted?.()
        handleFlowOpenChange(false)
      }
    } catch (importError) {
      notify.error(
        importError instanceof Error
          ? importError.message
          : 'Failed to import invoice PDF',
      )
    } finally {
      setIsImporting(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant={variant === 'inline' ? 'ghost' : 'outline'}
        size={variant === 'inline' ? 'icon' : 'sm'}
        className={
          variant === 'inline'
            ? 'size-6 shrink-0 text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            : 'gap-1.5 border-[#d50c2d]/35 hover:border-[#d50c2d]/50 hover:bg-[#d50c2d]/10'
        }
        style={variant === 'outline' ? { color: hetznerBrandColor } : undefined}
        onClick={() => setOpen(true)}
        aria-label="Add invoice"
        title="Add invoice"
      >
        <IconPlus className={variant === 'inline' ? 'size-3.5' : 'size-4'} />
        {variant === 'outline' ? 'Add invoice' : null}
      </Button>

      <Dialog open={open && view === 'picker'} onOpenChange={handleOpenChange}>
        <DialogContent className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-[26em] dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]">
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
                  Add invoice
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {initialAccountLabel
                    ? `Add an invoice for ${initialAccountLabel}.`
                    : 'Import a PDF or enter invoice details manually.'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="grid gap-3 px-6 py-5 sm:grid-cols-2">
            <AddOptionCard
              label="Choose PDF"
              description="Select a Hetzner invoice PDF to extract billing details."
              icon={IconFileTypePdf}
              accentClass="group-hover:text-[#d50c2d]/20"
              onSelect={() => setView('choose-pdf')}
            />
            <AddOptionCard
              label="Enter details"
              description="Create an invoice record with number, date, and totals."
              icon={IconPencil}
              accentClass="group-hover:text-[#d50c2d]/12"
              onSelect={() => setView('manual-entry')}
            />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={open && view === 'choose-pdf'}
        onOpenChange={handleOpenChange}
      >
        <DialogContent
          className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.2)] sm:max-w-md dark:border-white/[0.08] dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55)]"
          showCloseButton={!isImporting}
          onInteractOutside={(event) => {
            if (isImporting) {
              event.preventDefault()
            }
          }}
          onEscapeKeyDown={(event) => {
            if (isImporting) {
              event.preventDefault()
            }
          }}
        >
          <DialogHeader className="space-y-2 border-b border-border/60 px-6 py-4 pr-12">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 shrink-0"
                onClick={handleBackToPicker}
                disabled={isImporting}
                aria-label="Back"
              >
                <IconChevronLeft className="size-4" />
              </Button>
              <div
                className="flex size-8 items-center justify-center rounded-md"
                style={{
                  backgroundColor: `${hetznerBrandColor}22`,
                  color: hetznerBrandColor,
                }}
              >
                <IconFileTypePdf className="size-4" />
              </div>
              <div>
                <DialogTitle className="text-[15px] font-semibold tracking-tight">
                  Choose PDF
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Pick a Hetzner invoice PDF from your computer.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-3 px-6 py-5">
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              disabled={isImporting}
              onClick={() => inputRef.current?.click()}
              className={cn(
                'flex min-h-28 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-5 text-center transition-colors',
                'border-border/80 bg-muted/20 hover:border-[#d50c2d]/45 hover:bg-[#d50c2d]/5',
                isImporting && 'pointer-events-none opacity-70',
              )}
            >
              {isImporting ? (
                <IconLoader2
                  className="size-8 animate-spin"
                  style={{ color: hetznerBrandColor }}
                />
              ) : (
                <IconFileTypePdf
                  className="size-8 text-muted-foreground"
                  stroke={1.25}
                />
              )}
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  {selectedFile ? selectedFile.name : 'Choose invoice PDF'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isImporting
                    ? 'Extracting invoice details…'
                    : 'Click to browse for a PDF file.'}
                </p>
              </div>
            </button>
          </div>

          <DialogFooter className="border-t px-6 py-4">
            <Button
              type="button"
              variant="ghost"
              onClick={handleBackToPicker}
              disabled={isImporting}
            >
              Back
            </Button>
            <Button
              type="button"
              onClick={() => void handleImportPdf()}
              disabled={!selectedFile || isImporting}
              style={{ backgroundColor: hetznerBrandColor }}
              className="hover:opacity-90"
            >
              {isImporting ? 'Importing…' : 'Import PDF'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AddModal
        section={hetznerInvoicesSection}
        open={open && view === 'manual-entry'}
        onOpenChange={handleFlowOpenChange}
        initialValues={{
          hetzner_account_id: accountId,
          currency: 'EUR',
          status: 'manual',
          extracted_data: '{}',
        }}
        onBack={handleBackToPicker}
        backLabel="add invoice"
        onCreated={() => onCompleted?.()}
      />

      {linkedInvoice ? (
        <HetznerInvoiceLinkServersDialog
          open={linkDialogOpen}
          onOpenChange={setLinkDialogOpen}
          invoiceId={linkedInvoice.id}
          accountId={accountId}
          currency={linkedInvoice.currency}
          invoiceNumber={linkedInvoice.number}
          onCompleted={() => {
            onCompleted?.()
            setLinkedInvoice(null)
          }}
        />
      ) : null}
    </>
  )
}