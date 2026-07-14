import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react'

import { useNotifications } from '@/hooks/use-notifications'
import { type AppNotification, type NotificationType } from '@/lib/notifications'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

function formatRelativeTime(timestamp: number) {
  const seconds = Math.round((timestamp - Date.now()) / 1000)
  const ranges: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
    ['second', 1],
  ]

  const formatter = new Intl.RelativeTimeFormat(undefined, {
    numeric: 'auto',
  })

  for (const [unit, secondsInUnit] of ranges) {
    const delta = Math.trunc(seconds / secondsInUnit)
    if (Math.abs(delta) >= 1 || unit === 'second') {
      return formatter.format(delta, unit)
    }
  }

  return 'just now'
}

function NotificationIcon({ type }: { type: NotificationType }) {
  switch (type) {
    case 'success':
      return (
        <CircleCheckIcon className="size-3.5 shrink-0 text-green-600 dark:text-green-500" />
      )
    case 'error':
      return <OctagonXIcon className="size-3.5 shrink-0 text-destructive" />
    case 'warning':
      return (
        <TriangleAlertIcon className="size-3.5 shrink-0 text-amber-600 dark:text-amber-500" />
      )
    case 'loading':
      return (
        <Loader2Icon className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
      )
    case 'info':
      return <InfoIcon className="size-3.5 shrink-0 text-muted-foreground" />
    default:
      return <InfoIcon className="size-3.5 shrink-0 text-muted-foreground" />
  }
}

function NotificationItem({
  notification,
  onRead,
}: {
  notification: AppNotification
  onRead: (id: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onRead(notification.id)}
      className={cn(
        'flex w-full gap-3 rounded-md px-3 py-2.5 text-left transition-colors hover:bg-muted/60',
        !notification.read && 'bg-muted/30',
      )}
    >
      <NotificationIcon type={notification.type} />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'text-sm leading-snug',
            notification.read
              ? 'text-muted-foreground'
              : 'font-medium text-foreground',
          )}
        >
          {notification.title}
        </p>
        {notification.description ? (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {notification.description}
          </p>
        ) : null}
        <p className="mt-1 text-[11px] text-muted-foreground/80">
          {formatRelativeTime(notification.createdAt)}
        </p>
      </div>
      {!notification.read ? (
        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" />
      ) : null}
    </button>
  )
}

export function NotificationsSheet() {
  const {
    notifications,
    sheetOpen,
    setSheetOpen,
    markAsRead,
    markAllAsRead,
    clearAll,
  } = useNotifications()

  return (
    <Sheet
      open={sheetOpen}
      onOpenChange={(open) => {
        setSheetOpen(open)
        if (open) {
          markAllAsRead()
        }
      }}
    >
      <SheetContent side="left" className="w-full gap-0 p-0 sm:max-w-sm">
        <SheetHeader className="border-b border-border/60 px-4 py-4">
          <div className="flex items-start justify-between gap-3 pr-8">
            <div>
              <SheetTitle className="text-base">Notifications</SheetTitle>
              <SheetDescription className="text-xs">
                Recent activity across the app
              </SheetDescription>
            </div>
            {notifications.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 shrink-0 px-2 text-xs text-muted-foreground"
                onClick={clearAll}
              >
                Clear all
              </Button>
            ) : null}
          </div>
        </SheetHeader>

        {notifications.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6 py-12 text-center">
            <p className="text-sm text-muted-foreground">No notifications yet</p>
          </div>
        ) : (
          <ScrollArea className="flex-1">
            <div className="flex flex-col gap-0.5 p-2">
              {notifications.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onRead={markAsRead}
                />
              ))}
            </div>
          </ScrollArea>
        )}
      </SheetContent>
    </Sheet>
  )
}