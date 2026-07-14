import { IconPig } from '@tabler/icons-react'

import { cn } from '@/lib/utils'

export const porkbunBrandColor = '#E91E8C'

export function isPorkbunDnsProvider(value: unknown): boolean {
  return String(value ?? '').trim().toLowerCase() === 'porkbun'
}

export function PorkbunBrandIcon({
  className,
  size = 'sm',
}: {
  className?: string
  size?: 'sm' | 'md' | 'lg'
}) {
  return (
    <IconPig
      className={cn(
        'shrink-0 text-[#E91E8C]',
        size === 'lg' ? 'size-8' : size === 'md' ? 'size-4' : 'size-3',
        className,
      )}
      aria-label="Porkbun"
    />
  )
}