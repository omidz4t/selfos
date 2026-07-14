export function formatActionType(value: unknown): string {
  const text = String(value ?? '').trim()
  if (!text) {
    return 'Activity'
  }

  return text
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}