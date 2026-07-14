import { Badge } from '@/components/ui/badge'
import { HetznerBrandIcon, hetznerBrandColor } from '@/lib/hetzner-brand'
import { entityIdFrom } from '@/lib/entity-id'
import { cn } from '@/lib/utils'

export type HetznerAccountPickCardProps = {
  account: Record<string, unknown>
  selected: boolean
  onSelect: () => void
}

export function HetznerAccountPickCard({
  account,
  selected,
  onSelect,
}: HetznerAccountPickCardProps) {
  const email = String(account.account_email ?? account.id ?? 'Hetzner account')
  const accountName = String(account.account_name ?? account.account_email ?? '').trim()
  const isActive = Boolean(account.is_active)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'group relative flex min-h-[7.5em] w-full flex-col overflow-hidden rounded-[1.25em] border bg-card px-[1.25em] py-[1em] text-left shadow-xs transition-all',
        'hover:border-[#d50c2d]/35 hover:shadow-sm',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
        selected
          ? 'border-[#d50c2d]/60 ring-2 ring-[#d50c2d]/20'
          : 'border-border/80',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-card via-card to-muted/50 transition-colors group-hover:to-[#d50c2d]/[0.06]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-[1.1em] -bottom-[1.1em] opacity-[0.12] transition-opacity group-hover:opacity-[0.2]"
      >
        <HetznerBrandIcon size="lg" />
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
              borderColor: `${hetznerBrandColor}40`,
              backgroundColor: `${hetznerBrandColor}18`,
              color: hetznerBrandColor,
            }}
          >
            <HetznerBrandIcon size="sm" />
            <span className="truncate text-[10px] font-medium">Hetzner</span>
          </div>
          <Badge
            variant={isActive ? 'default' : 'secondary'}
            className="h-5 shrink-0 px-1.5 text-[10px]"
            style={
              isActive ? { backgroundColor: `${hetznerBrandColor}e6` } : undefined
            }
          >
            {isActive ? 'Active' : 'Inactive'}
          </Badge>
        </div>

        <div className="min-w-0">
          <p className="truncate text-[0.9em] font-medium tracking-tight">
            {email}
          </p>
          {accountName ? (
            <p className="truncate text-[0.72em] text-muted-foreground">
              {accountName}
            </p>
          ) : null}
        </div>
      </div>
    </button>
  )
}

export type HetznerAccountPickListProps = {
  accounts: Record<string, unknown>[]
  selectedId: string
  onSelect: (accountId: string, account: Record<string, unknown>) => void
  isLoading?: boolean
  emptyMessage?: string
  className?: string
}

export function HetznerAccountPickList({
  accounts,
  selectedId,
  onSelect,
  isLoading = false,
  emptyMessage = 'No Hetzner accounts yet.',
  className,
}: HetznerAccountPickListProps) {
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
            <HetznerAccountPickCard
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