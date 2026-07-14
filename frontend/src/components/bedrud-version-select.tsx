import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { IconDownload, IconLoader2 } from '@tabler/icons-react'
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
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  fetchBedrudReleases,
  type BedrudRelease,
} from '@/lib/deployment-api'
import { cn } from '@/lib/utils'

/** Compact one-line label for triggers / review summaries. */
export function formatBedrudReleaseLabel(release: BedrudRelease): string {
  const title =
    release.name && release.name !== release.tag
      ? release.name
      : release.tag
  const parts = [release.prerelease ? `${title} · pre` : title]
  const when = formatReleasePublishedAt(release.published_at, { style: 'short' })
  if (when) {
    parts.push(when)
  }
  parts.push(formatDownloadCount(release.download_count ?? 0))
  return parts.join(' · ')
}

export function formatDownloadCount(count: number): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0
  if (safe === 1) {
    return '1 download'
  }
  if (safe >= 1000) {
    const compact = new Intl.NumberFormat(undefined, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(safe)
    return `${compact} downloads`
  }
  return `${safe} downloads`
}

export function formatReleasePublishedAt(
  publishedAt: string | null | undefined,
  options?: { style?: 'short' | 'long' },
): string | null {
  if (!publishedAt) {
    return null
  }
  const date = new Date(publishedAt)
  if (Number.isNaN(date.getTime())) {
    return null
  }

  const style = options?.style ?? 'long'
  const now = Date.now()
  const diffMs = date.getTime() - now
  const absMs = Math.abs(diffMs)
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  const week = 7 * day
  const month = 30 * day
  const year = 365 * day

  const rtf = new Intl.RelativeTimeFormat(undefined, {
    numeric: 'auto',
    style: style === 'short' ? 'narrow' : 'long',
  })

  let relative: string
  if (absMs < minute) {
    relative = rtf.format(Math.round(diffMs / 1000), 'second')
  } else if (absMs < hour) {
    relative = rtf.format(Math.round(diffMs / minute), 'minute')
  } else if (absMs < day) {
    relative = rtf.format(Math.round(diffMs / hour), 'hour')
  } else if (absMs < week) {
    relative = rtf.format(Math.round(diffMs / day), 'day')
  } else if (absMs < month) {
    relative = rtf.format(Math.round(diffMs / week), 'week')
  } else if (absMs < year) {
    relative = rtf.format(Math.round(diffMs / month), 'month')
  } else {
    relative = rtf.format(Math.round(diffMs / year), 'year')
  }

  if (style === 'short') {
    return relative
  }

  const absolute = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)

  return `${relative} · ${absolute}`
}

function releaseSearchKeywords(release: BedrudRelease): string[] {
  return [
    release.tag,
    release.name,
    release.prerelease ? 'pre prerelease' : 'stable',
    formatDownloadCount(release.download_count ?? 0),
    formatReleasePublishedAt(release.published_at, { style: 'short' }) ?? '',
  ]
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

type BedrudVersionSelectProps = {
  value: string
  onValueChange: (tag: string) => void
  /** When true, auto-select the newest release if none is chosen. Default true. */
  autoSelectLatest?: boolean
  id?: string
  className?: string
  /** Applied to the popover panel (e.g. z-index in dialogs). */
  contentClassName?: string
  disabled?: boolean
}

export function BedrudVersionSelect({
  value,
  onValueChange,
  autoSelectLatest = true,
  id = 'bedrud-version',
  className,
  contentClassName,
  disabled,
}: BedrudVersionSelectProps) {
  const [open, setOpen] = React.useState(false)

  const releasesQuery = useQuery({
    queryKey: ['bedrud-releases'],
    queryFn: fetchBedrudReleases,
    staleTime: 60_000,
  })

  // Backend already filters to all-in-one server tarballs; keep a client-side
  // guard so desktop/web-only or incomplete assets never appear.
  const releases = (releasesQuery.data?.releases ?? []).filter(
    (release) => release.has_amd64 || release.has_arm64,
  )

  React.useEffect(() => {
    if (!autoSelectLatest || value || releases.length === 0) {
      return
    }
    // Prefer amd64 when available (typical Linode/x86 deploy targets).
    const preferred =
      releases.find((release) => release.has_amd64) ?? releases[0]
    onValueChange(preferred.tag)
  }, [autoSelectLatest, onValueChange, releases, value])

  const selected = releases.find((release) => release.tag === value) ?? null
  const selectedStillValid = !value || selected != null
  const selectedMeta =
    selected != null
      ? [
          formatReleasePublishedAt(selected.published_at, { style: 'short' }),
          formatDownloadCount(selected.download_count ?? 0),
        ]
          .filter(Boolean)
          .join(' · ')
      : null

  if (releasesQuery.isLoading) {
    return (
      <div className={cn('grid gap-1', className)}>
        <Label htmlFor={id}>Bedrud version</Label>
        <div className="flex h-8 items-center gap-2 rounded-md border px-2.5 text-xs text-muted-foreground">
          <IconLoader2 className="size-3.5 animate-spin" />
          Loading releases…
        </div>
      </div>
    )
  }

  if (releasesQuery.isError) {
    return (
      <div className={cn('grid gap-1', className)}>
        <Label htmlFor={id}>Bedrud version</Label>
        <div className="flex h-8 items-center rounded-md border border-destructive/30 px-2.5 text-xs text-destructive">
          Could not load GitHub releases
        </div>
      </div>
    )
  }

  if (releases.length === 0) {
    return (
      <div className={cn('grid gap-1', className)}>
        <Label htmlFor={id}>Bedrud version</Label>
        <div className="rounded-md border border-dashed px-2.5 py-1.5 text-xs text-muted-foreground">
          No Bedrud server releases found on GitHub.
        </div>
      </div>
    )
  }

  return (
    <div className={cn('grid gap-1', className)}>
      <Label htmlFor={id}>Bedrud version</Label>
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
              'h-auto min-h-8 w-full justify-between gap-2 px-2.5 py-1.5 text-xs font-normal shadow-xs',
              !selectedStillValid || !value
                ? 'text-muted-foreground'
                : undefined,
            )}
          >
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate">
                {selected
                  ? selected.name && selected.name !== selected.tag
                    ? selected.name
                    : selected.tag
                  : value
                    ? value
                    : 'Select version…'}
                {selected?.prerelease ? (
                  <span className="text-muted-foreground"> · pre</span>
                ) : null}
              </span>
              {selectedMeta ? (
                <span className="block truncate text-[10px] text-muted-foreground">
                  {selectedMeta}
                </span>
              ) : null}
            </span>
            <ChevronsUpDownIcon className="size-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className={cn(
            'z-[250] w-[var(--radix-popover-trigger-width)] overflow-hidden border bg-popover p-0 shadow-lg',
            contentClassName,
          )}
          align="start"
          sideOffset={4}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onWheel={stopScrollPropagation}
          onTouchMove={stopScrollPropagation}
        >
          <Command shouldFilter>
            <CommandInput
              placeholder="Search version…"
              className="h-8 text-xs"
            />
            <CommandList
              className="max-h-[min(14rem,36vh)] overscroll-y-contain"
              onWheel={handleListWheel}
              onTouchMove={stopScrollPropagation}
            >
              <CommandEmpty className="py-4 text-xs">
                No version found.
              </CommandEmpty>
              <CommandGroup>
                {releases.map((release) => {
                  const published = formatReleasePublishedAt(
                    release.published_at,
                    { style: 'long' },
                  )
                  const downloads = formatDownloadCount(
                    release.download_count ?? 0,
                  )

                  return (
                    <CommandItem
                      key={release.tag}
                      value={release.tag}
                      keywords={releaseSearchKeywords(release)}
                      className="items-start gap-1.5 px-2 py-1.5 text-xs"
                      onSelect={() => {
                        onValueChange(release.tag)
                        setOpen(false)
                      }}
                    >
                      <CheckIcon
                        className={cn(
                          'mt-0.5 size-3.5 shrink-0',
                          value === release.tag ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate font-medium">
                            {release.name && release.name !== release.tag
                              ? release.name
                              : release.tag}
                          </span>
                          {release.prerelease ? (
                            <span className="shrink-0 rounded bg-muted px-1 py-px text-[10px] font-medium text-muted-foreground">
                              pre
                            </span>
                          ) : null}
                        </span>
                        {release.name && release.name !== release.tag ? (
                          <span className="block truncate font-mono text-[10px] text-muted-foreground">
                            {release.tag}
                          </span>
                        ) : null}
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
                          {published ? (
                            <span title={release.published_at ?? undefined}>
                              {published}
                            </span>
                          ) : (
                            <span>Unknown date</span>
                          )}
                          <span className="inline-flex items-center gap-0.5">
                            <IconDownload className="size-3 opacity-70" />
                            {downloads}
                          </span>
                        </span>
                      </div>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <p className="text-[11px] leading-snug text-muted-foreground">
        themadorg/bedrud · all-in-one server tarballs only (`bedrud_linux_*.tar.xz`) ·
        newest first
      </p>
    </div>
  )
}

/** Hook for parent forms that need loading/error state (e.g. deploy validation). */
export function useBedrudReleases(enabled = true) {
  return useQuery({
    queryKey: ['bedrud-releases'],
    queryFn: fetchBedrudReleases,
    enabled,
    staleTime: 60_000,
  })
}
