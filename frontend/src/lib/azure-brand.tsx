import { cn } from '@/lib/utils'

export const azureBrandColor = '#0078D4'

export function AzureBrandIcon({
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
      aria-label="Microsoft Azure"
      role="img"
    >
      <path
        fill={azureBrandColor}
        d="M5.5 20.5L2 4.5h7.2l1.8 9.2 4.5-9.2H22l-3.5 16H5.5z"
        opacity="0.85"
      />
      <path
        fill={azureBrandColor}
        d="M11 4.5h11l-4 7.5-3.2-1.8L11 4.5z"
      />
    </svg>
  )
}