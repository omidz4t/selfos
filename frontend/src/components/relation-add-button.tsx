import * as React from 'react'
import { IconPlus } from '@tabler/icons-react'

import type { Section } from '@/sections'
import { AddModal } from '@/components/add-modal'
import { Button } from '@/components/ui/button'

type RelationAddButtonProps = {
  section: Section
  onCreated: (record: Record<string, unknown>) => void
  initialValues?: Record<string, string | number | boolean>
  variant?: 'field' | 'inline' | 'outline'
  nested?: boolean
}

export function RelationAddButton({
  section,
  onCreated,
  initialValues,
  variant = 'field',
  nested = true,
}: RelationAddButtonProps) {
  const [open, setOpen] = React.useState(false)

  return (
    <>
      <Button
        type="button"
        variant={variant === 'inline' ? 'ghost' : 'outline'}
        size="icon"
        className={
          variant === 'inline'
            ? 'size-6 shrink-0 text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            : variant === 'outline'
              ? 'size-9 shrink-0'
              : 'size-9 shrink-0 border-emerald-600/40 text-emerald-600 hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/40'
        }
        onClick={() => setOpen(true)}
        aria-label={`Add ${section.title}`}
        title={`Add ${section.title}`}
      >
        <IconPlus className={variant === 'inline' ? 'size-3.5' : 'size-4'} />
      </Button>
      <AddModal
        section={section}
        open={open}
        onOpenChange={setOpen}
        nested={nested}
        initialValues={initialValues}
        onCreated={onCreated}
      />
    </>
  )
}