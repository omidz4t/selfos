import { cn } from '@/lib/utils'

const LINODE_GREEN = '#00b050'

export function LinodeBrandIcon({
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
      aria-label="Linode"
      role="img"
    >
      <rect x="2" y="4" width="20" height="16" rx="3" fill={LINODE_GREEN} />
      <rect x="5" y="8" width="5" height="2.5" rx="0.5" fill="white" opacity="0.95" />
      <rect x="5" y="12" width="8" height="2.5" rx="0.5" fill="white" opacity="0.75" />
      <rect x="5" y="16" width="6" height="2" rx="0.5" fill="white" opacity="0.55" />
    </svg>
  )
}

export const linodeBrandColor = LINODE_GREEN