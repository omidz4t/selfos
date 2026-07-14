import { IconExternalLink } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'

import type { TagAssignment } from '@/form-builder/tags'
import {
  formatCellValue,
  recordDetailKeys,
  recordTitle,
} from '@/form-builder/values'
import { isSensitiveField } from '@/lib/sensitive-fields'
import { SecretValue } from '@/components/secret-value'
import type { Section } from '@/sections'
import { TagCell } from '@/components/tag-cell'
import { entityIdFrom } from '@/lib/entity-id'
import { entityRecordRoute } from '@/lib/entity-record-route'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'

type RecordDetailModalProps = {
  section: Section
  record: Record<string, unknown> | null
  open: boolean
  onOpenChange: (open: boolean) => void
  assignments?: TagAssignment[]
  assignmentsLoading?: boolean
}

export function RecordDetailModal({
  section,
  record,
  open,
  onOpenChange,
  assignments = [],
  assignmentsLoading = false,
}: RecordDetailModalProps) {
  const recordId = record ? entityIdFrom(record.id) : null

  const fields = record ? recordDetailKeys(record) : []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px]"
        className="flex max-h-[min(90vh,720px)] flex-col gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.25)] sm:max-w-[640px] dark:border-white/[0.08]"
        showCloseButton
      >
        <div className="flex items-start justify-between gap-3 border-b border-border/60 px-6 py-4 pr-12">
          <div className="min-w-0">
            <DialogTitle className="text-[15px] font-semibold tracking-tight">
              {record ? recordTitle(record) : section.title}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {section.title}
              {recordId ? ` · #${recordId}` : ''}
            </DialogDescription>
          </div>
          {recordId ? (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="mt-0.5 h-8 shrink-0 px-2.5 text-[12px]"
            >
              <Link
                {...entityRecordRoute(section.id, recordId)}
                onClick={() => onOpenChange(false)}
              >
                <IconExternalLink className="size-3.5" />
                Open page
              </Link>
            </Button>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {record ? (
            <div className="space-y-4">
              <div className="space-y-2">
                {fields.map((key) => (
                  <div
                    key={key}
                    className="flex items-start justify-between gap-4 border-b border-border/40 py-2 text-sm last:border-0"
                  >
                    <span className="shrink-0 text-muted-foreground capitalize">
                      {key.replace(/_/g, ' ')}
                    </span>
                    <span className="max-w-[65%] text-right font-medium break-words">
                      {isSensitiveField(key) ? (
                        <SecretValue value={record[key]} className="ml-auto" />
                      ) : (
                        formatCellValue(key, record[key])
                      )}
                    </span>
                  </div>
                ))}
              </div>

              {section.taggableType && recordId ? (
                <div className="border-t pt-4">
                  <div className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Tags
                  </div>
                  <TagCell
                    taggableType={section.taggableType}
                    taggableId={recordId}
                    assignments={assignments}
                    assignmentsLoading={assignmentsLoading}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

      </DialogContent>
    </Dialog>
  )
}