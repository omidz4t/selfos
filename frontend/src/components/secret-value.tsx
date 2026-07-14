import * as React from 'react'
import { IconEye, IconEyeOff } from '@tabler/icons-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type SecretValueProps = {
  value: unknown
  className?: string
}

export function SecretValue({ value, className }: SecretValueProps) {
  const [revealed, setRevealed] = React.useState(false)

  if (value === null || value === undefined || value === '') {
    return (
      <span className={cn('font-medium text-muted-foreground', className)}>
        —
      </span>
    )
  }

  const text = String(value)

  return (
    <span className={cn('inline-flex min-w-0 items-start gap-2', className)}>
      <span
        className={cn(
          'min-w-0 break-all font-mono text-sm leading-snug font-medium',
          revealed ? 'text-foreground' : 'tracking-widest text-muted-foreground',
        )}
      >
        {revealed ? text : '••••••••'}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
        aria-label={revealed ? 'Hide secret' : 'Reveal secret'}
        onClick={() => setRevealed((current) => !current)}
      >
        {revealed ? (
          <IconEyeOff className="size-4" />
        ) : (
          <IconEye className="size-4" />
        )}
      </Button>
    </span>
  )
}