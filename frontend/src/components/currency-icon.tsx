import * as React from 'react'

import {
  cryptoIconUrl,
  currencyIconColor,
  fiatMark,
  isFiatCurrency,
  normalizeCurrencyCode,
} from '@/lib/currency-icons'
import { cn } from '@/lib/utils'

type CurrencyIconProps = {
  code: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
  /** Show monogram fallback immediately (no remote fetch). */
  preferFallback?: boolean
}

const SIZE_CLASS = {
  xs: 'size-4 text-[9px]',
  sm: 'size-5 text-[10px]',
  md: 'size-6 text-[11px]',
  lg: 'size-8 text-xs',
} as const

/**
 * Crypto SVG logo (CDN) or fiat monogram chip for currency codes.
 */
export function CurrencyIcon({
  code,
  size = 'sm',
  className,
  preferFallback = false,
}: CurrencyIconProps) {
  const upper = normalizeCurrencyCode(code)
  const remote = preferFallback ? null : cryptoIconUrl(upper)
  const [failed, setFailed] = React.useState(false)
  const color = currencyIconColor(upper)
  const sizeClass = SIZE_CLASS[size]

  React.useEffect(() => {
    setFailed(false)
  }, [upper, remote])

  if (remote && !failed && !isFiatCurrency(upper)) {
    return (
      <img
        src={remote}
        alt=""
        width={32}
        height={32}
        loading="lazy"
        decoding="async"
        className={cn(
          'inline-block shrink-0 rounded-full bg-background object-contain',
          sizeClass,
          className,
        )}
        onError={() => setFailed(true)}
      />
    )
  }

  const mark = isFiatCurrency(upper) ? fiatMark(upper) : upper.slice(0, 1)

  return (
    <span
      aria-hidden
      title={upper}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-sm ring-1 ring-black/10 dark:ring-white/10',
        sizeClass,
        className,
      )}
      style={{ backgroundColor: color }}
    >
      {mark}
    </span>
  )
}
