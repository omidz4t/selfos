import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { IconSearch, IconTag } from '@tabler/icons-react'

import type { Tag } from '@/form-builder/tags'
import { RelationAddButton } from '@/components/relation-add-button'
import { pastelAccentStyle } from '@/lib/app-colors'
import { entityIdFrom } from '@/lib/entity-id'
import { findSection } from '@/sections'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

type TagPickerModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  tags: Tag[]
  assignedTagIds: Set<string>
  onSelect: (tagId: string) => void
  isPending?: boolean
  title?: string
  description?: string
}

export function TagPickerModal({
  open,
  onOpenChange,
  tags,
  assignedTagIds,
  onSelect,
  isPending = false,
  title = 'Add tag',
  description = 'Select a tag to assign to this record',
}: TagPickerModalProps) {
  const queryClient = useQueryClient()
  const [search, setSearch] = React.useState('')
  const tagsSection = findSection('tags')

  React.useEffect(() => {
    if (!open) {
      setSearch('')
    }
  }, [open])

  function handleTagCreated(record: Record<string, unknown>) {
    const tagId = entityIdFrom(record.id)
    queryClient.invalidateQueries({ queryKey: ['tags'] })
    queryClient.invalidateQueries({ queryKey: ['section-list', 'tags'] })
    if (!tagId) {
      return
    }
    onSelect(tagId)
    onOpenChange(false)
  }

  const availableTags = tags.filter((tag) => !assignedTagIds.has(tag.id))
  const filteredTags = availableTags.filter((tag) =>
    tag.name.toLowerCase().includes(search.trim().toLowerCase()),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px]"
        className="gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.25)] sm:max-w-md dark:border-white/[0.08]"
        showCloseButton
      >
        <div className="border-b border-border/60 px-5 py-4 pr-12">
          <DialogTitle className="text-[15px] font-semibold tracking-tight">
            {title}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {description}
          </DialogDescription>
        </div>

        <div className="space-y-3 px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <IconSearch className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tags…"
                className="pl-8"
                autoFocus
              />
            </div>
            {tagsSection ? (
              <RelationAddButton
                section={tagsSection}
                variant="outline"
                onCreated={handleTagCreated}
              />
            ) : null}
          </div>

          <div className="max-h-64 space-y-1 overflow-y-auto">
            {availableTags.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                All tags are already assigned.
              </p>
            ) : filteredTags.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No tags match your search.
              </p>
            ) : (
              filteredTags.map((tag) => (
                <Button
                  key={tag.id}
                  type="button"
                  variant="ghost"
                  disabled={isPending}
                  className="h-9 w-full justify-start gap-2 px-2"
                  onClick={() => {
                    onSelect(tag.id)
                    onOpenChange(false)
                  }}
                >
                  <IconTag className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{tag.name}</span>
                  {tag.color ? (
                    <span
                      aria-hidden
                      className="ml-auto size-4 shrink-0 rounded-full border"
                      style={pastelAccentStyle(tag.color)}
                    />
                  ) : null}
                </Button>
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}