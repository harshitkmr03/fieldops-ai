const CURRENCY_STORAGE_KEY = 'fieldops_currency'

export const CURRENCIES = {
  INR: { code: 'INR', symbol: '₹', label: 'INR (₹)', rateFromInr: 1 },
  USD: { code: 'USD', symbol: '$', label: 'USD ($)', rateFromInr: 1 / 84 },
  EUR: { code: 'EUR', symbol: '€', label: 'EUR (€)', rateFromInr: 1 / 91 },
  GBP: { code: 'GBP', symbol: '£', label: 'GBP (£)', rateFromInr: 1 / 106 },
}

export function getStoredCurrency() {
  try {
    const code = localStorage.getItem(CURRENCY_STORAGE_KEY)
    return code && CURRENCIES[code] ? code : 'INR'
  } catch {
    return 'INR'
  }
}

export function saveStoredCurrency(code) {
  if (!CURRENCIES[code]) return 'INR'
  try {
    localStorage.setItem(CURRENCY_STORAGE_KEY, code)
  } catch {
    // Ignore storage quota errors
  }
  return code
}

export function convertFromInr(amountInInr, currencyCode = 'INR') {
  const num = Number(amountInInr)
  const meta = CURRENCIES[currencyCode] || CURRENCIES.INR
  if (!Number.isFinite(num)) return 0
  return num * (meta.rateFromInr || 1)
}

export function formatMoney(amountInInr, currencyCode = 'INR') {
  const meta = CURRENCIES[currencyCode] || CURRENCIES.INR
  const converted = convertFromInr(amountInInr, currencyCode)
  if (!Number.isFinite(converted)) return `${meta.symbol}0`
  if (meta.code === 'INR') {
    const rounded = Math.round(converted * 100) / 100
    const formatted = Number.isInteger(rounded) ? rounded.toLocaleString() : rounded.toFixed(2)
    return `${meta.symbol}${formatted}`
  }
  return `${meta.symbol}${converted.toFixed(2)}`
}
