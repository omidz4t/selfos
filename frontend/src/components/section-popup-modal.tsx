import * as React from 'react'
import { IconExternalLink } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'

import { SectionChangelist } from '@/components/section-changelist'
import { useSectionPopup } from '@/hooks/use-section-popup'
import { sectionRoute } from '@/lib/section-route'
import { findSection } from '@/sections'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'

export function SectionPopupModal() {
  const { sectionId, closeSection } = useSectionPopup()
  const [addOpen, setAddOpen] = React.useState(false)
  const section = sectionId ? findSection(sectionId) : undefined
  const open = Boolean(section)

  React.useEffect(() => {
    setAddOpen(false)
  }, [sectionId])

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeSection()
        }
      }}
    >
      <DialogContent
        overlayClassName="bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px]"
        className="flex h-[70vh] w-[70vw] max-h-[70vh] max-w-[1000px] flex-col gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.3)] sm:max-w-[1000px] dark:border-white/[0.08]"
        showCloseButton
      >
        {section ? (
          <>
            <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3 pr-12">
              <div className="min-w-0">
                <DialogTitle className="text-[15px] font-semibold tracking-tight">
                  {section.title}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Preview · Alt+click any section link to open like this
                </DialogDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="h-8 shrink-0">
                <Link
                  {...sectionRoute(section.id)}
                  onClick={() => closeSection()}
                >
                  <IconExternalLink className="size-3.5" />
                  Open page
                </Link>
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <SectionChangelist
                key={section.id}
                section={section}
                addOpen={addOpen}
                onAddOpenChange={setAddOpen}
              />
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}