import { cn } from '@/lib/utils'

const HETZNER_RED = '#d50c2d'

export function HetznerBrandIcon({
  className,
  size = 'sm',
}: {
  className?: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const dimension = size === 'lg' ? 32 : size === 'md' ? 16 : 12

  return (
    <svg
      viewBox="0 0 24 24"
      width={dimension}
      height={dimension}
      className={cn('shrink-0', className)}
      aria-label="Hetzner"
      role="img"
    >
      <rect x="2" y="4" width="20" height="16" rx="3" fill={HETZNER_RED} />
      <path
        d="M7 8h3.2l1.4 2.4L13 8H16l-3.2 5.2L16 18.5h-3.2l-1.5-2.6L10 18.5H7l3.2-5.3L7 8z"
        fill="white"
      />
    </svg>
  )
}

export const hetznerBrandColor = HETZNER_RED