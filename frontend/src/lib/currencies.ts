/** Common ISO 4217 codes used across SelfOS finance forms. */
export const COMMON_CURRENCIES = [
  { code: 'USD', label: 'US Dollar' },
  { code: 'EUR', label: 'Euro' },
  { code: 'GBP', label: 'British Pound' },
  { code: 'PLN', label: 'Polish Złoty' },
  { code: 'CHF', label: 'Swiss Franc' },
  { code: 'CAD', label: 'Canadian Dollar' },
  { code: 'AUD', label: 'Australian Dollar' },
  { code: 'JPY', label: 'Japanese Yen' },
  { code: 'CNY', label: 'Chinese Yuan' },
  { code: 'SEK', label: 'Swedish Krona' },
  { code: 'NOK', label: 'Norwegian Krone' },
  { code: 'DKK', label: 'Danish Krone' },
  { code: 'INR', label: 'Indian Rupee' },
  { code: 'BRL', label: 'Brazilian Real' },
  { code: 'TRY', label: 'Turkish Lira' },
  { code: 'AED', label: 'UAE Dirham' },
  { code: 'IRR', label: 'Iranian Rial' },
] as const

export const DEFAULT_CURRENCY = 'USD'

export function currencySelectOptions(): { value: string; label: string }[] {
  // Code in the trigger; full name in parentheses for the dropdown list.
  return COMMON_CURRENCIES.map(({ code, label }) => ({
    value: code,
    label: `${code} · ${label}`,
  }))
}

export function isCurrencyFieldName(name: string): boolean {
  return (
    name === 'currency' ||
    name === 'purchase_currency' ||
    name === 'renewal_currency' ||
    name === 'from_currency' ||
    name === 'to_currency'
  )
}
