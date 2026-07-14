/** Day-of-month helpers for payout schedules (1st … 31st). */

export function dayOfMonthOrdinal(day: number): string {
  if (!Number.isFinite(day) || day < 1 || day > 31) {
    return String(day)
  }
  const mod10 = day % 10
  const mod100 = day % 100
  let suffix = 'th'
  if (mod10 === 1 && mod100 !== 11) suffix = 'st'
  else if (mod10 === 2 && mod100 !== 12) suffix = 'nd'
  else if (mod10 === 3 && mod100 !== 13) suffix = 'rd'
  return `${day}${suffix}`
}

export function paymentDaySelectOptions(): { value: string; label: string }[] {
  return Array.from({ length: 31 }, (_, i) => {
    const day = i + 1
    return { value: String(day), label: dayOfMonthOrdinal(day) }
  })
}

/** Live hint next to a day number, e.g. 6 → "6th of each period". */
export function paymentDayHint(raw: string | number | boolean | undefined): string {
  const text = String(raw ?? '').trim()
  if (!text) {
    return 'Day of month (1st–31st)'
  }
  const day = Number(text)
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    return 'Use 1–31'
  }
  return `${dayOfMonthOrdinal(day)} of each period`
}
