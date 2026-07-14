export function isXtermInternalQuery(data: string): boolean {
  if (!data.startsWith('\x1b')) {
    return false
  }

  if (data.startsWith('\x1b]') && data.includes('?')) {
    return true
  }

  if (data.startsWith('\x1bP')) {
    return true
  }

  return /^\x1b\[[0-9;?]*[c$y%]/.test(data)
}