import * as React from 'react'
import { IconPlus } from '@tabler/icons-react'

import { HetznerCreateServerWizard } from '@/components/hetzner-create-server-wizard-dialog'
import { Button } from '@/components/ui/button'
import { hetznerBrandColor } from '@/lib/hetzner-brand'
import type { CreateHetznerServerResponse } from '@/lib/hetzner-create-api'

type HetznerCreateServerButtonProps = {
  accountId: string
  initialAccountLabel?: string
  onCreated?: (result: CreateHetznerServerResponse) => void
  variant?: 'inline' | 'outline'
}

export function HetznerCreateServerButton({
  accountId,
  initialAccountLabel,
  onCreated,
  variant = 'inline',
}: HetznerCreateServerButtonProps) {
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
            : 'gap-1.5 border-[#d50c2d]/35 hover:border-[#d50c2d]/50 hover:bg-[#d50c2d]/10'
        }
        style={variant === 'outline' ? { color: hetznerBrandColor } : undefined}
        onClick={() => setOpen(true)}
        aria-label="Create new Hetzner server"
        title="Create new Hetzner server"
      >
        <IconPlus className={variant === 'inline' ? 'size-3.5' : 'size-4'} />
        {variant === 'outline' ? 'Create Hetzner' : null}
      </Button>
      <HetznerCreateServerWizard
        accountId={accountId}
        initialAccountLabel={initialAccountLabel}
        open={open}
        onOpenChange={setOpen}
        onCreated={onCreated}
      />
    </>
  )
}