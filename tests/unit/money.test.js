// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { formatMoney, toCents, toDecimal } from '../../src/lib/money.js'

describe('toCents', () => {
  it('reads a decimal amount with a dot or a comma, without floating point', () => {
    expect(toCents('5500')).toBe(550000)
    expect(toCents('0.1')).toBe(10)
    expect(toCents('19,99')).toBe(1999)
    expect(toCents(' 1234.56 ')).toBe(123456)
  })

  it('is null for what is not an amount', () => {
    for (const v of ['', '1.234', '-1', 'abc', null, undefined, '1.2.3']) expect(toCents(v)).toBeNull()
  })
})

describe('formatMoney', () => {
  it('formats cents in the currency and the language', () => {
    expect(formatMoney(550000, 'USD', 'en-US')).toBe('$5,500.00')
    expect(formatMoney(1999, 'BRL', 'pt-BR')).toBe('R$\u00a019,99')
  })
})

describe('toDecimal', () => {
  it('gives the server two decimal places', () => {
    expect(toDecimal('5500')).toBe('5500.00')
    expect(toDecimal('5500,5')).toBe('5500.50')
    expect(toDecimal('x')).toBeNull()
  })
})
