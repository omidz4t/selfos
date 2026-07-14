import type { CSSProperties } from 'react'

import {
  DEFAULT_PROJECT_COLOR,
  normalizeProjectColor,
} from '@/lib/project-colors'

export function projectColor(
  record: Record<string, unknown> | null | undefined,
): string {
  if (!record) {
    return DEFAULT_PROJECT_COLOR
  }

  return normalizeProjectColor(String(record.color ?? ''))
}

export function projectWatermarkStyle(
  record: Record<string, unknown> | null | undefined,
  hover = false,
): CSSProperties {
  return {
    color: projectColor(record),
    opacity: hover ? 0.18 : 0.12,
  }
}

export function projectIconStyle(
  record: Record<string, unknown> | null | undefined,
): CSSProperties {
  return {
    color: projectColor(record),
  }
}