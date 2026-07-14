import { isSshAreaPath } from '@/lib/page-transition-key'
import { cn } from '@/lib/utils'

type PageTransitionProps = {
  pathname: string
  transitionKey: string
  children: React.ReactNode
  className?: string
}

export function PageTransition({
  pathname,
  transitionKey,
  children,
  className,
}: PageTransitionProps) {
  return (
    <div
      key={transitionKey}
      className={cn(
        'flex min-h-0 min-w-0 flex-1 flex-col',
        !isSshAreaPath(pathname) && 'page-enter',
        className,
      )}
    >
      {children}
    </div>
  )
}