import { listedCurrencySymbol } from './currencies'

export type CurrencyPosition = 'before' | 'after'

/**
 * The app's own symbol for every listed currency (₽, ₸, ₴, с. …), because Intl
 * often gives a bare code like "RUB" in English. Other codes use Intl's
 * narrow symbol, and the code only when Intl has no symbol at all.
 */
function resolveSymbol(currency: string, intlSymbol: string): string {
  return listedCurrencySymbol(currency) ?? narrowSymbol(currency) ?? intlSymbol
}

function narrowSymbol(currency: string): string | undefined {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
      .formatToParts(0)
      .find((p) => p.type === 'currency')?.value
  } catch {
    return undefined
  }
}

/** Format minor units (cents) as currency string */
export function formatMoney(
  minorUnits: number,
  currency = 'USD',
  locale = typeof navigator !== 'undefined' ? navigator.language : 'en',
  position: CurrencyPosition = 'before',
  hideCents = false,
): string {
  const value = hideCents ? Math.round(minorUnits / 100) : minorUnits / 100
  const negative = value < 0
  const abs = Math.abs(value)
  try {
    const parts = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: hideCents ? 0 : 2,
      maximumFractionDigits: hideCents ? 0 : 2,
    }).formatToParts(abs)

    const symbol = resolveSymbol(
      currency,
      parts.find((p) => p.type === 'currency')?.value ?? currency,
    )
    const number = parts
      .filter((p) => p.type !== 'currency' && p.type !== 'literal' && p.type !== 'minusSign')
      .map((p) => p.value)
      .join('')

    const body =
      position === 'after'
        ? `${number} ${symbol}`
        : symbol.endsWith('.')
          ? `${symbol} ${number}`
          : `${symbol}${number}`
    return negative ? `−${body}` : body
  } catch {
    const symbol = resolveSymbol(currency, currency)
    const fallback = hideCents ? abs.toFixed(0) : abs.toFixed(2)
    const body =
      position === 'after'
        ? `${fallback} ${symbol}`
        : symbol.endsWith('.')
          ? `${symbol} ${fallback}`
          : `${symbol}${fallback}`
    return negative ? `−${body}` : body
  }
}

export function getCurrencySymbol(
  currency = 'USD',
  locale = typeof navigator !== 'undefined' ? navigator.language : 'en',
): string {
  const listed = listedCurrencySymbol(currency)
  if (listed) return listed
  try {
    const intl =
      new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
      })
        .formatToParts(0)
        .find((p) => p.type === 'currency')?.value ?? currency
    return resolveSymbol(currency, intl)
  } catch {
    return currency
  }
}

/**
 * Parse a decimal money string, number, or simple +/− expression
 * (e.g. "13+24+50") into minor units.
 */
export function parseMoneyToMinor(input: string | number | null | undefined): number {
  if (input == null || input === '') return 0
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0
    return Math.round(input * 100)
  }
  return evaluateAmountExpression(String(input))
}

/** True when the amount field is a running calculation, not a single number. */
export function amountHasExpression(input: string): boolean {
  const expr = input.replace(/[−–—]/g, '-').replace(/\s/g, '')
  return /[+]/.test(expr) || /[0-9.,]-/.test(expr)
}

function normalizeNumberToken(tok: string): string {
  if (tok.includes(',') && tok.includes('.')) {
    return tok.lastIndexOf(',') > tok.lastIndexOf('.')
      ? tok.replace(/\./g, '').replace(',', '.')
      : tok.replace(/,/g, '')
  }
  if (tok.includes(',')) {
    if (/^\d{1,3}(,\d{3})+$/.test(tok)) return tok.replace(/,/g, '')
    const last = tok.lastIndexOf(',')
    return tok.slice(0, last).replace(/,/g, '') + '.' + tok.slice(last + 1)
  }
  if (tok.indexOf('.') !== tok.lastIndexOf('.')) {
    if (/^\d{1,3}(\.\d{3})+$/.test(tok)) return tok.replace(/\./g, '')
    const last = tok.lastIndexOf('.')
    return tok.slice(0, last).replace(/\./g, '') + '.' + tok.slice(last + 1)
  }
  return tok
}

/** True when the text is not blank and holds only what an amount may: digits, separators, +, − and currency signs. */
export function isAmountText(input: string): boolean {
  return /^[\d.,+\-−–—$€£₽¥\s]*$/.test(input) && input.trim() !== ''
}

export function evaluateAmountExpression(input: string): number {
  // "3x15" is not 3 + 15: refuse rather than guess.
  if (!isAmountText(input)) return 0
  const expr = input
    .trim()
    .replace(/[−–—]/g, '-')
    .replace(/\s/g, '')
  if (!expr || expr === '-' || expr === '+' || expr === '.' || expr === ',') return 0

  const tokens = expr.match(/(\d[\d.,]*|[.,]\d+|[+-])/g)
  if (!tokens) return 0

  let total = 0
  let sign = 1
  let hasNumber = false
  let expectingNumber = true

  for (const tok of tokens) {
    if (tok === '+' || tok === '-') {
      if (expectingNumber) {
        if (tok === '-') sign *= -1
        continue
      }
      sign = tok === '-' ? -1 : 1
      expectingNumber = true
      continue
    }
    const n = Number.parseFloat(normalizeNumberToken(tok))
    if (!Number.isFinite(n)) continue
    total += sign * n
    hasNumber = true
    expectingNumber = false
    sign = 1
  }

  if (!hasNumber) return 0
  return Math.round(total * 100)
}

