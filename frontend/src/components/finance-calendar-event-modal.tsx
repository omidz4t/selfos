import * as React from 'react'
import { IconExternalLink } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

import { EntityRecordLink } from '@/components/entity-record-link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { entityRecordRoute } from '@/lib/entity-record-route'
import {
  eventColorClass,
  eventKindLabel,
  formatEventDate,
  type FinanceCalendarEvent,
} from '@/lib/finance-calendar'
import { cn } from '@/lib/utils'
import { findSection } from '@/sections'

type FinanceCalendarEventModalProps = {
  event: FinanceCalendarEvent | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

function DetailRow({
  label,
  children,
  delay,
  reduceMotion,
}: {
  label: string
  children: React.ReactNode
  delay: number
  reduceMotion: boolean | null
}) {
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduceMotion ? 0 : 0.2,
        delay: reduceMotion ? 0 : delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className="flex items-start justify-between gap-4 border-b border-border/40 py-3 text-sm last:border-0"
    >
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="max-w-[65%] text-right font-medium break-words">
        {children}
      </span>
    </motion.div>
  )
}

export function FinanceCalendarEventModal({
  event,
  open,
  onOpenChange,
}: FinanceCalendarEventModalProps) {
  const reduceMotion = useReducedMotion()
  const section = event ? findSection(event.sectionId) : undefined
  const status = event?.status?.toLowerCase()
  const paid = status === 'paid'
  const prebill = status === 'prebill'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px]"
        className="flex max-h-[min(90vh,560px)] flex-col gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.25)] sm:max-w-[480px] dark:border-white/[0.08]"
        showCloseButton
      >
        <AnimatePresence mode="wait" initial={false}>
          {event ? (
            <motion.div
              key={event.id}
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{
                duration: reduceMotion ? 0 : 0.22,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="border-b border-border/60 px-6 py-4 pr-12">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge
                    variant="secondary"
                    className={cn(
                      'border-0 px-2 py-0.5 text-[11px] font-medium shadow-sm',
                      eventColorClass(event.kind, event.status),
                    )}
                  >
                    {eventKindLabel(event.kind)}
                  </Badge>
                  {paid ? (
                    <Badge variant="outline" className="text-[11px]">
                      Paid
                    </Badge>
                  ) : null}
                  {prebill ? (
                    <Badge
                      variant="outline"
                      className="border-amber-500/40 text-[11px] text-amber-800 dark:text-amber-200"
                    >
                      Prebill
                    </Badge>
                  ) : null}
                  {event.isPast && !paid && !prebill ? (
                    <Badge variant="outline" className="text-[11px]">
                      Past due
                    </Badge>
                  ) : null}
                </div>
                <DialogTitle className="text-[15px] font-semibold tracking-tight">
                  {event.title}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  {section?.title ?? event.sectionId}
                  {event.recordId ? ` · #${event.recordId}` : ''}
                </DialogDescription>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-1">
                <DetailRow
                  label="Date"
                  delay={0.04}
                  reduceMotion={reduceMotion}
                >
                  {formatEventDate(event.dateKey)}
                </DetailRow>
                {event.amountLabel ? (
                  <DetailRow
                    label="Amount"
                    delay={0.08}
                    reduceMotion={reduceMotion}
                  >
                    {event.amountLabel}
                  </DetailRow>
                ) : null}
                {event.status ? (
                  <DetailRow
                    label="Status"
                    delay={0.12}
                    reduceMotion={reduceMotion}
                  >
                    <span className="capitalize">{event.status}</span>
                  </DetailRow>
                ) : null}
                {event.services && event.services.length > 0 ? (
                  <DetailRow
                    label={
                      event.services.length === 1 ? 'Service' : 'Services'
                    }
                    delay={0.16}
                    reduceMotion={reduceMotion}
                  >
                    <ul className="list-none space-y-1.5 text-right">
                      {event.services.map((service) => (
                        <li
                          key={`${service.sectionId ?? 'x'}-${service.recordId ?? service.name}`}
                          className="font-medium"
                        >
                          {service.sectionId && service.recordId ? (
                            <EntityRecordLink
                              sectionId={service.sectionId}
                              recordId={service.recordId}
                              className="text-primary hover:underline"
                              onClick={() => onOpenChange(false)}
                            >
                              {service.name}
                            </EntityRecordLink>
                          ) : (
                            <span>{service.name}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </DetailRow>
                ) : null}
              </div>

              <DialogFooter className="border-t border-border/60 bg-muted/20 px-6 py-3 sm:justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  className="h-8 px-3 text-[13px]"
                  onClick={() => onOpenChange(false)}
                >
                  Close
                </Button>
                {section ? (
                  <Button asChild variant="outline" size="sm" className="h-8">
                    <Link
                      {...entityRecordRoute(section.id, event.recordId)}
                      onClick={() => onOpenChange(false)}
                    >
                      <IconExternalLink className="size-3.5" />
                      Open record
                    </Link>
                  </Button>
                ) : null}
              </DialogFooter>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  )
}