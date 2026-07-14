import * as React from 'react'
import { IconPlus } from '@tabler/icons-react'

import { LinodeCreateServerWizard } from '@/components/linode-create-server-wizard-dialog'
import { Button } from '@/components/ui/button'
import { linodeBrandColor } from '@/lib/linode-brand'
import type { CreateLinodeInstanceResponse } from '@/lib/linode-create-api'

type LinodeCreateServerButtonProps = {
  accountId: string
  initialAccountLabel?: string
  onCreated?: (result: CreateLinodeInstanceResponse) => void
  variant?: 'inline' | 'outline'
}

export function LinodeCreateServerButton({
  accountId,
  initialAccountLabel,
  onCreated,
  variant = 'inline',
}: LinodeCreateServerButtonProps) {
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
            : 'gap-1.5 border-[#00b050]/35 hover:border-[#00b050]/50 hover:bg-[#00b050]/10'
        }
        style={variant === 'outline' ? { color: linodeBrandColor } : undefined}
        onClick={() => setOpen(true)}
        aria-label="Create new Linode server"
        title="Create new Linode server"
      >
        <IconPlus className={variant === 'inline' ? 'size-3.5' : 'size-4'} />
        {variant === 'outline' ? 'Create Linode' : null}
      </Button>
      <LinodeCreateServerWizard
        accountId={accountId}
        initialAccountLabel={initialAccountLabel}
        open={open}
        onOpenChange={setOpen}
        onCreated={onCreated}
      />
    </>
  )
}