import { IconBrandCloudflare } from '@tabler/icons-react'

import { cn } from '@/lib/utils'

export function isCloudflareDnsProvider(value: unknown): boolean {
  return String(value ?? '').trim().toLowerCase() === 'cloudflare'
}

export function CloudflareBrandIcon({
  className,
  size = 'sm',
}: {
  className?: string
  size?: 'sm' | 'md' | 'lg'
}) {
  return (
    <IconBrandCloudflare
      className={cn(
        'shrink-0 text-[#f38020]',
        size === 'lg' ? 'size-8' : size === 'md' ? 'size-4' : 'size-3',
        className,
      )}
      aria-label="Cloudflare"
    />
  )
}