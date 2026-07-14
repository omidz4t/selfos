import { ApiError } from '@/lib/api'

export function formatApiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return stripApiErrorPrefix(error.message)
  }

  if (error instanceof Error && error.message.trim()) {
    return stripApiErrorPrefix(error.message)
  }

  return 'Request failed'
}

function stripApiErrorPrefix(message: string): string {
  return message
    .replace(/^bad request:\s*/i, '')
    .replace(/^not found:\s*/i, '')
    .replace(/^conflict:\s*/i, '')
    .trim()
}