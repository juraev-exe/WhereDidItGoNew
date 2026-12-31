/**
 * Pure-logic checks for the money and date helpers.
 *   npx tsx scripts/unit-check.mjs
 */
import {
  formatMoney,
  parseMoneyToMinor,
  evaluateAmountExpression,
  amountHasExpression,
  getCurrencySymbol,
} from '../src/lib/money.ts'
import { CURRENCIES } from '../src/lib/currencies.ts'
import {
  setCycleStartDay,
  monthKey,
  monthRange,
  isInMonth,
  daysInMonthKey,
  dateInMonth,
  previousMonthKey,
  parseLocalDay,
  clampDayOfMonth,
} from '../src/lib/dates.ts'
import {
  budgetProgress,
  computeExecutiveKpis,
  computeBudgetRunway,
  detailedSpendByCategoryInRange,
  isEssentialCategory,
  rangeForPeriod,
  spendSeries,
  transactionsForCategoryInRange,
} from '../src/services/stats.ts'
import { generateAnalyticsReportCsv } from '../src/services/export.ts'
import { parseBankNotification, matchCategory } from '../src/services/smsParser.ts'
import {
  encryptBackup,
  decryptBackup,
  parseEncryptedBackupEnvelope,
} from '../src/services/crypto.ts'
import { computeWrappedData } from '../src/services/wrapped.ts'
import {
  parseReceiptText,
  parseRawAmountToMinor,
  extractReceiptDate,
  extractMerchantName,
} from '../src/services/receiptParser.ts'
import { parseDeepLink, extractAuthCodeFromDeepLink } from '../src/services/native/deepLinks.ts'
import { buildWidgetStorageEntries } from '../src/services/native/widget.ts'
import {
  validateSplits,
  flattenTransactionSplits,
  resolveUpdatedSplits,
  isCategoryInUse,
} from '../src/services/splits.ts'
import {
  mergeMetaRowsForReplace,
  mergeRecurringPreservingProgress,
} from '../src/services/backup.ts'
import {
  diffTimestampedRows,
  diffUntimestampedRows,
} from '../src/services/supabaseSync.ts'
import {
  getFriendlyBiometryName,
  BiometryType,
  checkBiometricsAvailable,
} from '../src/services/native/biometrics.ts'

let failures = 0

function eq(label, actual, expected) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  const ok = a === e
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${ok ? '' : `  → ${a}, expected ${e}`}`)
}

console.log('\n— money —')
eq('USD before', formatMoney(123456, 'USD', 'en-US', 'before', false), '$1,234.56')
eq('USD negative', formatMoney(-123456, 'USD', 'en-US', 'before', false), '−$1,234.56')
eq('USD after', formatMoney(123456, 'USD', 'en-US', 'after', false), '1,234.56 $')
eq('TJS custom symbol', formatMoney(123456, 'TJS', 'en-US', 'before', false), 'с. 1,234.56')
eq('hide cents rounds', formatMoney(123456, 'USD', 'en-US', 'before', true), '$1,235')
eq('RUB shows the ruble sign, not the code', formatMoney(123456, 'RUB', 'en-US', 'before', false), '₽1,234.56')
eq('KZT symbol in English', getCurrencySymbol('KZT', 'en-US'), '₸')
eq('UAH symbol in Russian', getCurrencySymbol('UAH', 'ru-RU'), '₴')
eq('unlisted code falls back to a narrow symbol', getCurrencySymbol('ARS', 'en-US'), '$')
eq('every listed currency has a symbol, not its code',
  CURRENCIES.filter((c) => !c.symbol || c.symbol === c.code).map((c) => c.code).join(','), '')
eq('no currency is listed twice', new Set(CURRENCIES.map((c) => c.code)).size, CURRENCIES.length)
eq('no right-to-left symbol (it would jump behind the digits)',
  CURRENCIES.filter((c) => /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(c.symbol)).map((c) => c.code).join(','), '')
eq('decimal point', parseMoneyToMinor('12.34'), 1234)
eq('decimal comma', parseMoneyToMinor('12,34'), 1234)
eq('running sum', parseMoneyToMinor('13+24+50'), 8700)
eq('subtraction', parseMoneyToMinor('100-25'), 7500)
eq('empty', parseMoneyToMinor(''), 0)
eq('garbage', parseMoneyToMinor('abc'), 0)
eq('leading minus', evaluateAmountExpression('-5'), -500)
eq('detects expression', amountHasExpression('13+24'), true)
eq('plain number is not an expression', amountHasExpression('13.5'), false)

console.log('\n— calendar month (start = 1) —')
setCycleStartDay(1)
eq('Aug range', monthRange('2026-08'), { start: '2026-08-01', end: '2026-08-31' })
eq('key for Aug 26', monthKey(new Date(2026, 7, 26)), '2026-08')
eq('Aug 31 is in Aug', isInMonth('2026-08-31', '2026-08'), true)
eq('Sep 1 is not in Aug', isInMonth('2026-09-01', '2026-08'), false)
eq('Feb length', daysInMonthKey('2026-02'), 28)
eq('recurring day 5', dateInMonth('2026-08', 5), '2026-08-05')
eq('recurring day clamps to month end', dateInMonth('2026-02', 31), '2026-02-28')

console.log('\n— custom cycle (start = 15) —')
setCycleStartDay(15)
eq('Aug cycle', monthRange('2026-08'), { start: '2026-08-15', end: '2026-09-14' })
eq('Aug 14 belongs to Jul', monthKey(new Date(2026, 7, 14)), '2026-07')
eq('Aug 15 belongs to Aug', monthKey(new Date(2026, 7, 15)), '2026-08')
eq('Sep 14 in Aug cycle', isInMonth('2026-09-14', '2026-08'), true)
eq('Sep 15 not in Aug cycle', isInMonth('2026-09-15', '2026-08'), false)
eq('Aug cycle length', daysInMonthKey('2026-08'), 31)
eq('previous key is pure arithmetic', previousMonthKey('2026-08'), '2026-07')
eq('recurring day inside cycle', dateInMonth('2026-08', 20), '2026-08-20')
eq('recurring day rolls forward', dateInMonth('2026-08', 5), '2026-09-05')

console.log('\n— custom cycle (start = 28, short month) —')
setCycleStartDay(28)
eq('Feb cycle', monthRange('2026-02'), { start: '2026-02-28', end: '2026-03-27' })

console.log('\n— misc —')
setCycleStartDay(1)
eq('local day parse avoids UTC shift', parseLocalDay('2026-08-26').getDate(), 26)
eq('day clamp low', clampDayOfMonth(0), 1)
eq('day clamp high', clampDayOfMonth(31), 28)

console.log('\n— executive financial kpis & pacing engine —')
const mockCategories = [
  {
    id: 'cat-groceries',
    name: 'Groceries',
    kind: 'expense',
    icon: 'utensils',
    color: '#e07a5f',
    sortOrder: 0,
    subcategories: [
      { id: 'sub-produce', name: 'Produce' },
      { id: 'sub-snacks', name: 'Snacks' },
    ],
  },
  { id: 'cat-bills', name: 'Utilities', kind: 'expense', icon: 'receipt', color: '#118ab2', sortOrder: 1 },
  { id: 'cat-games', name: 'Entertainment', kind: 'expense', icon: 'clapperboard', color: '#9b5de5', sortOrder: 2 },
  { id: 'cat-salary', name: 'Salary', kind: 'income', icon: 'briefcase', color: '#2a9d8f', sortOrder: 0 },
]

eq('essential category check: utensils is essential', isEssentialCategory(mockCategories[0]), true)
eq('essential category check: entertainment is discretionary', isEssentialCategory(mockCategories[2]), false)

const mockRange = { start: '2026-08-01', end: '2026-08-30' } // 30 days
const mockPrior = { start: '2026-07-02', end: '2026-07-31' } // 30 days
const mockRefDate = new Date(2026, 7, 10) // 10 days elapsed (Aug 1 to Aug 10)

const mockTx = [
  // Income in range: $1000
  { id: 't1', type: 'income', amount: 100000, date: '2026-08-02', accountId: 'a1', categoryId: 'cat-salary', note: '' },
  // Essential expense: $300 (split into produce $200 and snacks $100)
  { id: 't2a', type: 'expense', amount: 20000, date: '2026-08-05', accountId: 'a1', categoryId: 'cat-groceries', subcategoryId: 'sub-produce', note: 'Fresh apples' },
  { id: 't2b', type: 'expense', amount: 10000, date: '2026-08-06', accountId: 'a1', categoryId: 'cat-groceries', subcategoryId: 'sub-snacks', note: 'Chips' },
  // Discretionary expense: $200
  { id: 't3', type: 'expense', amount: 20000, date: '2026-08-08', accountId: 'a1', categoryId: 'cat-games', note: '' },
  // Prior range expense: $400 over 30 days = ~$13.33/day
  { id: 't4', type: 'expense', amount: 40000, date: '2026-07-15', accountId: 'a1', categoryId: 'cat-groceries', note: '' },
]

const kpis = computeExecutiveKpis(mockTx, mockCategories, mockRange, mockPrior, mockRefDate)

// Income = 1000, Expense = 500 -> Savings = (1000 - 500) / 1000 = 50%
eq('savings rate percentage', kpis.savingsRate.pct, 50)
eq('savings rate tone is good for >= 20%', kpis.savingsRate.tone, 'good')

// 10 elapsed days, 50000 expense -> 5000 / day
eq('daily burn rate current daily', kpis.dailyBurn.currentDaily, 5000)
// 30 days in prior range, 40000 expense -> 1333 / day
eq('daily burn rate prior daily', kpis.dailyBurn.priorDaily, 1333)
// delta = (5000 - 1333) / 1333 = ~275%
eq('daily burn rate delta pct', kpis.dailyBurn.deltaPct, 275)

// 30 days total, 10 elapsed -> 20 remaining. Projected = 50000 + 5000 * 20 = 150000
eq('projected spend days remaining', kpis.projectedSpend.daysRemaining, 20)
eq('projected spend total amount', kpis.projectedSpend.projectedAmount, 150000)

// Essential: 30000 (60%), Discretionary: 20000 (40%)
eq('essential percentage', kpis.essentialRatio.essentialPct, 60)
eq('discretionary percentage', kpis.essentialRatio.discretionaryPct, 40)

// Edge cases
const zeroIncomeKpis = computeExecutiveKpis(
  [{ id: 't-e', type: 'expense', amount: 2000, date: '2026-08-01', accountId: 'a1', note: '' }],
  mockCategories,
  mockRange,
  null,
  mockRefDate,
)
eq('zero income edge case savings rate is -100%', zeroIncomeKpis.savingsRate.pct, -100)
eq('zero income edge case tone is warn', zeroIncomeKpis.savingsRate.tone, 'warn')

const zeroAllKpis = computeExecutiveKpis([], mockCategories, mockRange, null, mockRefDate)
eq('zero activity savings rate is 0%', zeroAllKpis.savingsRate.pct, 0)
eq('zero activity tone is neutral', zeroAllKpis.savingsRate.tone, 'neutral')

console.log('\n— interactive cash flow & category distribution (Phase 2) —')
const detailed = detailedSpendByCategoryInRange(mockTx, mockCategories, mockRange)
eq('detailed category count', detailed.length, 2)
eq('top category is groceries', detailed[0].categoryId, 'cat-groceries')
eq('groceries total amount', detailed[0].amount, 30000)
eq('groceries total txCount', detailed[0].txCount, 2)
eq('groceries subcategories count', detailed[0].subcategories.length, 2)
eq('produce subcategory amount', detailed[0].subcategories[0].amount, 20000)
eq('produce subcategory percent', Math.round(detailed[0].subcategories[0].percent), 67)
eq('snacks subcategory amount', detailed[0].subcategories[1].amount, 10000)
eq('snacks subcategory percent', Math.round(detailed[0].subcategories[1].percent), 33)

// Drill-down filtering
const groceryTxs = transactionsForCategoryInRange(mockTx, 'cat-groceries', mockRange)
eq('drill-down all groceries tx count', groceryTxs.length, 2)

const produceTxs = transactionsForCategoryInRange(mockTx, 'cat-groceries', mockRange, 'sub-produce')
eq('drill-down sub-produce tx count', produceTxs.length, 1)
eq('drill-down sub-produce tx note', produceTxs[0].note, 'Fresh apples')

// Cash flow series with net
const seriesDays = spendSeries(mockTx, mockRange, 'day', 'en')
const incomeDay = seriesDays.find((d) => d.date === '2026-08-02')
eq('cash flow income day inflow', incomeDay?.income, 100000)
eq('cash flow income day outflow', incomeDay?.expense, 0)
eq('cash flow income day net', incomeDay?.net, 100000)

const expenseDay = seriesDays.find((d) => d.date === '2026-08-05')
eq('cash flow expense day inflow', expenseDay?.income, 0)
eq('cash flow expense day outflow', expenseDay?.expense, 20000)
eq('cash flow expense day net', expenseDay?.net, -20000)

console.log('\n— budget runway & burn-rate gauge (Phase 3) —')
const mockBudgets = [
  { id: 'b-groceries', categoryId: 'cat-groceries', month: '2026-08', limitAmount: 50000 },
  { id: 'b-games', categoryId: 'cat-games', month: '2026-08', limitAmount: 10000 },
  { id: 'b-bills', categoryId: 'cat-bills', month: '2026-08', limitAmount: 40000 },
]

const runway = computeBudgetRunway(mockTx, mockBudgets, mockCategories, '2026-08', mockRefDate)
eq('runway month', runway.month, '2026-08')
eq('runway elapsed days', runway.elapsedDays, 10)
eq('runway total days', runway.totalDays, 31)
eq('runway elapsed percent', runway.elapsedPercent, 32)
eq('runway overall spent percent', runway.overallSpentPercent, 50)
eq('runway overall severity is over-budget', runway.overallSeverity, 'over-budget')
eq('runway category count', runway.categories.length, 3)

// Sort worst first: over-budget (games) -> at-risk (groceries) -> on-track (bills)
eq('runway top category is games (over-budget)', runway.categories[0].categoryId, 'cat-games')
eq('games severity', runway.categories[0].severity, 'over-budget')
eq('games spentPercent', runway.categories[0].spentPercent, 200)
eq('games pacingDelta', runway.categories[0].pacingDelta, 168)
eq('games projectedExhaustionDay is null when already over', runway.categories[0].projectedExhaustionDay, null)

eq('runway second category is groceries (at-risk)', runway.categories[1].categoryId, 'cat-groceries')
eq('groceries severity', runway.categories[1].severity, 'at-risk')
eq('groceries spentPercent', runway.categories[1].spentPercent, 60)
eq('groceries pacingDelta', runway.categories[1].pacingDelta, 28)
eq('groceries projectedExhaustionDay', runway.categories[1].projectedExhaustionDay, 17)

eq('runway third category is bills (on-track)', runway.categories[2].categoryId, 'cat-bills')
eq('bills severity', runway.categories[2].severity, 'on-track')
eq('bills spentPercent', runway.categories[2].spentPercent, 0)
eq('bills pacingDelta', runway.categories[2].pacingDelta, -32)

// Edge cases
const emptyRunway = computeBudgetRunway(mockTx, [], mockCategories, '2026-08', mockRefDate)
eq('empty budgets runway categories count', emptyRunway.categories.length, 0)
eq('empty budgets runway overall spent percent', emptyRunway.overallSpentPercent, 0)
eq('empty budgets runway overall severity is on-track', emptyRunway.overallSeverity, 'on-track')

const onTrackBudgets = [
  { id: 'b-groceries', categoryId: 'cat-groceries', month: '2026-08', limitAmount: 200000 },
]
const onTrackRunway = computeBudgetRunway(mockTx, onTrackBudgets, mockCategories, '2026-08', mockRefDate)
eq('on-track single category severity', onTrackRunway.categories[0].severity, 'on-track')
eq('on-track overall severity is on-track', onTrackRunway.overallSeverity, 'on-track')

console.log('\n— flexible period filtering & reports export (Phase 4) —')
const pRef = new Date(2026, 7, 10) // 2026-08-10

const rThisMonth = rangeForPeriod('this_month', pRef)
eq('range this_month start', rThisMonth.start, '2026-08-01')
eq('range this_month end', rThisMonth.end, '2026-08-31')

const rLastMonth = rangeForPeriod('last_month', pRef)
eq('range last_month start', rLastMonth.start, '2026-07-01')
eq('range last_month end', rLastMonth.end, '2026-07-31')

const rQtd = rangeForPeriod('qtd', pRef)
eq('range qtd start', rQtd.start, '2026-07-01')
eq('range qtd end', rQtd.end, '2026-08-10')

const rYtd = rangeForPeriod('ytd', pRef)
eq('range ytd start', rYtd.start, '2026-01-01')
eq('range ytd end', rYtd.end, '2026-08-10')

const r7d = rangeForPeriod('7d', pRef)
eq('range 7d start', r7d.start, '2026-08-04')
eq('range 7d end', r7d.end, '2026-08-10')

const r30d = rangeForPeriod('30d', pRef)
eq('range 30d start', r30d.start, '2026-07-12')
eq('range 30d end', r30d.end, '2026-08-10')

const rAll = rangeForPeriod('all', pRef)
eq('range all start', rAll.start, null)
eq('range all end', rAll.end, '2026-08-10')

// CSV report generation check
const mockDetailedCats = detailedSpendByCategoryInRange(mockTx, mockCategories, mockRange)
const mockAccounts = [{ id: 'a1', name: 'Main Checking' }]

const csvOutput = generateAnalyticsReportCsv({
  transactions: mockTx,
  categories: mockCategories,
  accounts: mockAccounts,
  range: mockRange,
  rangeLabel: 'Aug 1 – Aug 30, 2026',
  period: 'this_month',
  kpis,
  detailedCategories: mockDetailedCats,
  currency: 'USD',
})

eq('csv starts with UTF-8 BOM', csvOutput.startsWith('\ufeff'), true)
eq('csv contains title', csvOutput.includes('"WhereDidItGo Financial Analytics Report"'), true)
eq('csv contains period', csvOutput.includes('"this_month"'), true)
eq('csv contains Total Inflow row', csvOutput.includes('"Total Inflow","1000.00","USD"'), true)
eq('csv contains Total Outflow row', csvOutput.includes('"Total Outflow","500.00","USD"'), true)
eq('csv contains Category breakdown', csvOutput.includes('"Groceries","(All)","300.00","60%","2"'), true)
eq('csv contains Subcategory row', csvOutput.includes('"Groceries","Produce","200.00","40%","1"'), true)
eq('csv contains escaped transactions', csvOutput.includes('"Fresh apples"'), true)

console.log('\n— bank SMS and push notification parser (Phase 6) —')
const pAlif = parseBankNotification('Pokupka: 78.50 TJS v "Paykar Supermarket". Balans: 350.00 TJS', 'Alif Bank')
eq('alif bank amount', pAlif?.amount, 7850)
eq('alif bank type', pAlif?.type, 'expense')
eq('alif bank note', pAlif?.note, 'Paykar Supermarket')
eq('alif bank matchedKeyword', pAlif?.matchedKeyword, 'groceries')

const pChase = parseBankNotification('Chase: Your debit card was charged $34.20 at WHOLE FOODS MARKET.', 'Chase')
eq('chase amount', pChase?.amount, 3420)
eq('chase type', pChase?.type, 'expense')
eq('chase note', pChase?.note, 'WHOLE FOODS MARKET')
eq('chase category match', matchCategory(pChase, mockCategories)?.id, 'cat-groceries')

const pTinkoff = parseBankNotification('Pokupka 850 RUB v Yandex Go. Karta *4821.', 'T-Bank')
eq('tinkoff amount', pTinkoff?.amount, 85000)
eq('tinkoff type', pTinkoff?.type, 'expense')
eq('tinkoff note', pTinkoff?.note, 'Yandex Go')
eq('tinkoff matchedKeyword', pTinkoff?.matchedKeyword, 'transport')

const pIncome = parseBankNotification('Postuplenie: 1000.00 TJS. Perevod ot Anvar.', 'Eskhata')
eq('income amount', pIncome?.amount, 100000)
eq('income type', pIncome?.type, 'income')
eq('income category match', matchCategory(pIncome, mockCategories)?.id, 'cat-salary')

const pInvalid = parseBankNotification('Hello how are you doing today?')
eq('invalid sms returns null', pInvalid, null)

console.log('\n— ZBB rollover envelope calculation (Phase 7) —')
const rolloverBudgets = [
  { id: 'b-jul', categoryId: 'cat-groceries', month: '2026-07', limitAmount: 50000, rollover: true },
  { id: 'b-aug', categoryId: 'cat-groceries', month: '2026-08', limitAmount: 30000, rollover: true },
]
// 1) Surplus test: spent 40000 in July (budget 50000) -> +10000 surplus rolled over to August
const surplusTx = [
  { id: 't-jul', type: 'expense', amount: 40000, date: '2026-07-15', accountId: 'a1', categoryId: 'cat-groceries', note: '' },
  { id: 't-aug', type: 'expense', amount: 25000, date: '2026-08-10', accountId: 'a1', categoryId: 'cat-groceries', note: '' },
]
const progSurplus = budgetProgress(rolloverBudgets, surplusTx, mockCategories, '2026-08')
eq('surplus rollover amount', progSurplus[0]?.rollover, 10000)
eq('surplus effective limit', progSurplus[0]?.effectiveLimit, 40000)
eq('surplus remaining', progSurplus[0]?.remaining, 15000)
eq('surplus percent', progSurplus[0]?.percent, 62.5)

// 2) Deficit test: spent 60000 in July (budget 50000) -> -10000 deficit rolled over to August
const deficitTx = [
  { id: 't-jul-2', type: 'expense', amount: 60000, date: '2026-07-20', accountId: 'a1', categoryId: 'cat-groceries', note: '' },
  { id: 't-aug-2', type: 'expense', amount: 10000, date: '2026-08-10', accountId: 'a1', categoryId: 'cat-groceries', note: '' },
]
const progDeficit = budgetProgress(rolloverBudgets, deficitTx, mockCategories, '2026-08')
eq('deficit rollover amount', progDeficit[0]?.rollover, -10000)
eq('deficit effective limit', progDeficit[0]?.effectiveLimit, 20000)
eq('deficit remaining', progDeficit[0]?.remaining, 10000)
eq('deficit percent', progDeficit[0]?.percent, 50)

// 3) Non-rollover budget remains unaffected
const nonRolloverBudgets = [
  { id: 'b-jul-nr', categoryId: 'cat-groceries', month: '2026-07', limitAmount: 50000, rollover: false },
  { id: 'b-aug-nr', categoryId: 'cat-groceries', month: '2026-08', limitAmount: 30000, rollover: false },
]
const progNr = budgetProgress(nonRolloverBudgets, surplusTx, mockCategories, '2026-08')
eq('non-rollover rollover is 0', progNr[0]?.rollover, 0)
eq('non-rollover effective limit is original limit', progNr[0]?.effectiveLimit, 30000)

console.log('\n— AES-256-GCM encrypted backup & PBKDF2 (Phase 8) —')
const mockBackupToEncrypt = {
  version: 2,
  exportedAt: new Date().toISOString(),
  meta: {
    onboardingDone: true,
    currency: 'USD',
    theme: 'system',
    locale: 'en',
    currencyPosition: 'before',
    heroMetric: 'balance',
    hideAmounts: false,
    privacyMode: 'none',
  },
  accounts: [{ id: 'a1', name: 'Checking', type: 'checking', balance: 50000 }],
  categories: mockCategories,
  budgets: [],
  transactions: mockTx,
  goals: [],
  recurring: [],
  debts: [],
}

const encEnvelope = await encryptBackup(mockBackupToEncrypt, 'super-secret-pass-2026')
eq('encrypted backup format', encEnvelope.format, 'wherediditgo-encrypted-backup')
eq('encrypted backup algorithm', encEnvelope.algorithm, 'AES-GCM')
eq('encrypted backup has salt', typeof encEnvelope.salt === 'string' && encEnvelope.salt.length > 10, true)
eq('encrypted backup has iv', typeof encEnvelope.iv === 'string' && encEnvelope.iv.length > 5, true)
eq('encrypted backup has ciphertext', typeof encEnvelope.ciphertext === 'string' && encEnvelope.ciphertext.length > 20, true)

// Decrypt with correct password
const decryptedPayload = await decryptBackup(encEnvelope, 'super-secret-pass-2026')
eq('decrypted version matches', decryptedPayload.version, 2)
eq('decrypted account name', decryptedPayload.accounts[0].name, 'Checking')
eq('decrypted transactions count', decryptedPayload.transactions.length, mockTx.length)

// Decrypt with wrong password throws error
let wrongPasswordFailed = false
try {
  await decryptBackup(encEnvelope, 'wrong-password!')
} catch {
  wrongPasswordFailed = true
}
eq('decrypt with wrong password throws', wrongPasswordFailed, true)

// Parse envelope
const parsedEnv = parseEncryptedBackupEnvelope(JSON.stringify(encEnvelope))
eq('parsed envelope matches', parsedEnv.ciphertext, encEnvelope.ciphertext)

console.log('\n— WhereDidItGo Wrapped calculations (Phase 9) —')
const wrapped = computeWrappedData('2026-08', mockTx, mockCategories)
eq('wrapped month label', wrapped.monthLabel, 'August 2026')
eq('wrapped total inflow', wrapped.totalInflow, 100000)
eq('wrapped total outflow', wrapped.totalOutflow, 50000)
eq('wrapped net savings', wrapped.netSavings, 50000)
eq('wrapped savings rate', wrapped.savingsRate, 50)
eq('wrapped top category', wrapped.topCategory?.name, 'Groceries')
eq('wrapped top category amount', wrapped.topCategory?.amount, 30000)
eq('wrapped top category pct', wrapped.topCategory?.percent, 60)
eq('wrapped biggest expense amount', wrapped.biggestExpense?.amount, 20000)
eq('wrapped total transactions', wrapped.totalTransactions, 4)
eq('wrapped badge title', wrapped.badge.title, 'High Savings')

console.log('\n— Receipt OCR Parser (Phase 10) —')
// 1. Amount parsing
eq('receipt amount dollar with comma', parseRawAmountToMinor('$1,250.50'), 125050)
eq('receipt amount euro with comma decimal', parseRawAmountToMinor('45,50 €'), 4550)
eq('receipt amount plain float', parseRawAmountToMinor('78.25 TJS'), 7825)
eq('receipt amount ruble', parseRawAmountToMinor('1 500,00 ₽'), 150000)

// 2. Date extraction
eq('receipt date iso', extractReceiptDate('Date: 2026-08-15'), '2026-08-15')
eq('receipt date eur format', extractReceiptDate('Check date: 24.11.2026'), '2026-11-24')
eq('receipt date us format', extractReceiptDate('10/28/2026 14:30'), '2026-10-28')

// 3. English receipt test
const sampleEnReceipt = `
WHOLE FOODS MARKET
Store #10425
123 Market St, New York
Date: 2026-08-15 15:42
Organic Milk        4.50
Sourdough Bread     3.25
SUBTOTAL            7.75
TAX                 0.65
TOTAL              $8.40
Card Ending *4242
Thank you for shopping!
`
const parsedEn = parseReceiptText(sampleEnReceipt, mockCategories)
eq('en receipt merchant', parsedEn.merchant, 'WHOLE FOODS MARKET')
eq('en receipt amount', parsedEn.amount, 840)
eq('en receipt date', parsedEn.date, '2026-08-15')
eq('en receipt category match', parsedEn.suggestedCategoryId, 'cat-groceries')

// 4. Russian receipt test
const sampleRuReceipt = `
ООО АШАН СИТИ
Кассовый чек № 582
Дата: 12.08.2026
Сыр Российский      120.00
Сок Апельсиновый     85.00
ИТОГО К ОПЛАТЕ:     205.00 РУБ
`
const parsedRu = parseReceiptText(sampleRuReceipt, mockCategories)
eq('ru receipt merchant', parsedRu.merchant, 'ООО АШАН СИТИ')
eq('ru receipt amount', parsedRu.amount, 20500)
eq('ru receipt date', parsedRu.date, '2026-08-12')
eq('ru receipt category match', parsedRu.suggestedCategoryId, 'cat-groceries')

// 5. Tajik receipt test
const sampleTjReceipt = `
ПАЙКАР СУПЕРМАРКЕТ
Сана: 2026-08-20
Равған 1л            45.00
Шакар 1кг            18.00
ҲАМАГӢ:             63.00 TJS
Ташаккур барои харид!
`
const parsedTj = parseReceiptText(sampleTjReceipt, mockCategories)
eq('tj receipt merchant', parsedTj.merchant, 'ПАЙКАР СУПЕРМАРКЕТ')
eq('tj receipt amount', parsedTj.amount, 6300)
eq('tj receipt date', parsedTj.date, '2026-08-20')
eq('tj receipt category match', parsedTj.suggestedCategoryId, 'cat-groceries')

console.log('\n— Deep Links & Widget Actions (Phase 11) —')
eq('deep link add', parseDeepLink('wherediditgo://add'), 'add')
eq('deep link scan', parseDeepLink('wherediditgo://scan'), 'scan')
eq('deep link budgets plural', parseDeepLink('wherediditgo://budgets'), 'budgets')
eq('deep link budget singular', parseDeepLink('wherediditgo://budget'), 'budgets')
eq('deep link unknown action', parseDeepLink('wherediditgo://unknown'), 'unknown')
eq('deep link http scheme ignored', parseDeepLink('https://example.com/add'), 'unknown')
eq('deep link invalid url', parseDeepLink('not-a-valid-url'), 'unknown')

console.log('\n— Split Transactions Engine (Task 1) —')
const validSplits = [
  { id: 's1', amount: 3000, categoryId: 'cat_groceries' },
  { id: 's2', amount: 2000, categoryId: 'cat_household' },
]
eq('splits sum matches total', validateSplits(validSplits, 5000).valid, true)
eq('remainder is zero', validateSplits(validSplits, 5000).remainder, 0)
eq('splits sum mismatch is invalid', validateSplits(validSplits, 6000).valid, false)
eq('calculates remaining 1000 cents', validateSplits(validSplits, 6000).remainder, 1000)
eq('rejects negative split amount', validateSplits([{ id: 's1', amount: -500, categoryId: 'cat_1' }], 500).valid, false)
eq('rejects zero split amount', validateSplits([{ id: 's1', amount: 0, categoryId: 'cat_1' }, { id: 's2', amount: 500, categoryId: 'cat_2' }], 500).valid, false)
eq('rejects split without category', validateSplits([{ id: 's1', amount: 500, categoryId: '' }], 500).valid, false)

// Test flattenTransactionSplits
const txWithSplits = {
  id: 'tx_1',
  amount: 5000,
  categoryId: 'cat_default',
  note: 'Target run',
  splits: validSplits,
}
const flattenedWithSplits = flattenTransactionSplits(txWithSplits)
eq('flatten splits returns 2 parts', flattenedWithSplits.length, 2)
eq('flatten first split category', flattenedWithSplits[0].categoryId, 'cat_groceries')
eq('flatten first split amount', flattenedWithSplits[0].amount, 3000)

const txWithoutSplits = {
  id: 'tx_2',
  amount: 1500,
  categoryId: 'cat_coffee',
  note: 'Latte',
}
const flattenedSingle = flattenTransactionSplits(txWithoutSplits)
eq('flatten single returns 1 part', flattenedSingle.length, 1)
eq('flatten single category', flattenedSingle[0].categoryId, 'cat_coffee')
eq('flatten single amount', flattenedSingle[0].amount, 1500)

console.log('\n— Split Transactions in Stats & Budgets (Task 2) —')
const splitTx = {
  id: 'tx_split_1',
  amount: 10000,
  type: 'expense',
  accountId: 'acc_1',
  date: '2026-10-15',
  splits: [
    { id: 'sp_1', amount: 6000, categoryId: 'cat_groceries' },
    { id: 'sp_2', amount: 4000, categoryId: 'cat_entertainment' },
  ],
  note: 'Target Run',
  createdAt: '2026-10-15T10:00:00Z',
  updatedAt: '2026-10-15T10:00:00Z',
}
const catBreakdown = detailedSpendByCategoryInRange(
  [splitTx],
  [{ id: 'cat_groceries', name: 'Groceries' }, { id: 'cat_entertainment', name: 'Entertainment' }],
  { start: '2026-10-01', end: '2026-10-31' }
)
eq('groceries allocated 6000 cents', catBreakdown.find((c) => c.categoryId === 'cat_groceries')?.amount, 6000)
eq('entertainment allocated 4000 cents', catBreakdown.find((c) => c.categoryId === 'cat_entertainment')?.amount, 4000)

const splitMockBudgets = [
  { id: 'b_groc', categoryId: 'cat_groceries', month: '2026-10', limitAmount: 10000, rollover: false },
  { id: 'b_ent', categoryId: 'cat_entertainment', month: '2026-10', limitAmount: 5000, rollover: false },
]
const bp = budgetProgress(
  splitMockBudgets,
  [splitTx],
  [{ id: 'cat_groceries', name: 'Groceries' }, { id: 'cat_entertainment', name: 'Entertainment' }],
  '2026-10',
)
eq('budget progress groceries spent is 6000', bp.find((b) => b.category.id === 'cat_groceries')?.spent, 6000)
eq('budget progress entertainment spent is 4000', bp.find((b) => b.category.id === 'cat_entertainment')?.spent, 4000)

const txsForGroc = transactionsForCategoryInRange([splitTx], 'cat_groceries', { start: '2026-10-01', end: '2026-10-31' })
eq('transactions for category finds split tx', txsForGroc.length, 1)

// QuickAdd split composition logic
const splitsInput = [
  { id: '1', amount: 2500, categoryId: 'c1' },
  { id: '2', amount: 7500, categoryId: 'c2' },
]
eq('quick add splits form matches', validateSplits(splitsInput, 10000).valid, true)

console.log('\n— Split Transactions in Activity Filter (Task 6) —')
const filterTxWithSplits = {
  id: 'tx_s',
  amount: 5000,
  type: 'expense',
  accountId: 'a1',
  date: '2026-10-10',
  splits: [
    { id: 'sp1', amount: 2000, categoryId: 'cat_groceries' },
    { id: 'sp2', amount: 3000, categoryId: 'cat_utilities' },
  ],
  note: '',
  createdAt: '2026-10-10T10:00:00Z',
  updatedAt: '2026-10-10T10:00:00Z',
}
const filterCategory = (tx, catId) => {
  if (tx.categoryId === catId) return true
  if (tx.splits?.some((s) => s.categoryId === catId)) return true
  return false
}
eq('matches split category', filterCategory(filterTxWithSplits, 'cat_groceries'), true)
eq('matches second split category', filterCategory(filterTxWithSplits, 'cat_utilities'), true)
eq('does not match unrelated category', filterCategory(filterTxWithSplits, 'cat_other'), false)

console.log('\n— Pro Feature Toggle & Auto-activation —')
let pendingAction = null
let paywallOpen = false
let hideCents = false

function openPaywall(reason, onUnlock) {
  paywallOpen = true
  pendingAction = onUnlock || null
}

function closePaywall(clearPending = true) {
  paywallOpen = false
  if (clearPending) pendingAction = null
}

async function unlockPro() {
  if (pendingAction) {
    const action = pendingAction
    pendingAction = null
    await action()
  }
  closePaywall(false)
}

// Case 1: Non-pro user toggles hideCents -> paywall opens, hideCents stays false
let isPremiumUser = false
async function handleToggleHideCents() {
  if (!isPremiumUser && !hideCents) {
    openPaywall('Hide cents is a Pro feature.', async () => {
      hideCents = true
    })
    return
  }
  hideCents = !hideCents
}

await handleToggleHideCents()
eq('toggle when non-Pro does not turn on feature', hideCents, false)
eq('paywall is opened', paywallOpen, true)
eq('pending action is queued', typeof pendingAction === 'function', true)

// Case 2: User completes purchase / rewarded ad -> feature automatically turns on
await unlockPro()
eq('feature automatically turns on after Pro unlock', hideCents, true)
eq('paywall is closed', paywallOpen, false)
eq('pending action is cleared after execution', pendingAction, null)

// Case 3: Dismissing paywall without unlocking clears pending action
hideCents = false
await handleToggleHideCents()
eq('second toggle attempts to queue action', typeof pendingAction === 'function', true)
closePaywall(true)
eq('dismissing paywall clears pending action', pendingAction, null)
eq('feature remains off after dismiss', hideCents, false)

console.log('\n— Biometric Authentication Engine —')
eq('Face ID name mapping', getFriendlyBiometryName(BiometryType.faceId), 'Face ID')
eq('Touch ID name mapping', getFriendlyBiometryName(BiometryType.touchId), 'Touch ID')
eq('Fingerprint name mapping', getFriendlyBiometryName(BiometryType.fingerprintAuthentication), 'Fingerprint')
eq('Face authentication name mapping', getFriendlyBiometryName(BiometryType.faceAuthentication), 'Face Recognition')
eq('Iris authentication name mapping', getFriendlyBiometryName(BiometryType.irisAuthentication), 'Iris')
eq('None name mapping fallback', getFriendlyBiometryName(BiometryType.none), 'Biometrics')

const bioCheck = await checkBiometricsAvailable()
eq('checkBiometricsAvailable returns isAvailable boolean', typeof bioCheck.isAvailable, 'boolean')
eq('checkBiometricsAvailable returns biometryName string', typeof bioCheck.biometryName, 'string')
eq('checkBiometricsAvailable returns isFace boolean', typeof bioCheck.isFace, 'boolean')

console.log('\n— RevenueCat Purchase & Entitlement Verification Engine —')
import {
  isProEntitlementActive,
  isWebEntitlementActive,
  isBillingConfiguredForEnv,
  getPackagePriceString,
  getPackagePriceAmount,
  sanitizeBillingError,
  ENTITLEMENT_ID,
} from '../src/services/native/billing'

eq('null entitlements returns false', isProEntitlementActive(null), false)
eq('undefined entitlements returns false', isProEntitlementActive(undefined), false)
eq('empty entitlements returns false', isProEntitlementActive({}), false)
eq('exact entitlement id active returns true', isProEntitlementActive({ [ENTITLEMENT_ID]: { isActive: true } }), true)
eq('pro entitlement active returns true', isProEntitlementActive({ pro: { isActive: true } }), true)
eq('premium entitlement active returns true', isProEntitlementActive({ premium: { isActive: true } }), true)
eq('generic active entitlement returns true', isProEntitlementActive({ custom_plan: { isActive: true } }), true)

eq('web null entitlements returns false', isWebEntitlementActive(null), false)
eq('web empty entitlements returns false', isWebEntitlementActive({}), false)
eq('web active entitlement returns true', isWebEntitlementActive({ [ENTITLEMENT_ID]: { isActive: true } }), true)
eq('web inactive entitlement returns false', isWebEntitlementActive({ [ENTITLEMENT_ID]: { isActive: false } }), false)

eq(
  'prod web rejects test_ key',
  isBillingConfiguredForEnv({
    native: false,
    platformName: 'web',
    androidKey: 'goog_abc',
    iosKey: '',
    stripeKey: 'test_HZFmnPcmetdUSXxTkyPoKnSRkZB',
    isProd: true,
  }),
  false,
)
eq(
  'prod web rejects empty key',
  isBillingConfiguredForEnv({
    native: false,
    platformName: 'web',
    androidKey: 'goog_abc',
    iosKey: '',
    stripeKey: '',
    isProd: true,
  }),
  false,
)
eq(
  'prod web accepts rcb_ live key',
  isBillingConfiguredForEnv({
    native: false,
    platformName: 'web',
    androidKey: 'goog_abc',
    iosKey: '',
    stripeKey: 'rcb_live_123456',
    isProd: true,
  }),
  true,
)
eq(
  'prod ios rejects test_ key',
  isBillingConfiguredForEnv({
    native: true,
    platformName: 'ios',
    androidKey: 'goog_abc',
    iosKey: 'test_123',
    stripeKey: '',
    isProd: true,
  }),
  false,
)
eq(
  'prod android accepts goog_ key',
  isBillingConfiguredForEnv({
    native: true,
    platformName: 'android',
    androidKey: 'goog_jsxFosZXptnMUILBUeVnPlzePQS',
    iosKey: '',
    stripeKey: '',
    isProd: true,
  }),
  true,
)
eq(
  'native package price extraction works',
  getPackagePriceString({ product: { priceString: '$26.97' } }),
  '$26.97',
)
eq(
  'web rcBillingProduct price extraction works',
  getPackagePriceString({ rcBillingProduct: { currentPrice: { formattedPrice: '$9.29', amountMicros: 9290000, currency: 'USD' } } }),
  '$9.29',
)
eq(
  'web rcBillingProduct numeric price parses micros',
  getPackagePriceAmount({ rcBillingProduct: { currentPrice: { formattedPrice: '$9.29', amountMicros: 9290000, currency: 'USD' } } }),
  { amount: 9.29, currency: 'USD' },
)
eq(
  'sanitizeBillingError hides internal RevenueCat dashboard hints',
  sanitizeBillingError(new Error('In the RevenueCat dashboard, go to Product Catalog'), 'Friendly fallback').message,
  'Friendly fallback',
)
eq(
  'sanitizeBillingError preserves clean user-facing error',
  sanitizeBillingError(new Error('Card declined'), 'Friendly fallback').message,
  'Card declined',
)

console.log('\n— Security Hardening Verification —')
eq('inactive native entitlement returns false', isProEntitlementActive({ [ENTITLEMENT_ID]: { isActive: false } }), false)
eq('deep link rejects http scheme with access_token', parseDeepLink('https://evil.example/?access_token=abc&refresh_token=def'), 'unknown')
eq('deep link rejects arbitrary host even on app scheme with token', parseDeepLink('wherediditgo://other?access_token=abc'), 'unknown')
eq('deep link accepts wherediditgo auth-callback', parseDeepLink('wherediditgo://auth-callback?code=pkce_123'), 'auth')

let shortPassRejected = false
try {
  await encryptBackup(mockBackupToEncrypt, '1234')
} catch {
  shortPassRejected = true
}
eq('encryptBackup rejects passphrase shorter than 8 chars', shortPassRejected, true)

let lowIterRejected = false
try {
  await decryptBackup({ ...encEnvelope, iterations: 1 }, 'super-secret-pass-2026')
} catch {
  lowIterRejected = true
}
eq('decryptBackup rejects tampered low iterations', lowIterRejected, true)

let highIterRejected = false
try {
  await decryptBackup({ ...encEnvelope, iterations: 999_999_999 }, 'super-secret-pass-2026')
} catch {
  highIterRejected = true
}
eq('decryptBackup rejects excessive iterations DoS', highIterRejected, true)

const formulaCsv = generateAnalyticsReportCsv({
  transactions: [
    {
      id: 'tx_inj',
      type: 'expense',
      amount: 5000,
      accountId: 'acc_1',
      categoryId: 'cat_1',
      note: '=CMD("calc")',
      date: '2026-10-15',
      createdAt: '2026-10-15T10:00:00Z',
      updatedAt: '2026-10-15T10:00:00Z',
    },
  ],
  categories: [{ id: 'cat_1', name: '+SUM(1,2)', kind: 'expense', icon: 'tag', color: '#000', sortOrder: 0 }],
  accounts: [{ id: 'acc_1', name: 'Checking', type: 'checking', balance: -5000, currency: 'USD', color: '#000', archived: false, createdAt: '2026-10-01T00:00:00Z' }],
  range: { start: '2026-10-01', end: '2026-10-31' },
  rangeLabel: 'Oct 2026',
  period: 'this_month',
  kpis: {
    savingsRate: { pct: -100, tone: 'warn' },
    dailyBurn: { currentDaily: 5000, priorDaily: 0, deltaPct: null },
    projectedSpend: { projectedAmount: 5000, daysRemaining: 10 },
    essentialRatio: { essentialPct: 0, discretionaryPct: 100, essentialAmount: 0, discretionaryAmount: 5000 },
  },
  detailedCategories: [],
  currency: 'USD',
})
eq('csv neutralizes = formula in note', formulaCsv.includes('"\'=CMD(""calc"")"'), true)
eq('csv neutralizes + formula in category', formulaCsv.includes('"\'+SUM(1,2)"'), true)
eq('csv preserves valid negative numeric amount', formulaCsv.includes('"-50.00"'), true)

console.log('\n— Pre-push Critical Bug Regressions —')
// 1. Money thousands & mixed decimal separators
eq('thousands comma integer ($1,000)', parseMoneyToMinor('1,000'), 100000)
eq('thousands comma + dot cents ($1,250.50)', parseMoneyToMinor('1,250.50'), 125050)
eq('thousands dot + comma cents (1.250,50)', parseMoneyToMinor('1.250,50'), 125050)
eq('thousands in math expression (1,000+250.50)', parseMoneyToMinor('1,000+250.50'), 125050)
eq('millions with commas (1,234,567.89)', parseMoneyToMinor('1,234,567.89'), 123456789)

// 2. Invalid calendar date guards in dates, receiptParser, smsParser
const fallbackToday = new Date().toISOString().slice(0, 10)
let monthKeyCrashed = false
try {
  monthKey('2026-02-31')
} catch {
  monthKeyCrashed = true
}
eq('monthKey does not throw RangeError on invalid ISO date', monthKeyCrashed, false)
eq('receiptParser rejects impossible Feb 31 date', extractReceiptDate('Date: 2026-02-31') !== '2026-02-31', true)
eq('receiptParser rejects impossible 31.02.2026 date', extractReceiptDate('Check: 31.02.2026') !== '2026-02-31', true)
const smsAmountDecimal = parseBankNotification('Pokupka: 10.05 TJS v "Paykar Supermarket".', 'Alif Bank')
eq('smsParser does not mistake 10.05 amount for May 10 date', smsAmountDecimal?.date !== `${new Date().getFullYear()}-05-10`, true)
const smsWithExplicitTime = parseBankNotification('Pokupka: 50.00 TJS 15.04 12:30 v "Paykar".', 'Alif Bank')
eq('smsParser still parses DD.MM when followed by HH:MM time', smsWithExplicitTime?.date, `${new Date().getFullYear()}-04-15`)
const smsInvalidDate = parseBankNotification('Pokupka: 50.00 TJS 31.02.2026 v "Paykar".', 'Alif Bank')
eq('smsParser rejects impossible 31.02.2026 date', smsInvalidDate?.date !== '2026-02-31', true)
void fallbackToday

// 3. Billing strict isActive boolean check
eq('entitlement object missing isActive returns false', isProEntitlementActive({ [ENTITLEMENT_ID]: {} }), false)
eq('pro object with undefined isActive returns false', isProEntitlementActive({ pro: {} }), false)
eq('custom object with undefined isActive returns false', isProEntitlementActive({ custom_plan: {} }), false)
eq('web entitlement missing isActive returns false', isWebEntitlementActive({ [ENTITLEMENT_ID]: {} }), false)
eq('web entitlement string isActive returns false', isWebEntitlementActive({ [ENTITLEMENT_ID]: { isActive: 'yes' } }), false)

// 4. Wrapped split transaction category attribution
const wrappedSplit = computeWrappedData(
  '2026-10',
  [splitTx],
  [
    { id: 'cat_groceries', name: 'Groceries', kind: 'expense', icon: 'utensils', color: '#e07a5f', sortOrder: 0 },
    { id: 'cat_entertainment', name: 'Entertainment', kind: 'expense', icon: 'clapperboard', color: '#9b5de5', sortOrder: 1 },
  ],
)
eq('wrapped aggregates split top category id', wrappedSplit.topCategory?.id, 'cat_groceries')
eq('wrapped aggregates split top category amount', wrappedSplit.topCategory?.amount, 6000)
eq('wrapped aggregates split top category percent', wrappedSplit.topCategory?.percent, 60)

// 5. Split clearing & category-in-use split check
eq('resolveUpdatedSplits clears splits when empty array passed', resolveUpdatedSplits('expense', [], validSplits), undefined)
eq('resolveUpdatedSplits preserves splits when undefined passed', resolveUpdatedSplits('expense', undefined, validSplits)?.length, 2)
eq('resolveUpdatedSplits clears splits on transfer', resolveUpdatedSplits('transfer', validSplits, validSplits), undefined)
eq('isCategoryInUse detects category inside transaction splits', isCategoryInUse('cat_entertainment', [splitTx], []), true)
eq('isCategoryInUse returns false for unused category', isCategoryInUse('cat_unused', [splitTx], []), false)

// 6. Widget privacy masking & deep link PKCE code guard
const maskedWidget = buildWidgetStorageEntries({
  totalBalance: 125000,
  monthSpend: 45000,
  monthIncome: 200000,
  currencySymbol: '$',
  streakCount: 7,
  streakActiveToday: true,
  budgetSpent: 45000,
  budgetLimit: 100000,
  budgetRemaining: 55000,
  budgetPercent: 45,
  budgetStatus: 'at_risk',
  budgetDaysLeft: 12,
  masked: true,
})
eq('masked widget hides total balance', maskedWidget.widget_total_balance, '••••')
eq('masked widget hides month spend', maskedWidget.widget_month_spend, '••••')
eq('masked widget hides budget remaining', maskedWidget.widget_budget_remaining, '••••')
eq('masked widget zeroes budget percent', maskedWidget.widget_budget_percent, '0')
eq('masked widget clears currency symbol', maskedWidget.widget_currency_symbol, '')
eq('masked widget keeps streak count', maskedWidget.widget_streak_current, '7')

eq('deep link extracts PKCE code', extractAuthCodeFromDeepLink('wherediditgo://auth-callback?code=pkce_xyz'), 'pkce_xyz')
eq('deep link ignores implicit access_token query', extractAuthCodeFromDeepLink('wherediditgo://auth-callback?access_token=tok&refresh_token=ref'), null)
eq('deep link ignores implicit access_token hash', extractAuthCodeFromDeepLink('wherediditgo://auth-callback#access_token=tok&refresh_token=ref'), null)

// 7. Backup replace preserves PIN/device settings & recurring merge keeps newer lastPostedMonth
const mergedMeta = mergeMetaRowsForReplace(
  [
    { key: 'pinEnabled', value: 'true' },
    { key: 'pinHash', value: 'hash123' },
    { key: 'pinSalt', value: 'salt123' },
    { key: 'colorScheme', value: 'obsidian' },
    { key: 'currency', value: 'EUR' },
    { key: 'supabaseLastSyncAt', value: '2026-12-04T00:00:00Z' },
  ],
  mockBackupToEncrypt.meta,
)
const mergedMetaMap = Object.fromEntries(mergedMeta.map((r) => [r.key, r.value]))
eq('replace meta preserves pinEnabled', mergedMetaMap.pinEnabled, 'true')
eq('replace meta preserves pinHash', mergedMetaMap.pinHash, 'hash123')
eq('replace meta preserves colorScheme', mergedMetaMap.colorScheme, 'obsidian')
eq('replace meta updates currency from backup', mergedMetaMap.currency, 'USD')
eq('replace meta clears stale supabaseLastSyncAt watermark', mergedMetaMap.supabaseLastSyncAt, undefined)

const mergedRec = mergeRecurringPreservingProgress(
  [{ id: 'rec_1', type: 'expense', amount: 1000, accountId: 'a1', categoryId: 'c1', note: '', dayOfMonth: 5, lastPostedMonth: '2026-12', createdAt: '2026-01-01T00:00:00Z' }],
  [{ id: 'rec_1', type: 'expense', amount: 1200, accountId: 'a1', categoryId: 'c1', note: 'Updated', dayOfMonth: 5, lastPostedMonth: '2026-10', createdAt: '2026-01-01T00:00:00Z' }],
)
eq('recurring merge keeps newer local lastPostedMonth', mergedRec[0]?.lastPostedMonth, '2026-12')
eq('recurring merge updates incoming amount', mergedRec[0]?.amount, 1200)

// 8. Two-way cloud sync timestamp comparison (never overwrite newer remote)
const txDiff = diffTimestampedRows(
  [
    { id: 'tx_newer_remote', updatedAt: '2026-12-01T10:00:00Z' },
    { id: 'tx_newer_local', updatedAt: '2026-12-03T10:00:00Z' },
    { id: 'tx_equal', updatedAt: '2026-12-02T10:00:00Z' },
  ],
  [
    { id: 'tx_newer_remote', updated_at: '2026-12-02T10:00:00Z' },
    { id: 'tx_newer_local', updated_at: '2026-12-01T10:00:00Z' },
    { id: 'tx_equal', updated_at: '2026-12-02T10:00:00Z' },
  ],
)
eq('sync does NOT push stale local tx over newer remote', txDiff.toPush.map((r) => r.id), ['tx_newer_local'])
eq('sync pulls newer remote tx', txDiff.toPull.map((r) => r.id), ['tx_newer_remote'])

const untimestampedDiff = diffUntimestampedRows(
  [
    { id: 'g_unchanged', val: 100 },
    { id: 'g_remote_edited', val: 100 },
    { id: 'g_local_edited', val: 250 },
  ],
  [
    { id: 'g_unchanged', val: 100, updated_at: '2026-12-01T10:00:00Z' },
    { id: 'g_remote_edited', val: 500, updated_at: '2026-12-03T10:00:00Z' },
    { id: 'g_local_edited', val: 100, updated_at: '2026-12-01T10:00:00Z' },
  ],
  '2026-12-02T00:00:00Z',
  (l, r) => l.val === r.val,
)
eq('untimestamped sync skips unchanged and remote-newer on push', untimestampedDiff.toPush.map((r) => r.id), ['g_local_edited'])
eq('untimestamped sync pulls remote row updated after lastSyncAt', untimestampedDiff.toPull.map((r) => r.id), ['g_remote_edited'])

// ---- New Year: dates written without a full year --------------------------
{
  const RealDate = globalThis.Date
  const now = new RealDate(2027, 0, 1, 10, 0).getTime()
  globalThis.Date = class extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [now]))
    }
    static now() {
      return now
    }
  }
  try {
    eq('SMS dated 31.12 on 1 January is last year', parseBankNotification('Pokupka 45.00 TJS Paykar 31.12 23:55').date, '2026-12-31')
    eq('SMS dated today keeps this year', parseBankNotification('Pokupka 45.00 TJS Paykar 01.01 09:00').date, '2027-01-01')
    eq('receipt with a two-digit year', extractReceiptDate('Дата 31.12.26 23:55'), '2026-12-31')
    eq('receipt ignores a two-digit date in the future', extractReceiptDate('Code 11.11.88'), '2027-01-01')
    eq('receipt ignores mixed separators', extractReceiptDate('Item 1.2-26'), '2027-01-01')
  } finally {
    globalThis.Date = RealDate
  }
}

// ---- bug swarm regressions --------------------------------------------------
{
  const { guessMapping, buildTransactionsFromCsv } = await import('../src/services/csvImport.ts')
  const { previousEquivalentRange, summarizeMonth } = await import('../src/services/stats.ts')
  const { russianPlural } = await import('../src/i18n/index.ts')
  setCycleStartDay(1)

  const bank = guessMapping(['Posting Date', 'Description', 'Amount'])
  eq('"Posting Date" is the date, not money in', [bank.dateColumn, bank.amountMode, bank.amountColumn], [0, 'single', 2])

  const header = ['date', 'type', 'amount', 'category', 'subcategory', 'account', 'to_account', 'note']
  const own = buildTransactionsFromCsv(
    [['2026-12-01', 'expense', '12.50', '', '', 'Cash', '', 'tea'], ['2026-12-02', 'transfer', '5.00', '', '', 'Cash', 'Card', '']],
    guessMapping(header),
    'acc',
  )
  eq('own export keeps expenses as expenses', own.transactions.map((t) => [t.type, t.amount]), [['expense', 1250]])
  eq('own export reports transfers as skipped', own.skipped.map((s) => s.reason), ['transferRow'])

  const simple = guessMapping(['Date', 'Amount'])
  const dayFirst = buildTransactionsFromCsv([['03/04/26', '-1.234'], ['25/04/26', '-45 руб.']], simple, 'acc')
  eq('one day above 12 makes the whole column day-first', dayFirst.transactions.map((t) => t.date), ['2026-04-03', '2026-04-25'])
  eq('dot thousands and currency words', dayFirst.transactions.map((t) => t.amount), [123400, 4500])

  eq('SMS "1.250,50"', parseBankNotification('Pokupka 1.250,50 TJS Paykar').amount, 125050)
  eq('SMS "10.05"', parseBankNotification('Pokupka: 10.05 TJS Paykar').amount, 1005)
  eq('"Barqi Tojik" is not dining', parseBankNotification('Oplata 45 TJS Barqi Tojik').matchedKeyword !== 'dining', true)

  eq('receipt skips the VAT line', parseReceiptText('Дӯкон\nИТОГО 1180.00\nСумма НДС 18% 180.00').amount, 118000)
  eq('receipt reads "ИТОГ"', parseReceiptText('Shop\nхлеб 5.00\nИТОГ 250.00\nНДС 18% 38.14').amount, 25000)

  eq('letters do not add up', evaluateAmountExpression('3x15'), 0)
  eq('sums still work', evaluateAmountExpression('13+24'), 3700)

  eq('1 January compares with 1 December', previousEquivalentRange(monthRange('2027-01'), new Date(2027, 0, 1)), { start: '2026-12-01', end: '2026-12-01' })
  eq('a finished month compares with the whole one before', previousEquivalentRange(monthRange('2026-11'), new Date(2027, 0, 1)), { start: '2026-10-01', end: '2026-10-31' })

  const budget = (month) => ({ id: month, categoryId: 'c', month, limitAmount: 1000, rollover: true })
  const spentLastMonth = [{ id: 't', type: 'expense', amount: 400, date: '2026-12-05', categoryId: 'c' }]
  eq('Home budget includes rollover', summarizeMonth(spentLastMonth, [budget('2026-12'), budget('2027-01')], '2027-01').budgetTotal, 1600)

  eq('Russian plural forms', [1, 2, 5, 11, 21, 22].map(russianPlural), [0, 1, 2, 2, 0, 1])
}

// ---- review of 1.1.13 -------------------------------------------------------
{
  const { parseCsvDateToIso } = await import('../src/services/csvImport.ts')
  const { isAmountText } = await import('../src/lib/money.ts')
  const stats = await import('../src/services/stats.ts')
  const { useBackToClose, closeTopOverlay } = await import('../src/lib/backStack.ts')
  const { effectScope } = await import('vue')
  const { existsSync, readFileSync } = await import('node:fs')
  setCycleStartDay(1)

  eq('dashes with a short year, day first', parseCsvDateToIso('25-04-26', 'dmy'), '2026-04-25')
  eq('dashes with a short year follow the column order', parseCsvDateToIso('03-04-26', 'dmy'), '2026-04-03')

  eq('a blank field is not an amount', [isAmountText(''), isAmountText('  '), isAmountText('0')], [false, false, true])

  const budget = (month, rollover = true, limitAmount = 1000) => ({ id: month + limitAmount, categoryId: 'c' + limitAmount, month, limitAmount, rollover })
  const tx = (date, amount) => ({ id: date, type: 'expense', amount, date, categoryId: 'c1000' })
  const used = stats.summarizeMonth([tx('2026-12-05', 2500), tx('2027-01-02', 300)], [budget('2026-12'), budget('2027-01')], '2027-01')
  eq('a budget used up by last month is still a budget', [used.hasBudgets, used.budgetTotal, used.leftToSpend], [true, 0, -300])

  const carried = (rows) => stats.carriedLimit?.(rows, '2026-12') ?? null
  eq('the next cycle starts with the plain limits', carried([budget('2026-12', false), budget('2026-12', false, 500)]), 1500)
  eq('budgets already set for the next cycle are used instead', carried([budget('2026-12', false), budget('2027-01', false, 700)]), 700)
  eq('its limit is unknown with rollover or without budgets', [typeof stats.carriedLimit, carried([budget('2026-12')]), carried([])], ['function', null, null])

  const base = { totalBalance: 0, monthSpend: 0, monthIncome: 0, currencySymbol: '$', streakCount: 0, streakActiveToday: false }
  const next = (extra) => buildWidgetStorageEntries({ ...base, ...extra }).widget_budget_next_limit
  eq('widget keeps the next cycle limit', [next({ budgetNextLimit: 150000 }), next({ budgetNextLimit: 150000, masked: true }), next({})], ['1,500', '••••', ''])

  const closed = []
  const scope = effectScope()
  scope.run(() => {
    useBackToClose(() => true, () => closed.push('pin reset'), () => true)
    useBackToClose(() => true, () => closed.push('sheet under the lock'))
  })
  eq('Back on the lock screen closes only its own dialog', [closeTopOverlay(true), closed], [true, ['pin reset']])
  scope.stop()

  const app = readFileSync(new URL('../src/App.vue', import.meta.url), 'utf8')
  eq('changing the start day refreshes the widgets', /\(\) => settings\.startOfMonth,[\s\S]{0,200}?updateAppWidgets\(computeWidgetData\(\)\)/.test(app), true)

  const latest = 'https://github.com/juraev-exe/WhereDidItGoNew/releases/latest/download/wherediditgo.apk'
  const file = (path) => new URL(`../${path}`, import.meta.url)
  const vercel = JSON.parse(readFileSync(file('vercel.json'), 'utf8'))
  eq('the web app sends APK requests to the latest release', vercel.redirects?.find((r) => r.source === '/wherediditgo.apk')?.destination ?? null, latest)
  eq('no stored APK is copied into the web build', existsSync(file('docs/wherediditgo.apk')), false)
  eq('the page advertises the latest APK', /"downloadUrl": "([^"]*)"/.exec(readFileSync(file('docs/index.html'), 'utf8'))?.[1], latest)
}

console.log(failures ? `\n${failures} FAILURES` : '\nAll unit checks passed.')
process.exit(failures ? 1 : 0)
