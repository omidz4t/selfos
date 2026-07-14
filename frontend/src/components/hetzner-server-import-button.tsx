import * as React from 'react'
import { IconPlus } from '@tabler/icons-react'

import { HetznerAccountWizard } from '@/components/hetzner-account-wizard'
import { Button } from '@/components/ui/button'

type HetznerServerImportButtonProps = {
  accountId: string
  accountLabel?: string
  onImported?: () => void
  variant?: 'inline' | 'outline'
}

export function HetznerServerImportButton({
  accountId,
  accountLabel,
  onImported,
  variant = 'inline',
}: HetznerServerImportButtonProps) {
  const [open, setOpen] = React.useState(false)

  return (
    <>
      <Button
        type="button"
        variant={variant === 'inline' ? 'ghost' : 'outline'}
        size={variant === 'inline' ? 'icon' : 'sm'}
        className={
          variant === 'inline'
            ? 'size-6 shrink-0 text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            : 'gap-1.5'
        }
        onClick={() => setOpen(true)}
        aria-label="Import servers from Hetzner"
        title="Import servers from Hetzner"
      >
        <IconPlus className={variant === 'inline' ? 'size-3.5' : 'size-4'} />
        {variant === 'outline' ? 'Import existing' : null}
      </Button>
      <HetznerAccountWizard
        variant="servers"
        initialAccountId={accountId}
        initialAccountLabel={accountLabel}
        open={open}
        onOpenChange={setOpen}
        onImported={onImported}
      />
    </>
  )
}