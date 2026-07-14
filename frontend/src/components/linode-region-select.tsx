import * as React from 'react'
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react'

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
  creatableLinodeRegions,
  type LinodeRegion,
} from '@/lib/linode-create-api'
import { cn } from '@/lib/utils'

function regionLabel(region: LinodeRegion): string {
  return region.label?.trim() || region.id
}

function countryFlagEmoji(code: string): string | null {
  const normalized = code.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(normalized)) {
    return null
  }
  const points = [...normalized].map(
    (char) => 0x1f1e6 + char.charCodeAt(0) - 65,
  )
  return String.fromCodePoint(...points)
}

function RegionCountryFlag({
  country,
  className,
}: {
  country: string
  className?: string
}) {
  const flag = countryFlagEmoji(country)
  if (!flag) {
    return null
  }
  return (
    <span className={cn('text-base leading-none', className)} aria-hidden>
      {flag}
    </span>
  )
}

function countryLabel(code: string): string {
  const normalized = code.trim().toUpperCase()
  if (!normalized) {
    return 'Other'
  }
  try {
    return (
      new Intl.DisplayNames(['en'], { type: 'region' }).of(normalized) ??
      normalized
    )
  } catch {
    return normalized
  }
}

function countryGroupHeading(code: string): string {
  const flag = countryFlagEmoji(code)
  const label = countryLabel(code)
  return flag ? `${flag} ${label}` : label
}

function groupRegions(regions: LinodeRegion[]) {
  const map = new Map<string, LinodeRegion[]>()
  for (const region of regions) {
    const country = region.country?.trim().toUpperCase() || 'OTHER'
    const list = map.get(country) ?? []
    list.push(region)
    map.set(country, list)
  }

  return [...map.entries()]
    .sort(([left], [right]) => countryLabel(left).localeCompare(countryLabel(right)))
    .map(([country, items]) => ({
      country,
      items: [...items].sort((left, right) =>
        regionLabel(left).localeCompare(regionLabel(right)),
      ),
    }))
}

function stopScrollPropagation(event: React.WheelEvent | React.TouchEvent) {
  event.stopPropagation()
}

function handleListWheel(event: React.WheelEvent<HTMLDivElement>) {
  event.stopPropagation()
  const list = event.currentTarget
  const delta = event.deltaY
  const atTop = list.scrollTop <= 0 && delta < 0
  const atBottom =
    list.scrollTop + list.clientHeight >= list.scrollHeight && delta > 0
  if (!atTop && !atBottom) {
    event.preventDefault()
    list.scrollTop += delta
  }
}

export type LinodeRegionSelectProps = {
  id?: string
  value: string
  onValueChange: (value: string) => void
  regions: LinodeRegion[]
  disabled?: boolean
  placeholder?: string
  className?: string
  onOpenChange?: (open: boolean) => void
}

export function LinodeRegionSelect({
  id,
  value,
  onValueChange,
  regions,
  disabled = false,
  placeholder = 'Select a region',
  className,
  onOpenChange,
}: LinodeRegionSelectProps) {
  const [open, setOpen] = React.useState(false)
  const availableRegions = React.useMemo(
    () => creatableLinodeRegions(regions),
    [regions],
  )
  const selected = availableRegions.find((region) => region.id === value)
  const groupedRegions = React.useMemo(
    () => groupRegions(availableRegions),
    [availableRegions],
  )

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    onOpenChange?.(nextOpen)
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'h-9 w-full justify-between gap-2 px-3 font-normal shadow-xs',
            !selected && 'text-muted-foreground',
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            {selected ? (
              <>
                <RegionCountryFlag
                  country={selected.country}
                  className="shrink-0"
                />
                <span className="truncate">{regionLabel(selected)}</span>
              </>
            ) : (
              placeholder
            )}
          </span>
          <ChevronsUpDownIcon className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="z-[250] w-[var(--radix-popover-trigger-width)] overflow-hidden border bg-popover p-0 shadow-lg"
        align="start"
        sideOffset={4}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onWheel={stopScrollPropagation}
        onTouchMove={stopScrollPropagation}
      >
        <Command shouldFilter>
          <CommandInput placeholder="Search regions…" />
          <CommandList
            className="max-h-[min(14rem,40vh)] overscroll-y-contain"
            onWheel={handleListWheel}
            onTouchMove={stopScrollPropagation}
          >
            <CommandEmpty>No region found.</CommandEmpty>
            {groupedRegions.map(({ country, items }) => (
              <CommandGroup key={country} heading={countryGroupHeading(country)}>
                {items.map((region) => (
                  <CommandItem
                    key={region.id}
                    value={region.id}
                    keywords={[
                      region.id,
                      region.label ?? '',
                      country,
                      countryLabel(country),
                    ]}
                    onSelect={() => {
                      onValueChange(region.id)
                      setOpen(false)
                    }}
                  >
                    <CheckIcon
                      className={cn(
                        'size-4 shrink-0',
                        value === region.id ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                    <RegionCountryFlag
                      country={region.country}
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-sm">
                        {regionLabel(region)}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {region.id}
                      </span>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}