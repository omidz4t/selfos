export type FormattedMetadata = {
  formatted: string
  isJson: boolean
  keyCount: number
}

export type ServerActivityMetadata = {
  command?: string
  output?: string
  summary: Record<string, unknown>
}

export function parseServerActivityMetadata(
  raw: unknown,
): ServerActivityMetadata | null {
  const text = String(raw ?? '').trim()
  if (!text) {
    return null
  }

  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null
    }

    const command =
      typeof parsed.command === 'string' ? parsed.command.trim() : undefined
    const output =
      typeof parsed.output === 'string' ? parsed.output.trim() : undefined

    const summary = { ...parsed }
    delete summary.command
    delete summary.output

    return {
      command: command || undefined,
      output: output || undefined,
      summary,
    }
  } catch {
    return null
  }
}

export function formatMetadata(raw: unknown): FormattedMetadata {
  const text = String(raw ?? '').trim()
  if (!text) {
    return { formatted: '', isJson: false, keyCount: 0 }
  }

  try {
    const parsed = JSON.parse(text) as unknown
    const formatted = JSON.stringify(parsed, null, 2)
    const keyCount =
      parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
        ? Object.keys(parsed as Record<string, unknown>).length
        : Array.isArray(parsed)
          ? parsed.length
          : 0

    return { formatted, isJson: true, keyCount }
  } catch {
    return { formatted: text, isJson: false, keyCount: 0 }
  }
}