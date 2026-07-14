const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const LOWER = 'abcdefghijkmnopqrstuvwxyz'
const DIGITS = '23456789'
const SYMBOLS = '!@#$%^&*-_+='

function pickChar(pool: string): string {
  const index = crypto.getRandomValues(new Uint32Array(1))[0]! % pool.length
  return pool.charAt(index)
}

function shuffle<T>(items: T[]): T[] {
  const next = [...items]
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = crypto.getRandomValues(new Uint32Array(1))[0]! % (index + 1)
    ;[next[index], next[swapIndex]] = [next[swapIndex]!, next[index]!]
  }
  return next
}

export function generateSecurePassword(length = 20): string {
  const normalizedLength = Math.max(12, length)
  const all = `${UPPER}${LOWER}${DIGITS}${SYMBOLS}`
  const required = [
    pickChar(UPPER),
    pickChar(LOWER),
    pickChar(DIGITS),
    pickChar(SYMBOLS),
  ]
  const rest = Array.from({ length: normalizedLength - required.length }, () =>
    pickChar(all),
  )

  return shuffle([...required, ...rest]).join('')
}