import * as React from 'react'
import { IconChevronLeft } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type QuickCreateDialogHeaderProps = {
  title: string
  description: string
  onBack?: () => void
  backLabel?: string
  backDisabled?: boolean
  icon?: React.ReactNode
  footer?: React.ReactNode
}

export function QuickCreateDialogHeader({
  title,
  description,
  onBack,
  backLabel,
  backDisabled = false,
  icon,
  footer,
}: QuickCreateDialogHeaderProps) {
  return (
    <div
      className={cn(
        'space-y-[0.75em] border-b border-border/60 px-[1.5em] py-[1em] pr-[3em]',
      )}
    >
      <div className="flex items-center gap-[0.5em]">
        {onBack ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-[2em] shrink-0"
            onClick={onBack}
            disabled={backDisabled}
            aria-label={backLabel ? `Back to ${backLabel}` : 'Back'}
          >
            <IconChevronLeft className="size-[1.1em]" />
          </Button>
        ) : null}
        <div
          className={
            icon
              ? 'flex min-w-0 flex-1 items-center gap-[0.5em]'
              : 'min-w-0 flex-1'
          }
        >
          {icon}
          <div className="min-w-0">
            <h2 className="text-[0.95em] font-semibold tracking-tight">{title}</h2>
            <p className="text-[0.75em] text-muted-foreground">{description}</p>
          </div>
        </div>
      </div>
      {footer}
    </div>
  )
}