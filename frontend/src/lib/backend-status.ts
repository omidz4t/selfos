import * as React from 'react'

let lastSuccessfulRequestAt: number | null = null
const listeners = new Set<() => void>()

let activeWebSocketCount = 0
const webSocketListeners = new Set<() => void>()

export function recordSuccessfulRequest(): void {
  lastSuccessfulRequestAt = Date.now()
  for (const listener of listeners) {
    listener()
  }
}

function getLastSuccessfulRequestAt(): number | null {
  return lastSuccessfulRequestAt
}

function subscribeLastSuccessfulRequest(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useLastSuccessfulRequestAt(): number | null {
  return React.useSyncExternalStore(
    subscribeLastSuccessfulRequest,
    getLastSuccessfulRequestAt,
    () => null,
  )
}

export function trackWebSocketOpened(): void {
  activeWebSocketCount += 1
  for (const listener of webSocketListeners) {
    listener()
  }
}

export function trackWebSocketClosed(): void {
  if (activeWebSocketCount === 0) {
    return
  }

  activeWebSocketCount -= 1
  for (const listener of webSocketListeners) {
    listener()
  }
}

function getActiveWebSocketCount(): number {
  return activeWebSocketCount
}

function subscribeActiveWebSocketCount(listener: () => void): () => void {
  webSocketListeners.add(listener)
  return () => webSocketListeners.delete(listener)
}

export function useActiveWebSocketCount(): number {
  return React.useSyncExternalStore(
    subscribeActiveWebSocketCount,
    getActiveWebSocketCount,
    () => 0,
  )
}

export function formatLastSuccessfulRequest(at: number | null): string {
  if (at === null) {
    return 'No successful requests yet'
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(new Date(at))
}