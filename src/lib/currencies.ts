import type { AppLocale } from '@/types/finance'

export interface CurrencyOption {
  code: string
  /** i18n key under `currencies.*` */
  nameKey: string
  /** Symbol shown next to amounts, so the app never shows a bare code like "RUB" */
  symbol: string
}

/** Shared currency list used by onboarding + settings */
export const CURRENCIES: CurrencyOption[] = [
  { code: 'TJS', nameKey: 'tjs', symbol: 'с.' },
  { code: 'RUB', nameKey: 'rub', symbol: '₽' },
  { code: 'USD', nameKey: 'usd', symbol: '$' },
  { code: 'EUR', nameKey: 'eur', symbol: '€' },
  { code: 'UZS', nameKey: 'uzs', symbol: 'soʻm' },
  { code: 'KGS', nameKey: 'kgs', symbol: 'сом' },
  { code: 'KZT', nameKey: 'kzt', symbol: '₸' },
  { code: 'AFN', nameKey: 'afn', symbol: 'Af' },
  { code: 'CNY', nameKey: 'cny', symbol: 'CN¥' },
  { code: 'TRY', nameKey: 'try', symbol: '₺' },
  { code: 'AZN', nameKey: 'azn', symbol: '₼' },
  { code: 'GEL', nameKey: 'gel', symbol: '₾' },
  { code: 'AMD', nameKey: 'amd', symbol: '֏' },
  { code: 'BYN', nameKey: 'byn', symbol: 'Br' },
  { code: 'UAH', nameKey: 'uah', symbol: '₴' },
  { code: 'GBP', nameKey: 'gbp', symbol: '£' },
  { code: 'CHF', nameKey: 'chf', symbol: 'Fr' },
  { code: 'PLN', nameKey: 'pln', symbol: 'zł' },
  { code: 'CZK', nameKey: 'czk', symbol: 'Kč' },
  { code: 'HUF', nameKey: 'huf', symbol: 'Ft' },
  { code: 'RON', nameKey: 'ron', symbol: 'lei' },
  { code: 'SEK', nameKey: 'sek', symbol: 'kr' },
  { code: 'NOK', nameKey: 'nok', symbol: 'kr' },
  { code: 'DKK', nameKey: 'dkk', symbol: 'kr' },
  { code: 'JPY', nameKey: 'jpy', symbol: '¥' },
  { code: 'KRW', nameKey: 'krw', symbol: '₩' },
  { code: 'INR', nameKey: 'inr', symbol: '₹' },
  { code: 'PKR', nameKey: 'pkr', symbol: 'Rs' },
  { code: 'BDT', nameKey: 'bdt', symbol: '৳' },
  { code: 'MYR', nameKey: 'myr', symbol: 'RM' },
  { code: 'IDR', nameKey: 'idr', symbol: 'Rp' },
  { code: 'THB', nameKey: 'thb', symbol: '฿' },
  { code: 'VND', nameKey: 'vnd', symbol: '₫' },
  { code: 'PHP', nameKey: 'php', symbol: '₱' },
  { code: 'SGD', nameKey: 'sgd', symbol: 'S$' },
  { code: 'HKD', nameKey: 'hkd', symbol: 'HK$' },
  { code: 'AED', nameKey: 'aed', symbol: 'Dh' },
  { code: 'SAR', nameKey: 'sar', symbol: 'SR' },
  { code: 'ILS', nameKey: 'ils', symbol: '₪' },
  { code: 'EGP', nameKey: 'egp', symbol: 'E£' },
  { code: 'NGN', nameKey: 'ngn', symbol: '₦' },
  { code: 'ZAR', nameKey: 'zar', symbol: 'R' },
  { code: 'CAD', nameKey: 'cad', symbol: 'C$' },
  { code: 'AUD', nameKey: 'aud', symbol: 'A$' },
  { code: 'NZD', nameKey: 'nzd', symbol: 'NZ$' },
  { code: 'MXN', nameKey: 'mxn', symbol: 'MX$' },
  { code: 'BRL', nameKey: 'brl', symbol: 'R$' },
]

/** Symbol for a currency in the list above, or undefined for any other code. */
export function listedCurrencySymbol(code: string): string | undefined {
  return CURRENCIES.find((c) => c.code === code)?.symbol
}

export function defaultCurrencyForLocale(locale: AppLocale): string {
  if (locale === 'ru') return 'RUB'
  if (locale === 'tj') return 'TJS'
  return 'USD'
}
