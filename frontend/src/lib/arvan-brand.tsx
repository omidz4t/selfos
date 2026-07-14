import { cn } from '@/lib/utils'

export const arvanBrandColor = '#00A3A3'

export function ArvanBrandIcon({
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
      aria-label="Arvan Cloud"
      role="img"
    >
      <rect x="2" y="4" width="20" height="16" rx="3" fill={arvanBrandColor} />
      <path
        d="M7 16V8l4.5 5.5L16 8v8"
        fill="none"
        stroke="white"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}