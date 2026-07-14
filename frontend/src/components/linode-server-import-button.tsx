import * as React from 'react'
import { IconPlus } from '@tabler/icons-react'

import { LinodeAccountWizard } from '@/components/linode-account-wizard'
import { Button } from '@/components/ui/button'

type LinodeServerImportButtonProps = {
  accountId: string
  accountLabel?: string
  onImported?: () => void
  variant?: 'inline' | 'outline'
}

export function LinodeServerImportButton({
  accountId,
  accountLabel,
  onImported,
  variant = 'inline',
}: LinodeServerImportButtonProps) {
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
        aria-label="Import servers from Linode"
        title="Import servers from Linode"
      >
        <IconPlus className={variant === 'inline' ? 'size-3.5' : 'size-4'} />
        {variant === 'outline' ? 'Import existing' : null}
      </Button>
      <LinodeAccountWizard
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