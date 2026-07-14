import { Badge } from '@/components/ui/badge'
import { ArvanBrandIcon, arvanBrandColor } from '@/lib/arvan-brand'
import { entityIdFrom } from '@/lib/entity-id'
import { cn } from '@/lib/utils'

export type ArvanAccountPickCardProps = {
  account: Record<string, unknown>
  selected: boolean
  onSelect: () => void
}

export function ArvanAccountPickCard({
  account,
  selected,
  onSelect,
}: ArvanAccountPickCardProps) {
  const email = String(account.account_email ?? account.id ?? 'Arvan account')
  const name = String(account.account_name ?? '').trim()
  const balance = String(account.account_balance_display ?? '').trim()
  const isActive = Boolean(account.is_active)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'group relative flex min-h-[7.5em] w-full flex-col overflow-hidden rounded-[1.25em] border bg-card px-[1.25em] py-[1em] text-left shadow-xs transition-all',
        'hover:border-[#00A3A3]/35 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
        selected
          ? 'border-[#00A3A3]/60 ring-2 ring-[#00A3A3]/20'
          : 'border-border/80',
      )}
    >
      <div className="relative z-10 flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div
            className="inline-flex min-w-0 items-center gap-1.5 rounded-full border px-2 py-0.5"
            style={{
              borderColor: `${arvanBrandColor}40`,
              backgroundColor: `${arvanBrandColor}18`,
              color: arvanBrandColor,
            }}
          >
            <ArvanBrandIcon size="sm" />
            <span className="truncate text-[10px] font-medium">Arvan</span>
          </div>
          <Badge
            variant={isActive ? 'default' : 'secondary'}
            className="h-5 shrink-0 px-1.5 text-[10px]"
            style={
              isActive ? { backgroundColor: `${arvanBrandColor}e6` } : undefined
            }
          >
            {isActive ? 'Active' : 'Inactive'}
          </Badge>
        </div>

        <div className="min-w-0">
          <p className="truncate text-[0.9em] font-medium tracking-tight">
            {name || email}
          </p>
          <p className="truncate text-[0.72em] text-muted-foreground">
            {email}
            {balance ? ` · ${balance}` : ''}
          </p>
        </div>
      </div>
    </button>
  )
}

export type ArvanAccountPickListProps = {
  accounts: Record<string, unknown>[]
  selectedId: string
  onSelect: (accountId: string, account: Record<string, unknown>) => void
  isLoading?: boolean
  emptyMessage?: string
  className?: string
}

export function ArvanAccountPickList({
  accounts,
  selectedId,
  onSelect,
  isLoading = false,
  emptyMessage = 'No Arvan accounts yet.',
  className,
}: ArvanAccountPickListProps) {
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
            <ArvanAccountPickCard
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