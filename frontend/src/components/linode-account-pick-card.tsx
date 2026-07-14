import { Badge } from '@/components/ui/badge'
import { LinodeBrandIcon, linodeBrandColor } from '@/lib/linode-brand'
import { entityIdFrom } from '@/lib/entity-id'
import { cn } from '@/lib/utils'

export type LinodeAccountPickCardProps = {
  account: Record<string, unknown>
  selected: boolean
  onSelect: () => void
}

export function LinodeAccountPickCard({
  account,
  selected,
  onSelect,
}: LinodeAccountPickCardProps) {
  const email = String(account.account_email ?? account.id ?? 'Linode account')
  const username = String(account.account_username ?? '').trim()
  const isActive = Boolean(account.is_active)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'group relative flex min-h-[7.5em] w-full flex-col overflow-hidden rounded-[1.25em] border bg-card px-[1.25em] py-[1em] text-left shadow-xs transition-all',
        'hover:border-[#00b050]/35 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
        selected
          ? 'border-[#00b050]/60 ring-2 ring-[#00b050]/20'
          : 'border-border/80',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-[#00b050]/[0.06]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-[1.1em] -bottom-[1.1em] opacity-[0.12] transition-opacity group-hover:opacity-[0.2]"
      >
        <LinodeBrandIcon size="lg" />
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-card via-card/90 to-transparent"
      />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div
            className="inline-flex min-w-0 items-center gap-1.5 rounded-full border px-2 py-0.5"
            style={{
              borderColor: `${linodeBrandColor}40`,
              backgroundColor: `${linodeBrandColor}18`,
              color: linodeBrandColor,
            }}
          >
            <LinodeBrandIcon size="sm" />
            <span className="truncate text-[10px] font-medium">Linode</span>
          </div>
          <Badge
            variant={isActive ? 'default' : 'secondary'}
            className="h-5 shrink-0 px-1.5 text-[10px]"
            style={
              isActive ? { backgroundColor: `${linodeBrandColor}e6` } : undefined
            }
          >
            {isActive ? 'Active' : 'Inactive'}
          </Badge>
        </div>

        <div className="min-w-0">
          <p className="truncate text-[0.9em] font-medium tracking-tight">
            {email}
          </p>
          {username ? (
            <p className="truncate text-[0.72em] text-muted-foreground">
              @{username}
            </p>
          ) : null}
        </div>
      </div>
    </button>
  )
}

export type LinodeAccountPickListProps = {
  accounts: Record<string, unknown>[]
  selectedId: string
  onSelect: (accountId: string, account: Record<string, unknown>) => void
  isLoading?: boolean
  emptyMessage?: string
  className?: string
}

export function LinodeAccountPickList({
  accounts,
  selectedId,
  onSelect,
  isLoading = false,
  emptyMessage = 'No Linode accounts yet.',
  className,
}: LinodeAccountPickListProps) {
  if (isLoading) {
    return (
      <p className="text-[0.75em] text-muted-foreground">Loading accounts…</p>
    )
  }

  if (accounts.length === 0) {
    return (
      <p className="text-[0.72em] text-muted-foreground">{emptyMessage}</p>
    )
  }

  return (
    <div className={cn('max-h-[min(50vh,18em)] overflow-y-auto pr-1', className)}>
      <div className="flex flex-col gap-[0.75em]">
        {accounts.map((account) => {
          const id = entityIdFrom(account.id)
          if (!id) {
            return null
          }
          return (
            <LinodeAccountPickCard
              key={id}
              account={account}
              selected={selectedId === id}
              onSelect={() => onSelect(id, account)}
            />
          )
        })}
      </div>
    </div>
  )
}