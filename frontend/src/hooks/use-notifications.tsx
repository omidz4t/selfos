import * as React from 'react'

import { NotificationsSheet } from '@/components/notifications-sheet'
import {
  notify,
  type AppNotification,
} from '@/lib/notifications'

type NotificationContextValue = {
  notifications: AppNotification[]
  unreadCount: number
  sheetOpen: boolean
  setSheetOpen: React.Dispatch<React.SetStateAction<boolean>>
  markAsRead: (id: string) => void
  markAllAsRead: () => void
  clearAll: () => void
}

const NotificationContext =
  React.createContext<NotificationContextValue | null>(null)

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [sheetOpen, setSheetOpen] = React.useState(false)
  const [notifications, setNotifications] = React.useState(() =>
    notify.getNotifications(),
  )
  const [unreadCount, setUnreadCount] = React.useState(() =>
    notify.getUnreadCount(),
  )

  React.useEffect(() => {
    return notify.subscribe(() => {
      setNotifications([...notify.getNotifications()])
      setUnreadCount(notify.getUnreadCount())
    })
  }, [])

  const markAsRead = React.useCallback((id: string) => {
    notify.markAsRead(id)
  }, [])

  const markAllAsRead = React.useCallback(() => {
    notify.markAllAsRead()
  }, [])

  const clearAll = React.useCallback(() => {
    notify.clear()
  }, [])

  const value = React.useMemo(
    () => ({
      notifications,
      unreadCount,
      sheetOpen,
      setSheetOpen,
      markAsRead,
      markAllAsRead,
      clearAll,
    }),
    [
      notifications,
      unreadCount,
      sheetOpen,
      markAsRead,
      markAllAsRead,
      clearAll,
    ],
  )

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <NotificationsSheet />
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const context = React.useContext(NotificationContext)
  if (!context) {
    throw new Error(
      'useNotifications must be used within NotificationProvider',
    )
  }
  return context
}