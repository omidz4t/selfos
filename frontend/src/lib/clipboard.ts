import { notify } from '@/lib/notifications'

export async function copyText(label: string, value: string) {
  try {
    await navigator.clipboard.writeText(value)
    notify.success(`${label} copied`)
  } catch {
    notify.error(`Failed to copy ${label.toLowerCase()}`)
  }
}