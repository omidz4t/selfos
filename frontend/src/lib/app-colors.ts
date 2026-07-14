import type { CSSProperties } from 'react'

/** Shared pastel palette — Tailwind 300 hues, aligned with shadcn neutral UI. */
export const APP_PASTEL_COLORS = [
  '#fda4af', // rose-300
  '#f9a8d4', // pink-300
  '#f0abfc', // fuchsia-300
  '#d8b4fe', // purple-300
  '#c4b5fd', // violet-300
  '#a5b4fc', // indigo-300
  '#93c5fd', // blue-300
  '#7dd3fc', // sky-300
  '#67e8f9', // cyan-300
  '#5eead4', // teal-300
  '#6ee7b7', // emerald-300
  '#86efac', // green-300
  '#bef264', // lime-300
  '#fde047', // yellow-300
  '#fcd34d', // amber-300
  '#fdba74', // orange-300
  '#fca5a5', // red-300
  '#cbd5e1', // slate-300
  '#d4d4d8', // zinc-300
  '#d6d3d1', // stone-300
] as const

export const DEFAULT_APP_COLOR = APP_PASTEL_COLORS[17]

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

const PALETTE = new Set<string>(
  APP_PASTEL_COLORS.map((color) => color.toLowerCase()),
)

export function isAppPastelColor(color: string): boolean {
  return PALETTE.has(color.trim().toLowerCase())
}

export function normalizeAppColor(color: string | null | undefined): string {
  const trimmed = String(color ?? '').trim()
  if (!HEX_COLOR.test(trimmed)) {
    return DEFAULT_APP_COLOR
  }
  return trimmed
}

export function pastelAccentStyle(
  color: string | null | undefined,
): CSSProperties | undefined {
  const normalized = String(color ?? '').trim()
  if (!HEX_COLOR.test(normalized)) {
    return undefined
  }

  return {
    borderColor: normalized,
    backgroundColor: `${normalized}22`,
  }
}