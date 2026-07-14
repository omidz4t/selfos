import type * as React from 'react'

import { SshTerminalTabs } from '@/components/ssh-terminal-tabs'
import { cn } from '@/lib/utils'

type SshTerminalLayoutProps = {
  activeSessionId: string | null
  children: React.ReactNode
  className?: string
  contentClassName?: string
}

export function SshTerminalLayout({
  activeSessionId,
  children,
  className,
  contentClassName,
}: SshTerminalLayoutProps) {
  return (
    <div
      className={cn(
        'flex h-full min-h-0 flex-1 flex-col overflow-hidden',
        className,
      )}
    >
      <SshTerminalTabs activeSessionId={activeSessionId} />
      <div
        className={cn(
          'min-h-0 flex-1',
          contentClassName ?? 'overflow-hidden',
        )}
      >
        {children}
      </div>
    </div>
  )
}