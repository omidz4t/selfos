import type { ReactNode } from 'react'
import { toast, type ExternalToast } from 'sonner'

type ToastPromiseInput<T> = Parameters<typeof toast.promise<T>>[0]
type ToastPromiseOptions<T> = NonNullable<
  Parameters<typeof toast.promise<T>>[1]
>

export type NotificationType =
  | 'success'
  | 'error'
  | 'info'
  | 'warning'
  | 'loading'
  | 'default'

export type AppNotification = {
  id: string
  type: NotificationType
  title: string
  description?: string
  createdAt: number
  read: boolean
}

type NotificationListener = () => void

const MAX_NOTIFICATIONS = 100

function toText(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value)
  }
  return undefined
}

function createId() {
  return crypto.randomUUID()
}

class NotificationService {
  private notifications: AppNotification[] = []
  private listeners = new Set<NotificationListener>()

  subscribe(listener: NotificationListener) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getNotifications() {
    return this.notifications
  }

  getUnreadCount() {
    return this.notifications.filter((item) => !item.read).length
  }

  private emit() {
    for (const listener of this.listeners) {
      listener()
    }
  }

  private add(
    type: NotificationType,
    title: string,
    options?: ExternalToast,
  ): string {
    const id = createId()
    const notification: AppNotification = {
      id,
      type,
      title,
      description: toText(options?.description),
      createdAt: Date.now(),
      read: false,
    }

    this.notifications = [notification, ...this.notifications].slice(
      0,
      MAX_NOTIFICATIONS,
    )
    this.emit()
    return id
  }

  private showToast(
    type: NotificationType,
    title: Parameters<typeof toast.success>[0],
    options?: ExternalToast,
  ) {
    switch (type) {
      case 'success':
        return toast.success(title, options)
      case 'error':
        return toast.error(title, options)
      case 'info':
        return toast.info(title, options)
      case 'warning':
        return toast.warning(title, options)
      case 'loading':
        return toast.loading(title, options)
      default:
        return toast.message(title, options)
    }
  }

  success(title: Parameters<typeof toast.success>[0], options?: ExternalToast) {
    const text = toText(title)
    if (text) {
      this.add('success', text, options)
    }
    return this.showToast('success', title, options)
  }

  error(title: Parameters<typeof toast.error>[0], options?: ExternalToast) {
    const text = toText(title)
    if (text) {
      this.add('error', text, options)
    }
    return this.showToast('error', title, options)
  }

  info(title: Parameters<typeof toast.info>[0], options?: ExternalToast) {
    const text = toText(title)
    if (text) {
      this.add('info', text, options)
    }
    return this.showToast('info', title, options)
  }

  warning(title: Parameters<typeof toast.warning>[0], options?: ExternalToast) {
    const text = toText(title)
    if (text) {
      this.add('warning', text, options)
    }
    return this.showToast('warning', title, options)
  }

  message(title: Parameters<typeof toast.message>[0], options?: ExternalToast) {
    const text = toText(title)
    if (text) {
      this.add('default', text, options)
    }
    return this.showToast('default', title, options)
  }

  loading(title: Parameters<typeof toast.loading>[0], options?: ExternalToast) {
    const text = toText(title)
    if (text) {
      this.add('loading', text, options)
    }
    return this.showToast('loading', title, options)
  }

  promise<T>(promise: ToastPromiseInput<T>, options: ToastPromiseOptions<T>) {
    const loadingText = toText(options.loading) ?? 'Loading…'
    const loadingId = this.add('loading', loadingText)

    return toast.promise(promise, {
      ...options,
      success: (data) => {
        const result =
          typeof options.success === 'function'
            ? options.success(data)
            : options.success
        const text = toText(
          typeof result === 'object' && result && 'message' in result
            ? (result as { message: unknown }).message
            : result,
        )
        this.remove(loadingId)
        if (text) {
          this.add('success', text)
        }
        return result as ReactNode
      },
      error: (error) => {
        const result =
          typeof options.error === 'function'
            ? options.error(error)
            : options.error
        const text = toText(
          typeof result === 'object' && result && 'message' in result
            ? (result as { message: unknown }).message
            : result,
        )
        this.remove(loadingId)
        if (text) {
          this.add('error', text ?? 'Error')
        }
        return result as ReactNode
      },
    })
  }

  dismiss(id?: string | number) {
    toast.dismiss(id)
  }

  markAsRead(id: string) {
    this.notifications = this.notifications.map((item) =>
      item.id === id ? { ...item, read: true } : item,
    )
    this.emit()
  }

  markAllAsRead() {
    if (this.notifications.every((item) => item.read)) {
      return
    }
    this.notifications = this.notifications.map((item) => ({
      ...item,
      read: true,
    }))
    this.emit()
  }

  remove(id: string) {
    const next = this.notifications.filter((item) => item.id !== id)
    if (next.length === this.notifications.length) {
      return
    }
    this.notifications = next
    this.emit()
  }

  clear() {
    if (this.notifications.length === 0) {
      return
    }
    this.notifications = []
    this.emit()
  }
}

export const notify = new NotificationService()