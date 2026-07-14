import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconAlertTriangle, IconLoader2, IconTrash } from '@tabler/icons-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  deleteHetznerAccountWithOptions,
  fetchHetznerAccountDeletePreview,
  type HetznerAccountDeletePreview,
} from '@/lib/hetzner-account-delete-api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { hetznerBrandColor } from '@/lib/hetzner-brand'
import { notify } from '@/lib/notifications'
import { cn } from '@/lib/utils'

type DeleteStep = 'confirm' | 'cascade' | 'preview' | 'deleting'

type HetznerAccountDeleteDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string | null
  accountLabel: string
}

function actionBadge(action: string) {
  if (action === 'unlink') {
    return (
      <Badge variant="secondary" className="text-[10px]">
        Unlink
      </Badge>
    )
  }
  return (
    <Badge variant="destructive" className="text-[10px]">
      Delete
    </Badge>
  )
}

function PreviewTable({ preview }: { preview: HetznerAccountDeletePreview }) {
  return (
    <div className="rounded-lg border">
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
        <span>
          <span className="font-medium text-foreground">
            {preview.summary.total_rows}
          </span>{' '}
          row{preview.summary.total_rows === 1 ? '' : 's'}
        </span>
        {preview.summary.servers > 0 ? (
          <span>
            · {preview.summary.servers} server
            {preview.summary.servers === 1 ? '' : 's'}
          </span>
        ) : null}
        {preview.cascade && preview.summary.server_access > 0 ? (
          <span>· {preview.summary.server_access} access</span>
        ) : null}
        {preview.cascade && preview.summary.server_activities > 0 ? (
          <span>· {preview.summary.server_activities} activities</span>
        ) : null}
        {preview.cascade && preview.summary.server_invoices > 0 ? (
          <span>· {preview.summary.server_invoices} invoices</span>
        ) : null}
        {preview.cascade && preview.summary.dns_records > 0 ? (
          <span>· {preview.summary.dns_records} DNS unlink</span>
        ) : null}
        {preview.summary.tag_assignments > 0 ? (
          <span>· {preview.summary.tag_assignments} tags</span>
        ) : null}
      </div>
      <ScrollArea className="h-[min(52vh,420px)]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[7.5rem]">Type</TableHead>
              <TableHead className="min-w-[10rem]">Name</TableHead>
              <TableHead>Detail</TableHead>
              <TableHead className="w-[5rem]">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {preview.items.map((item) => (
              <TableRow key={`${item.entity_type}:${item.id}`}>
                <TableCell className="text-xs text-muted-foreground">
                  {item.entity_type}
                </TableCell>
                <TableCell className="max-w-[12rem] truncate text-xs font-medium">
                  {item.label}
                </TableCell>
                <TableCell className="max-w-[14rem] truncate text-xs text-muted-foreground">
                  {item.detail ?? item.id}
                </TableCell>
                <TableCell>{actionBadge(item.action)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    </div>
  )
}

function StepPanel({
  step,
  children,
}: {
  step: DeleteStep
  children: React.ReactNode
}) {
  const reduceMotion = useReducedMotion()

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={step}
        initial={reduceMotion ? false : { opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        exit={reduceMotion ? undefined : { opacity: 0, x: -16 }}
        transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}

export function HetznerAccountDeleteDialog({
  open,
  onOpenChange,
  accountId,
  accountLabel,
}: HetznerAccountDeleteDialogProps) {
  const queryClient = useQueryClient()
  const [step, setStep] = React.useState<DeleteStep>('confirm')
  const [cascade, setCascade] = React.useState<boolean | null>(null)

  const reset = React.useCallback(() => {
    setStep('confirm')
    setCascade(null)
  }, [])

  React.useEffect(() => {
    if (!open) {
      reset()
    }
  }, [open, reset])

  const previewQuery = useQuery({
    queryKey: ['hetzner-account-delete-preview', accountId, cascade],
    queryFn: () => fetchHetznerAccountDeletePreview(accountId!, cascade!),
    enabled: open && step === 'preview' && Boolean(accountId) && cascade !== null,
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteHetznerAccountWithOptions(accountId!, cascade ?? false),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['section-list'] })
      notify.success('Hetzner account deleted')
      onOpenChange(false)
      reset()
    },
    onError: (error: Error) => {
      notify.error(formatApiErrorMessage(error))
      setStep('preview')
    },
  })

  const locked = step === 'deleting' || deleteMutation.isPending

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && locked) {
      return
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn(
          'flex max-h-[min(92vh,760px)] flex-col gap-0 overflow-hidden p-0',
          step === 'preview' ? 'sm:max-w-3xl' : 'sm:max-w-lg',
        )}
        showCloseButton={!locked}
        onInteractOutside={(event) => {
          if (locked) {
            event.preventDefault()
          }
        }}
        onEscapeKeyDown={(event) => {
          if (locked) {
            event.preventDefault()
          }
        }}
      >
        <DialogHeader className="space-y-2 border-b px-5 py-4">
          <DialogTitle className="text-[15px] font-semibold tracking-tight">
            {step === 'confirm'
              ? 'Delete Hetzner account?'
              : step === 'cascade'
                ? 'Delete linked data?'
                : step === 'preview'
                  ? 'Review deletion'
                  : 'Deleting…'}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {accountLabel}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-hidden px-5 py-4">
          <StepPanel step={step}>
            {step === 'confirm' ? (
              <p className="text-sm text-muted-foreground">
                This removes the Hetzner account from SelfOS. You will choose next
                whether linked servers and related records are deleted or kept.
              </p>
            ) : null}

            {step === 'cascade' ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  This account may have servers, access records, invoices,
                  activities, project links, and tags in SelfOS. What should
                  happen to them?
                </p>
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-950 dark:text-amber-100">
                  <div className="flex items-start gap-2">
                    <IconAlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      Deleting related data removes it from SelfOS only. Nothing
                      is changed in Hetzner.
                    </span>
                  </div>
                </div>
              </div>
            ) : null}

            {step === 'preview' ? (
              <div className="space-y-3">
                {previewQuery.isLoading ? (
                  <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                    <IconLoader2 className="size-4 animate-spin" />
                    Building deletion preview…
                  </div>
                ) : previewQuery.error ? (
                  <div className="space-y-3 py-6 text-center">
                    <p className="text-sm text-destructive">
                      {formatApiErrorMessage(previewQuery.error)}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void previewQuery.refetch()}
                    >
                      Try again
                    </Button>
                  </div>
                ) : previewQuery.data ? (
                  <>
                    <p className="text-sm text-muted-foreground">
                      {cascade
                        ? 'The following records will be deleted from SelfOS.'
                        : 'Servers will be unlinked from this account. Only the account and its tags are deleted.'}
                    </p>
                    <PreviewTable preview={previewQuery.data} />
                  </>
                ) : null}
              </div>
            ) : null}

            {step === 'deleting' ? (
              <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                <IconLoader2
                  className="size-4 animate-spin"
                  style={{ color: hetznerBrandColor }}
                />
                Processing deletion…
              </div>
            ) : null}
          </StepPanel>
        </div>

        <DialogFooter className="border-t px-5 py-4">
          {step === 'confirm' ? (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => setStep('cascade')}
              >
                Yes, continue
              </Button>
            </>
          ) : null}

          {step === 'cascade' ? (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep('confirm')}
              >
                Back
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCascade(false)
                  setStep('preview')
                }}
              >
                Keep servers
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  setCascade(true)
                  setStep('preview')
                }}
              >
                Delete all related
              </Button>
            </>
          ) : null}

          {step === 'preview' ? (
            <>
              <Button
                type="button"
                variant="ghost"
                disabled={deleteMutation.isPending}
                onClick={() => setStep('cascade')}
              >
                Back
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={
                  !previewQuery.data ||
                  previewQuery.isLoading ||
                  deleteMutation.isPending
                }
                onClick={() => {
                  setStep('deleting')
                  deleteMutation.mutate()
                }}
              >
                <IconTrash className="size-4" />
                Delete
              </Button>
            </>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}