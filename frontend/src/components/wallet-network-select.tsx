import * as React from 'react'
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react'

import { CurrencyIcon } from '@/components/currency-icon'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  findWalletNetwork,
  networkIconCode,
  networkLabel,
  WALLET_NETWORKS,
  type WalletNetworkOption,
} from '@/lib/wallet-api'
import { cn } from '@/lib/utils'

type WalletNetworkSelectProps = {
  id?: string
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  /** Networks to list (defaults to all supported wallet networks). */
  options?: readonly WalletNetworkOption[]
}

function stopScrollPropagation(event: React.WheelEvent | React.TouchEvent) {
  event.stopPropagation()
}

function handleListWheel(event: React.WheelEvent<HTMLDivElement>) {
  event.stopPropagation()
  const list = event.currentTarget
  const delta = event.deltaY
  if (delta === 0) {
    return
  }
  list.scrollTop += delta
}

export function WalletNetworkSelect({
  id,
  value,
  onValueChange,
  placeholder = 'Select network…',
  disabled,
  className,
  options = WALLET_NETWORKS,
}: WalletNetworkSelectProps) {
  const [open, setOpen] = React.useState(false)
  const selected = findWalletNetwork(value) ?? options.find((item) => item.value === value)

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'h-9 w-full min-w-0 max-w-full justify-between gap-2 px-3 font-normal shadow-xs',
            !selected && !value && 'text-muted-foreground',
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            {value ? (
              <>
                <CurrencyIcon
                  code={selected?.iconCode ?? networkIconCode(value)}
                  size="sm"
                  className="shrink-0"
                />
                <span className="truncate">
                  {selected?.label ?? networkLabel(value)}
                </span>
              </>
            ) : (
              placeholder
            )}
          </span>
          <ChevronsUpDownIcon className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="z-[250] w-[min(22rem,calc(100vw-2rem))] min-w-[min(22rem,calc(100vw-2rem))] overflow-hidden border bg-popover p-0 shadow-lg"
        align="start"
        sideOffset={4}
        collisionPadding={12}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onWheel={stopScrollPropagation}
        onTouchMove={stopScrollPropagation}
      >
        <Command shouldFilter>
          <CommandInput placeholder="Search networks…" />
          <CommandList
            className="max-h-[min(20rem,50vh)] overscroll-y-contain"
            onWheel={handleListWheel}
            onTouchMove={stopScrollPropagation}
          >
            <CommandEmpty>No network found.</CommandEmpty>
            <CommandGroup>
              {options.map((network) => {
                const selected = value === network.value
                return (
                  <CommandItem
                    key={network.value}
                    value={network.value}
                    keywords={[
                      network.label,
                      network.value,
                      network.iconCode,
                      ...(network.keywords ?? []),
                    ]}
                    onSelect={() => {
                      onValueChange(network.value)
                      setOpen(false)
                    }}
                    className="gap-2 px-2 py-1.5"
                  >
                    <CurrencyIcon
                      code={network.iconCode}
                      size="md"
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block text-sm font-medium leading-tight">
                        {network.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {network.value}
                        {network.iconCode ? ` · ${network.iconCode}` : ''}
                      </span>
                    </div>
                    {selected ? (
                      <CheckIcon className="size-4 shrink-0 text-primary" />
                    ) : null}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
