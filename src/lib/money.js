// SPDX-License-Identifier: AGPL-3.0-only
// Amounts are typed as decimals and kept as integer cents.

export function toCents(value) {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(String(value ?? '').trim())
  if (!match) return null
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

// "5500,5" → "5500.50", the form the server takes; null when not an amount.
export function toDecimal(value) {
  const cents = toCents(value)
  return cents === null ? null : `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
}

export function formatMoney(cents, currency, locale) {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100)
}
