import { IconExternalLink } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'

import { EntityDetailView } from '@/components/entity-detail-view'
import { useEntityRecordPopup } from '@/hooks/use-entity-record-popup'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { findSection } from '@/sections'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'

export function EntityRecordPopupModal() {
  const { target, closeRecord } = useEntityRecordPopup()
  const section = target ? findSection(target.sectionId) : undefined
  const open = Boolean(target && section)

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeRecord()
        }
      }}
    >
      <DialogContent
        overlayClassName="bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px]"
        className="flex h-[75vh] w-[75vw] max-h-[75vh] max-w-[960px] flex-col gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.3)] sm:max-w-[960px] dark:border-white/[0.08]"
        showCloseButton
      >
        {target && section ? (
          <>
            <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3 pr-12">
              <div className="min-w-0">
                <DialogTitle className="text-[15px] font-semibold tracking-tight">
                  {section.title}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Preview · Alt+click a relation to open like this
                </DialogDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="h-8 shrink-0">
                <Link
                  {...entityRecordRoute(section.id, target.recordId)}
                  onClick={() => closeRecord()}
                >
                  <IconExternalLink className="size-3.5" />
                  Open page
                </Link>
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <EntityDetailView
                key={`${section.id}:${target.recordId}`}
                section={section}
                recordId={target.recordId}
              />
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}