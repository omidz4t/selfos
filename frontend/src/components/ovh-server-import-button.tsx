import * as React from 'react'
import { IconPlus } from '@tabler/icons-react'

import { OvhAccountWizard } from '@/components/ovh-account-wizard'
import { Button } from '@/components/ui/button'

type OVHServerImportButtonProps = {
  accountId: string
  accountLabel?: string
  onImported?: () => void
  variant?: 'inline' | 'outline'
}

export function OVHServerImportButton({
  accountId,
  accountLabel,
  onImported,
  variant = 'inline',
}: OVHServerImportButtonProps) {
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
        aria-label="Import servers from OVH"
        title="Import servers from OVH"
      >
        <IconPlus className={variant === 'inline' ? 'size-3.5' : 'size-4'} />
        {variant === 'outline' ? 'Import existing' : null}
      </Button>
      <OvhAccountWizard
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