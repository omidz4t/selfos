import { cn } from '@/lib/utils'

export const ovhBrandColor = '#123F6D'

export function OvhBrandIcon({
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
      aria-label="OVHcloud"
      role="img"
    >
      <rect x="2" y="4" width="20" height="16" rx="3" fill={ovhBrandColor} />
      <text
        x="12"
        y="15"
        textAnchor="middle"
        fill="white"
        fontSize="7"
        fontWeight="700"
        fontFamily="system-ui, sans-serif"
      >
        OVH
      </text>
    </svg>
  )
}