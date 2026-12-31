import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  eachWeekOfInterval,
  endOfWeek,
  format,
  getDay,
  startOfDay,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns'
import type { Account, Budget, Category, Transaction } from '@/types/finance'
import {
  dayKey,
  daysInMonthKey,
  isInMonth,
  isInRange,
  monthKey,
  monthRange,
  parseLocalDay,
  previousMonthKey,
  shortDayLabel,
  shortMonthLabel,
} from '@/lib/dates'
import { flattenTransactionSplits } from '@/services/splits'

export type InsightsPeriod =
  | 'this_month'
  | 'last_month'
  | 'qtd'
  | 'ytd'
  | '7d'
  | '30d'
  | '90d'
  | 'all'

export interface StatsRange {
  start: string | null
  end: string
}

export function rangeForPeriod(period: InsightsPeriod, now = new Date()): StatsRange {
  const end = dayKey(now)
  if (period === 'all') return { start: null, end }
  if (period === 'this_month') {
    return monthRange(monthKey(now))
  }
  if (period === 'last_month') {
    return monthRange(previousMonthKey(monthKey(now)))
  }
  if (period === 'qtd') {
    const qMonth = Math.floor(now.getMonth() / 3) * 3
    const qStart = format(new Date(now.getFullYear(), qMonth, 1), 'yyyy-MM-dd')
    return { start: qStart, end }
  }
  if (period === 'ytd') {
    const yStart = format(new Date(now.getFullYear(), 0, 1), 'yyyy-MM-dd')
    return { start: yStart, end }
  }
  const span = period === '7d' ? 6 : period === '30d' ? 29 : 89
  return { start: dayKey(subDays(now, span)), end }
}

export function previousEquivalentRange(range: StatsRange, now = new Date()): StatsRange | null {
  if (!range.start) return null
  const key = monthKey(range.start)
  const own = monthRange(key)
  if (own.start === range.start && own.end === range.end) {
    // A budgeting month compares with the month before it, over the same number of days
    // while it is still running.
    const before = monthRange(previousMonthKey(key))
    const todayKey = dayKey(now)
    if (todayKey < own.start || todayKey >= own.end) return before
    const elapsed = differenceInCalendarDays(parseLocalDay(todayKey), parseLocalDay(own.start))
    const sameDay = dayKey(addDays(parseLocalDay(before.start), elapsed))
    return { start: before.start, end: sameDay < before.end ? sameDay : before.end }
  }
  const start = parseLocalDay(range.start)
  const end = parseLocalDay(range.end)
  const days = differenceInCalendarDays(end, start) + 1
  const prevEnd = subDays(start, 1)
  const prevStart = subDays(prevEnd, days - 1)
  return { start: dayKey(prevStart), end: dayKey(prevEnd) }
}

function monthToRange(month: string): StatsRange {
  return monthRange(month)
}

function inStatsRange(isoDate: string, range: StatsRange): boolean {
  return isInRange(isoDate, range.start, range.end)
}

function earliestDay(transactions: Transaction[], fallback = new Date()): Date {
  let min: string | null = null
  for (const t of transactions) {
    const d = t.date.slice(0, 10)
    if (!min || d < min) min = d
  }
  return min ? parseLocalDay(min) : fallback
}

export interface MonthSummary {
  month: string
  income: number
  expense: number
  net: number
  /** True even when earlier overspending has used up the whole total. */
  hasBudgets: boolean
  budgetTotal: number
  budgetSpent: number
  leftToSpend: number
}

export function summarizeMonth(
  transactions: Transaction[],
  budgets: Budget[],
  month = monthKey(),
): MonthSummary {
  const monthTx = transactions.filter((t) => isInMonth(t.date, month))
  let income = 0
  let expense = 0
  for (const t of monthTx) {
    if (t.type === 'income') income += t.amount
    if (t.type === 'expense') expense += t.amount
  }
  const monthBudgets = budgets.filter((b) => b.month === month)
  const budgetTotal = monthBudgets.reduce(
    (s, b) => s + Math.max(0, b.limitAmount + rolloverFor(budgets, transactions, b)),
    0,
  )
  const budgetCategoryIds = new Set(monthBudgets.map((b) => b.categoryId))
  let budgetSpent = 0
  for (const t of monthTx) {
    if (t.type !== 'expense') continue
    for (const p of flattenTransactionSplits(t)) {
      if (p.categoryId && budgetCategoryIds.has(p.categoryId)) {
        budgetSpent += p.amount
      }
    }
  }

  const hasBudgets = monthBudgets.length > 0
  // Remaining can go negative (overspend). Do not clamp to 0.
  const leftToSpend = hasBudgets ? budgetTotal - budgetSpent : income - expense

  return {
    month,
    income,
    expense,
    net: income - expense,
    hasBudgets,
    budgetTotal,
    budgetSpent,
    leftToSpend,
  }
}

/**
 * What the month after `month` will have budgeted, or null if that cannot be known
 * yet: with rollover it depends on spending that has not happened.
 */
export function carriedLimit(budgets: Budget[], month: string): number | null {
  const next = budgets.filter((b) => previousMonthKey(b.month) === month)
  const rows = next.length ? next : budgets.filter((b) => b.month === month)
  if (!rows.length || rows.some((b) => b.rollover)) return null
  return rows.reduce((s, b) => s + b.limitAmount, 0)
}

export interface CategorySpend {
  categoryId: string
  name: string
  color: string
  amount: number
  percent: number
}

export function spendByCategory(
  transactions: Transaction[],
  categories: Category[],
  month = monthKey(),
): CategorySpend[] {
  return spendByCategoryInRange(transactions, categories, monthToRange(month))
}

export function spendByCategoryInRange(
  transactions: Transaction[],
  categories: Category[],
  range: StatsRange,
): CategorySpend[] {
  const map = new Map<string, number>()
  for (const t of transactions) {
    if (t.type !== 'expense' || !inStatsRange(t.date, range)) continue
    for (const p of flattenTransactionSplits(t)) {
      if (!p.categoryId) continue
      map.set(p.categoryId, (map.get(p.categoryId) ?? 0) + p.amount)
    }
  }
  const total = [...map.values()].reduce((a, b) => a + b, 0) || 1
  const catMap = Object.fromEntries(categories.map((c) => [c.id, c]))
  return [...map.entries()]
    .map(([categoryId, amount]) => {
      const cat = catMap[categoryId]
      return {
        categoryId,
        name: cat?.name ?? 'Unknown',
        color: cat?.color ?? '#6c757d',
        amount,
        percent: (amount / total) * 100,
      }
    })
    .sort((a, b) => b.amount - a.amount)
}

export interface SubcategorySpend {
  subcategoryId: string
  name: string
  amount: number
  percent: number
  txCount: number
}

export interface DetailedCategorySpend extends CategorySpend {
  icon?: string
  txCount: number
  subcategories: SubcategorySpend[]
}

export function detailedSpendByCategoryInRange(
  transactions: Transaction[],
  categories: Category[],
  range: StatsRange,
): DetailedCategorySpend[] {
  const catMap = Object.fromEntries(categories.map((c) => [c.id, c]))
  const catAmountMap = new Map<string, number>()
  const catTxCountMap = new Map<string, number>()
  const subMap = new Map<string, Map<string, { amount: number; txCount: number }>>()

  for (const t of transactions) {
    if (t.type !== 'expense' || !inStatsRange(t.date, range)) continue

    const parts = flattenTransactionSplits(t)
    for (const p of parts) {
      if (!p.categoryId) continue
      catAmountMap.set(p.categoryId, (catAmountMap.get(p.categoryId) ?? 0) + p.amount)
      catTxCountMap.set(p.categoryId, (catTxCountMap.get(p.categoryId) ?? 0) + 1)

      if (p.subcategoryId) {
        if (!subMap.has(p.categoryId)) {
          subMap.set(p.categoryId, new Map())
        }
        const catSubs = subMap.get(p.categoryId)!
        const curSub = catSubs.get(p.subcategoryId) ?? { amount: 0, txCount: 0 }
        curSub.amount += p.amount
        curSub.txCount += 1
        catSubs.set(p.subcategoryId, curSub)
      }
    }
  }

  const total = [...catAmountMap.values()].reduce((a, b) => a + b, 0) || 1

  return [...catAmountMap.entries()]
    .map(([categoryId, amount]) => {
      const cat = catMap[categoryId]
      const txCount = catTxCountMap.get(categoryId) ?? 0
      const subEntries = subMap.get(categoryId)

      const subcategories: SubcategorySpend[] = []
      if (subEntries && cat?.subcategories?.length) {
        const subNameMap = Object.fromEntries(cat.subcategories.map((s) => [s.id, s.name]))
        for (const [subId, subData] of subEntries.entries()) {
          const subName = subNameMap[subId] ?? 'Other'
          subcategories.push({
            subcategoryId: subId,
            name: subName,
            amount: subData.amount,
            percent: amount > 0 ? (subData.amount / amount) * 100 : 0,
            txCount: subData.txCount,
          })
        }
        subcategories.sort((a, b) => b.amount - a.amount)
      }

      return {
        categoryId,
        name: cat?.name ?? 'Unknown',
        color: cat?.color ?? '#6c757d',
        icon: cat?.icon,
        amount,
        percent: (amount / total) * 100,
        txCount,
        subcategories,
      }
    })
    .sort((a, b) => b.amount - a.amount)
}

export function transactionsForCategoryInRange(
  transactions: Transaction[],
  categoryId: string,
  range: StatsRange,
  subcategoryId?: string,
): Transaction[] {
  return transactions
    .filter((t) => {
      if (t.type !== 'expense' || !inStatsRange(t.date, range)) return false
      const parts = flattenTransactionSplits(t)
      return parts.some(
        (p) =>
          p.categoryId === categoryId &&
          (!subcategoryId || p.subcategoryId === subcategoryId),
      )
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}

export interface DaySpend {
  date: string
  label: string
  expense: number
  income: number
  net?: number
}

export interface BudgetProgressRow {
  budget: Budget
  category: Category
  spent: number
  remaining: number
  percent: number
  rollover: number
  effectiveLimit: number
}

/** Unspent (or overspent) money carried into `budget` from the months before it. */
function rolloverFor(budgets: Budget[], transactions: Transaction[], budget: Budget): number {
  if (!budget.rollover) return 0
  let total = 0
  let checkMonth = previousMonthKey(budget.month)
  for (;;) {
    const pb = budgets.find((b) => b.month === checkMonth && b.categoryId === budget.categoryId)
    if (!pb) break
    let spent = 0
    for (const t of transactions) {
      if (t.type !== 'expense' || !isInMonth(t.date, checkMonth)) continue
      for (const p of flattenTransactionSplits(t)) {
        if (p.categoryId === budget.categoryId) spent += p.amount
      }
    }
    total += pb.limitAmount - spent
    if (!pb.rollover) break
    checkMonth = previousMonthKey(checkMonth)
  }
  return total
}

export function budgetProgress(
  budgets: Budget[],
  transactions: Transaction[],
  categories: Category[],
  month = monthKey(),
  rolloverEnabled = true,
): BudgetProgressRow[] {
  const catMap = Object.fromEntries(categories.map((c) => [c.id, c]))
  return budgets
    .filter((b) => b.month === month)
    .map((budget) => {
      let spent = 0
      for (const t of transactions) {
        if (t.type === 'expense' && isInMonth(t.date, month)) {
          for (const p of flattenTransactionSplits(t)) {
            if (p.categoryId === budget.categoryId) {
              spent += p.amount
            }
          }
        }
      }
      const category = catMap[budget.categoryId]
      if (!category) return null

      const rollover = rolloverEnabled ? rolloverFor(budgets, transactions, budget) : 0

      const effectiveLimit = Math.max(0, budget.limitAmount + rollover)
      const remaining = effectiveLimit - spent
      const percent =
        effectiveLimit > 0
          ? Math.min(100, (spent / effectiveLimit) * 100)
          : budget.limitAmount > 0
            ? Math.min(100, (spent / budget.limitAmount) * 100)
            : 0

      return {
        budget,
        category,
        spent,
        remaining,
        percent,
        rollover,
        effectiveLimit,
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.percent - a.percent)
}

export interface AccountMonthStat {
  account: Account
  income: number
  expense: number
  transferIn: number
  transferOut: number
  net: number
}

export function accountStatsInMonth(
  transactions: Transaction[],
  accounts: Account[],
  month = monthKey(),
): AccountMonthStat[] {
  return accountStatsInRange(transactions, accounts, monthToRange(month))
}

export function accountStatsInRange(
  transactions: Transaction[],
  accounts: Account[],
  range: StatsRange,
): AccountMonthStat[] {
  return accounts
    .filter((a) => !a.archived)
    .map((account) => {
      let income = 0
      let expense = 0
      let transferIn = 0
      let transferOut = 0
      for (const t of transactions) {
        if (!inStatsRange(t.date, range)) continue
        if (t.type === 'income' && t.accountId === account.id) income += t.amount
        if (t.type === 'expense' && t.accountId === account.id) expense += t.amount
        if (t.type === 'transfer') {
          if (t.accountId === account.id) transferOut += t.amount
          if (t.toAccountId === account.id) transferIn += t.amount
        }
      }
      return {
        account,
        income,
        expense,
        transferIn,
        transferOut,
        net: income - expense + transferIn - transferOut,
      }
    })
}

export interface MonthInsights {
  txCount: number
  expenseCount: number
  avgExpense: number
  avgDaily: number
  projected: number
  day: number
  daysInMonth: number
  daysLeft: number
  savingsRate: number | null
  lastExpense: number
  delta: number
  deltaPct: number | null
  largest: {
    amount: number
    categoryName: string
    categoryId?: string
    date: string
    note: string
  } | null
  weekdayExpense: number
  weekendExpense: number
}

export function buildMonthInsights(
  transactions: Transaction[],
  categories: Category[],
  month = monthKey(),
  now = new Date(),
): MonthInsights {
  const monthTx = transactions.filter((t) => isInMonth(t.date, month))
  const expenses = monthTx.filter((t) => t.type === 'expense')
  const income = monthTx
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0)
  const expense = expenses.reduce((s, t) => s + t.amount, 0)

  const [y, m] = month.split('-').map(Number)
  const monthDate = new Date(y!, m! - 1, 1)
  const daysInMonth = daysInMonthKey(month)
  const isCurrent = monthKey(now) === month
  const elapsed = differenceInCalendarDays(now, parseLocalDay(monthRange(month).start)) + 1
  const day = isCurrent ? Math.min(Math.max(1, elapsed), daysInMonth) : daysInMonth
  const daysLeft = Math.max(0, daysInMonth - day)
  const avgDaily = day > 0 ? Math.round(expense / day) : 0
  const projected = avgDaily * daysInMonth
  const savingsRate = income > 0 ? ((income - expense) / income) * 100 : null

  const prevKey = monthKey(subMonths(monthDate, 1))
  const lastExpense = transactions
    .filter((t) => t.type === 'expense' && isInMonth(t.date, prevKey))
    .reduce((s, t) => s + t.amount, 0)
  const delta = expense - lastExpense
  const deltaPct = lastExpense > 0 ? (delta / lastExpense) * 100 : null

  const catMap = Object.fromEntries(categories.map((c) => [c.id, c]))
  let largest: MonthInsights['largest'] = null
  for (const t of expenses) {
    if (!largest || t.amount > largest.amount) {
      largest = {
        amount: t.amount,
        categoryName: (t.categoryId && catMap[t.categoryId]?.name) || '',
        categoryId: t.categoryId,
        date: t.date,
        note: t.note,
      }
    }
  }

  let weekdayExpense = 0
  let weekendExpense = 0
  for (const t of expenses) {
    const dow = getDay(parseLocalDay(t.date))
    if (dow === 0 || dow === 6) weekendExpense += t.amount
    else weekdayExpense += t.amount
  }

  return {
    txCount: monthTx.length,
    expenseCount: expenses.length,
    avgExpense: expenses.length ? Math.round(expense / expenses.length) : 0,
    avgDaily,
    projected,
    day,
    daysInMonth,
    daysLeft,
    savingsRate,
    lastExpense,
    delta,
    deltaPct,
    largest,
    weekdayExpense,
    weekendExpense,
  }
}

export function formatTxDate(iso: string, locale = 'en'): string {
  try {
    return shortDayLabel(iso, locale)
  } catch {
    return iso
  }
}

export interface RangeSummary {
  income: number
  expense: number
  net: number
}

export function summarizeRange(transactions: Transaction[], range: StatsRange): RangeSummary {
  let income = 0
  let expense = 0
  for (const t of transactions) {
    if (!inStatsRange(t.date, range)) continue
    if (t.type === 'income') income += t.amount
    if (t.type === 'expense') expense += t.amount
  }
  return { income, expense, net: income - expense }
}

export type SeriesBucket = 'day' | 'week' | 'month'

export function spendSeries(
  transactions: Transaction[],
  range: StatsRange,
  bucket: SeriesBucket,
  locale = 'en',
): DaySpend[] {
  const start = range.start ? parseLocalDay(range.start) : earliestDay(transactions)
  const end = parseLocalDay(range.end)
  if (end < start) return []

  const byKey = new Map<string, { expense: number; income: number }>()
  for (const t of transactions) {
    if (!inStatsRange(t.date, range)) continue
    const key =
      bucket === 'month'
        ? t.date.slice(0, 7)
        : bucket === 'week'
          ? dayKey(startOfWeek(parseLocalDay(t.date), { weekStartsOn: 0 }))
          : t.date.slice(0, 10)
    const cur = byKey.get(key) ?? { expense: 0, income: 0 }
    if (t.type === 'expense') cur.expense += t.amount
    if (t.type === 'income') cur.income += t.amount
    byKey.set(key, cur)
  }

  if (bucket === 'month') {
    return eachMonthOfInterval({ start, end }).map((d) => {
      const key = format(d, 'yyyy-MM')
      const v = byKey.get(key) ?? { expense: 0, income: 0 }
      return {
        date: key,
        label: shortMonthLabel(d, locale),
        expense: v.expense,
        income: v.income,
        net: v.income - v.expense,
      }
    })
  }

  if (bucket === 'week') {
    return eachWeekOfInterval({ start, end }, { weekStartsOn: 0 }).map((d) => {
      const key = dayKey(d)
      const v = byKey.get(key) ?? { expense: 0, income: 0 }
      return {
        date: key,
        label: shortDayLabel(key, locale),
        expense: v.expense,
        income: v.income,
        net: v.income - v.expense,
      }
    })
  }

  return eachDayOfInterval({ start, end }).map((d) => {
    const key = dayKey(d)
    const v = byKey.get(key) ?? { expense: 0, income: 0 }
    return {
      date: key,
      label: shortDayLabel(key, locale),
      expense: v.expense,
      income: v.income,
      net: v.income - v.expense,
    }
  })
}

export interface RangeInsights {
  txCount: number
  expenseCount: number
  avgExpense: number
  avgDaily: number
  days: number
  savingsRate: number | null
  lastExpense: number
  delta: number
  deltaPct: number | null
  largest: MonthInsights['largest']
  weekdayExpense: number
  weekendExpense: number
}

export function buildRangeInsights(
  transactions: Transaction[],
  categories: Category[],
  range: StatsRange,
): RangeInsights {
  const inRangeTx = transactions.filter((t) => inStatsRange(t.date, range))
  const expenses = inRangeTx.filter((t) => t.type === 'expense')
  const income = inRangeTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const expense = expenses.reduce((s, t) => s + t.amount, 0)

  const end = parseLocalDay(range.end)
  const start = range.start ? parseLocalDay(range.start) : earliestDay(inRangeTx, end)
  const days = Math.max(1, differenceInCalendarDays(end, start) + 1)
  const avgDaily = Math.round(expense / days)
  const savingsRate = income > 0 ? ((income - expense) / income) * 100 : null

  const prev = previousEquivalentRange(range)
  const lastExpense = prev
    ? transactions
        .filter((t) => t.type === 'expense' && inStatsRange(t.date, prev))
        .reduce((s, t) => s + t.amount, 0)
    : 0
  const delta = expense - lastExpense
  const deltaPct = lastExpense > 0 ? (delta / lastExpense) * 100 : null

  const catMap = Object.fromEntries(categories.map((c) => [c.id, c]))
  let largest: RangeInsights['largest'] = null
  for (const t of expenses) {
    if (!largest || t.amount > largest.amount) {
      largest = {
        amount: t.amount,
        categoryName: (t.categoryId && catMap[t.categoryId]?.name) || '',
        categoryId: t.categoryId,
        date: t.date,
        note: t.note,
      }
    }
  }

  let weekdayExpense = 0
  let weekendExpense = 0
  for (const t of expenses) {
    const dow = getDay(parseLocalDay(t.date))
    if (dow === 0 || dow === 6) weekendExpense += t.amount
    else weekdayExpense += t.amount
  }

  return {
    txCount: inRangeTx.length,
    expenseCount: expenses.length,
    avgExpense: expenses.length ? Math.round(expense / expenses.length) : 0,
    avgDaily,
    days,
    savingsRate,
    lastExpense,
    delta,
    deltaPct,
    largest,
    weekdayExpense,
    weekendExpense,
  }
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4

export interface CalendarDay {
  date: string
  count: number
  expense: number
  income: number
  level: HeatLevel
  future: boolean
}

export interface CalendarMonthLabel {
  weekIndex: number
  label: string
}

export interface ActivityHeatmap {
  days: CalendarDay[]
  weeks: number
  activeDays: number
  maxCount: number
  monthLabels: CalendarMonthLabel[]
  start: string
  end: string
}

function heatLevel(count: number): HeatLevel {
  if (count <= 0) return 0
  if (count === 1) return 1
  if (count <= 3) return 2
  if (count <= 6) return 3
  return 4
}

export function activityHeatmap(
  transactions: Transaction[],
  locale = 'en',
  now = new Date(),
  weekCount = 53,
): ActivityHeatmap {
  const today = startOfDay(now)
  const thisWeekStart = startOfWeek(today, { weekStartsOn: 0 })
  const calendarEnd = endOfWeek(today, { weekStartsOn: 0 })
  const calendarStart = startOfWeek(subWeeks(thisWeekStart, weekCount - 1), { weekStartsOn: 0 })
  const interval = eachDayOfInterval({ start: calendarStart, end: calendarEnd })

  const byDay = new Map<string, { count: number; expense: number; income: number }>()
  for (const t of transactions) {
    const key = t.date.slice(0, 10)
    const cur = byDay.get(key) ?? { count: 0, expense: 0, income: 0 }
    cur.count += 1
    if (t.type === 'expense') cur.expense += t.amount
    if (t.type === 'income') cur.income += t.amount
    byDay.set(key, cur)
  }

  let maxCount = 0
  for (const v of byDay.values()) maxCount = Math.max(maxCount, v.count)

  const days: CalendarDay[] = interval.map((d) => {
    const key = dayKey(d)
    const v = byDay.get(key) ?? { count: 0, expense: 0, income: 0 }
    return {
      date: key,
      count: v.count,
      expense: v.expense,
      income: v.income,
      level: heatLevel(v.count),
      future: d > today,
    }
  })

  const weeks = Math.ceil(days.length / 7)
  const monthLabels: CalendarMonthLabel[] = []
  for (let i = 0; i < weeks; i++) {
    const slice = days.slice(i * 7, i * 7 + 7)
    const firstOfMonth = slice.find((d) => d.date.endsWith('-01'))
    if (i === 0 || firstOfMonth) {
      const anchor = firstOfMonth ?? slice[0]
      if (!anchor) continue
      const prev = monthLabels[monthLabels.length - 1]
      if (prev && i - prev.weekIndex < 2) continue
      monthLabels.push({
        weekIndex: i,
        label: shortMonthLabel(parseLocalDay(anchor.date), locale),
      })
    }
  }

  return {
    days,
    weeks,
    activeDays: days.filter((d) => d.count > 0).length,
    maxCount,
    monthLabels,
    start: dayKey(calendarStart),
    end: dayKey(today),
  }
}

export interface CategoryDelta {
  categoryId: string
  name: string
  color: string
  current: number
  previous: number
  delta: number
}

export function categorySpendDeltas(
  transactions: Transaction[],
  categories: Category[],
  range: StatsRange,
): CategoryDelta[] {
  const prev = previousEquivalentRange(range)
  const currentRows = spendByCategoryInRange(transactions, categories, range)
  const prevRows = prev ? spendByCategoryInRange(transactions, categories, prev) : []
  const prevMap = new Map(prevRows.map((row) => [row.categoryId, row]))
  const seen = new Set<string>()
  const out: CategoryDelta[] = []

  for (const row of currentRows) {
    seen.add(row.categoryId)
    const previous = prevMap.get(row.categoryId)?.amount ?? 0
    out.push({
      categoryId: row.categoryId,
      name: row.name,
      color: row.color,
      current: row.amount,
      previous,
      delta: row.amount - previous,
    })
  }
  for (const row of prevRows) {
    if (seen.has(row.categoryId)) continue
    out.push({
      categoryId: row.categoryId,
      name: row.name,
      color: row.color,
      current: 0,
      previous: row.amount,
      delta: -row.amount,
    })
  }
  return out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
}

export interface SpendAnomaly {
  transaction: Transaction
  categoryId: string
  categoryName: string
  categoryColor: string
  /** Rounded mean amount for that category in the range, for comparison. */
  typicalAmount: number
}

/**
 * Flags single transactions that are statistical outliers within their own
 * category (amount well above that category's mean for the range) — a
 * lightweight, fully local stand-in for anomaly-detection style alerting.
 * Needs at least 4 transactions in a category to have a meaningful mean/stdev.
 */
export function detectSpendAnomalies(
  transactions: Transaction[],
  categories: Category[],
  range: StatsRange,
): SpendAnomaly[] {
  const catMap = Object.fromEntries(categories.map((c) => [c.id, c]))
  const byCategory = new Map<string, Transaction[]>()
  for (const t of transactions) {
    if (t.type !== 'expense' || !t.categoryId || !inStatsRange(t.date, range)) continue
    const list = byCategory.get(t.categoryId)
    if (list) list.push(t)
    else byCategory.set(t.categoryId, [t])
  }

  const anomalies: SpendAnomaly[] = []
  for (const [categoryId, txs] of byCategory) {
    if (txs.length < 4) continue
    const mean = txs.reduce((s, t) => s + t.amount, 0) / txs.length
    const variance = txs.reduce((s, t) => s + (t.amount - mean) ** 2, 0) / txs.length
    const stdDev = Math.sqrt(variance)
    if (stdDev <= 0) continue
    for (const t of txs) {
      if (t.amount > mean + 2 * stdDev && t.amount > mean * 1.8) {
        anomalies.push({
          transaction: t,
          categoryId,
          categoryName: catMap[categoryId]?.name ?? '',
          categoryColor: catMap[categoryId]?.color ?? '#6c757d',
          typicalAmount: Math.round(mean),
        })
      }
    }
  }
  return anomalies.sort((a, b) => b.transaction.amount - a.transaction.amount)
}

export type InsightTone = 'good' | 'warn' | 'neutral'
export type InsightKind =
  | 'spentLess'
  | 'spentMore'
  | 'spentSame'
  | 'firstStretch'
  | 'keptIncome'
  | 'outspentIncome'
  | 'topShare'
  | 'weekendSkew'
  | 'weekdaySkew'
  | 'largest'
  | 'budgetOver'
  | 'peakBucket'
  | 'categoryRise'
  | 'categoryDrop'
  | 'unusualSpend'

export interface InsightCard {
  kind: InsightKind
  tone: InsightTone
  score: number
  pct?: number
  amount?: number
  categoryId?: string
  categoryName?: string
  categoryColor?: string
  note?: string
  date?: string
  label?: string
}

const HERO_ORDER: InsightKind[] = [
  'spentLess',
  'spentMore',
  'spentSame',
  'outspentIncome',
  'keptIncome',
  'topShare',
  'firstStretch',
]

export function selectHeroCard(cards: InsightCard[]): InsightCard | null {
  for (const kind of HERO_ORDER) {
    const found = cards.find((card) => card.kind === kind)
    if (found) return found
  }
  return cards[0] ?? null
}

export function buildInsightCards(
  transactions: Transaction[],
  categories: Category[],
  budgets: Budget[],
  range: StatsRange,
  series: DaySpend[],
  month = monthKey(),
): InsightCard[] {
  const extra = buildRangeInsights(transactions, categories, range)
  const summary = summarizeRange(transactions, range)
  const byCat = spendByCategoryInRange(transactions, categories, range)
  const cards: InsightCard[] = []

  if (extra.lastExpense <= 0 && summary.expense > 0) {
    cards.push({ kind: 'firstStretch', tone: 'neutral', score: 60, amount: summary.expense })
  } else if (extra.lastExpense > 0) {
    const pct = extra.deltaPct ?? 0
    if (Math.abs(pct) < 0.8) {
      cards.push({ kind: 'spentSame', tone: 'neutral', score: 58, pct: 0, amount: summary.expense })
    } else if (pct > 0) {
      cards.push({
        kind: 'spentMore',
        tone: 'warn',
        score: 72 + Math.min(28, Math.abs(pct)),
        pct: Math.abs(pct),
        amount: summary.expense,
      })
    } else {
      cards.push({
        kind: 'spentLess',
        tone: 'good',
        score: 72 + Math.min(28, Math.abs(pct)),
        pct: Math.abs(pct),
        amount: summary.expense,
      })
    }
  }

  if (extra.savingsRate != null) {
    if (extra.savingsRate >= 0) {
      cards.push({
        kind: 'keptIncome',
        tone: extra.savingsRate >= 10 ? 'good' : 'neutral',
        score: 52 + Math.min(28, extra.savingsRate),
        pct: extra.savingsRate,
      })
    } else {
      cards.push({
        kind: 'outspentIncome',
        tone: 'warn',
        score: 88,
        pct: Math.abs(extra.savingsRate),
        amount: Math.abs(summary.net),
      })
    }
  }

  const top = byCat[0]
  if (top && top.percent >= 28) {
    cards.push({
      kind: 'topShare',
      tone: top.percent >= 55 ? 'warn' : 'neutral',
      score: Math.round(top.percent),
      pct: top.percent,
      amount: top.amount,
      categoryId: top.categoryId,
      categoryName: top.name,
      categoryColor: top.color,
    })
  }

  const weekTotal = extra.weekdayExpense + extra.weekendExpense
  if (weekTotal > 0) {
    const weekendPct = (extra.weekendExpense / weekTotal) * 100
    const weekdayPct = 100 - weekendPct
    if (weekendPct >= 58) {
      cards.push({
        kind: 'weekendSkew',
        tone: 'neutral',
        score: Math.round(weekendPct),
        pct: weekendPct,
        amount: extra.weekendExpense,
      })
    } else if (weekdayPct >= 72) {
      cards.push({
        kind: 'weekdaySkew',
        tone: 'neutral',
        score: Math.round(weekdayPct),
        pct: weekdayPct,
        amount: extra.weekdayExpense,
      })
    }
  }

  if (extra.largest) {
    cards.push({
      kind: 'largest',
      tone: 'neutral',
      score: 44,
      amount: extra.largest.amount,
      categoryId: extra.largest.categoryId,
      categoryName: extra.largest.categoryName,
      date: extra.largest.date,
      note: extra.largest.note,
    })
  }

  const worstBudget = budgetProgress(budgets, transactions, categories, month).find(
    (row) => row.remaining < 0,
  )
  if (worstBudget) {
    cards.push({
      kind: 'budgetOver',
      tone: 'warn',
      score: 86,
      pct: worstBudget.percent,
      amount: Math.abs(worstBudget.remaining),
      categoryId: worstBudget.category.id,
      categoryName: worstBudget.category.name,
      categoryColor: worstBudget.category.color,
    })
  }

  if (series.length >= 3) {
    const peak = series.reduce((best, row) => (row.expense > best.expense ? row : best))
    const avg = series.reduce((sum, row) => sum + row.expense, 0) / series.length
    if (peak.expense > 0 && peak.expense > avg * 1.45) {
      cards.push({
        kind: 'peakBucket',
        tone: 'neutral',
        score: 36,
        amount: peak.expense,
        date: peak.date,
        label: peak.label,
      })
    }
  }

  const topAnomaly = detectSpendAnomalies(transactions, categories, range)[0]
  if (topAnomaly) {
    cards.push({
      kind: 'unusualSpend',
      tone: 'warn',
      score: 80,
      amount: topAnomaly.transaction.amount,
      categoryId: topAnomaly.categoryId,
      categoryName: topAnomaly.categoryName,
      categoryColor: topAnomaly.categoryColor,
      note: topAnomaly.transaction.note,
      date: topAnomaly.transaction.date,
    })
  }

  const move = categorySpendDeltas(transactions, categories, range)[0]
  if (move && extra.lastExpense > 0 && Math.abs(move.delta) >= summary.expense * 0.08) {
    cards.push({
      kind: move.delta > 0 ? 'categoryRise' : 'categoryDrop',
      tone: move.delta > 0 ? 'warn' : 'good',
      score: Math.min(82, Math.round((Math.abs(move.delta) / Math.max(summary.expense, 1)) * 100) + 40),
      amount: Math.abs(move.delta),
      categoryId: move.categoryId,
      categoryName: move.name,
      categoryColor: move.color,
    })
  }

  return cards.sort((a, b) => b.score - a.score)
}

/* ==========================================================================
   Executive Financial KPIs & Pacing Engine (Phase 1)
   ========================================================================== */

export interface ExecutiveKpis {
  savingsRate: {
    pct: number
    tone: 'good' | 'neutral' | 'warn'
  }
  dailyBurn: {
    currentDaily: number
    priorDaily: number
    deltaPct: number
  }
  projectedSpend: {
    projectedAmount: number
    daysRemaining: number
  }
  essentialRatio: {
    essentialPct: number
    discretionaryPct: number
    essentialAmount: number
    discretionaryAmount: number
  }
}

const ESSENTIAL_ICONS = new Set([
  'utensils',
  'car',
  'home',
  'receipt',
  'heart-pulse',
  'shield',
  'bus',
  'train',
  'fuel',
  'zap',
  'graduation-cap',
])

export function isEssentialCategory(category: Category | null | undefined): boolean {
  if (!category) return false
  if (category.kind !== 'expense') return false
  if (category.icon && ESSENTIAL_ICONS.has(category.icon)) return true
  const lower = category.name.toLowerCase()
  const essentialKeywords = [
    'food',
    'grocer',
    'transport',
    'hous',
    'bill',
    'health',
    'utilit',
    'rent',
    'medic',
    'продукт',
    'транспорт',
    'жиль',
    'коммун',
    'здоров',
    'аптек',
    'хӯрок',
    'нақлиёт',
    'манзил',
    'ҳисоб',
    'саломат',
  ]
  return essentialKeywords.some((k) => lower.includes(k))
}

export function computeExecutiveKpis(
  transactions: Transaction[],
  categories: Category[],
  range: StatsRange,
  priorRange: StatsRange | null = null,
  referenceDate = new Date(),
): ExecutiveKpis {
  const categoryMap = new Map<string, Category>(categories.map((c) => [c.id, c]))

  let income = 0
  let expense = 0
  let essentialAmount = 0
  let discretionaryAmount = 0

  for (const t of transactions) {
    if (!inStatsRange(t.date, range)) continue
    if (t.type === 'income') {
      income += t.amount
    } else if (t.type === 'expense') {
      expense += t.amount
      for (const p of flattenTransactionSplits(t)) {
        const cat = p.categoryId ? categoryMap.get(p.categoryId) : null
        if (isEssentialCategory(cat)) {
          essentialAmount += p.amount
        } else {
          discretionaryAmount += p.amount
        }
      }
    }
  }

  // 1. Savings Rate
  let savingsPct = 0
  let tone: 'good' | 'neutral' | 'warn' = 'neutral'
  if (income > 0) {
    savingsPct = Math.round(((income - expense) / income) * 100)
    tone = savingsPct >= 20 ? 'good' : savingsPct >= 0 ? 'neutral' : 'warn'
  } else if (expense > 0) {
    savingsPct = -100
    tone = 'warn'
  } else {
    savingsPct = 0
    tone = 'neutral'
  }

  // 2. Cycle Span & Elapsed Days
  const startDate = range.start ? parseLocalDay(range.start) : earliestDay(transactions, referenceDate)
  const endDate = parseLocalDay(range.end)
  const totalDays = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)

  const refDay = startOfDay(referenceDate)
  let elapsed = totalDays
  if (refDay < startDate) {
    elapsed = 1
  } else if (refDay <= endDate) {
    elapsed = Math.max(1, differenceInCalendarDays(refDay, startDate) + 1)
  }

  const daysRemaining = Math.max(0, totalDays - elapsed)
  const currentDaily = Math.round(expense / elapsed)

  // 3. Prior Range Daily Comparison
  let priorDaily = 0
  let deltaPct = 0
  if (priorRange && priorRange.start) {
    let priorExpense = 0
    for (const t of transactions) {
      if (inStatsRange(t.date, priorRange) && t.type === 'expense') {
        priorExpense += t.amount
      }
    }
    const priorStart = parseLocalDay(priorRange.start)
    const priorEnd = parseLocalDay(priorRange.end)
    const priorDays = Math.max(1, differenceInCalendarDays(priorEnd, priorStart) + 1)
    priorDaily = Math.round(priorExpense / priorDays)
    if (priorDaily > 0) {
      deltaPct = Math.round(((currentDaily - priorDaily) / priorDaily) * 100)
    } else if (currentDaily > 0) {
      deltaPct = 100
    }
  }

  // 4. Projected Spend
  const projectedAmount = daysRemaining > 0 ? expense + currentDaily * daysRemaining : expense

  // 5. Essential vs Discretionary
  const totalCatExpense = essentialAmount + discretionaryAmount
  let essentialPct = 0
  let discretionaryPct = 0
  if (totalCatExpense > 0) {
    essentialPct = Math.round((essentialAmount / totalCatExpense) * 100)
    discretionaryPct = 100 - essentialPct
  }

  return {
    savingsRate: {
      pct: savingsPct,
      tone,
    },
    dailyBurn: {
      currentDaily,
      priorDaily,
      deltaPct,
    },
    projectedSpend: {
      projectedAmount,
      daysRemaining,
    },
    essentialRatio: {
      essentialPct,
      discretionaryPct,
      essentialAmount,
      discretionaryAmount,
    },
  }
}

// ─── Phase 3: Budget Runway & Burn-Rate Gauge ─────────────────────────

export type RunwaySeverity = 'on-track' | 'at-risk' | 'over-budget'

export interface BudgetRunwayCategory {
  categoryId: string
  categoryName: string
  categoryColor: string
  categoryIcon: string
  limitAmount: number
  spentAmount: number
  remaining: number
  /** 0–100+  (can exceed 100 when overbudget) */
  spentPercent: number
  /** Expected spend % based on elapsed cycle days (0–100) */
  idealPercent: number
  /** How far ahead/behind the user is:  spentPercent – idealPercent */
  pacingDelta: number
  severity: RunwaySeverity
  /** Estimated day the budget runs out (1-based from cycle start), null if pace ≤ 0 */
  projectedExhaustionDay: number | null
}

export interface BudgetRunway {
  /** Current month key this snapshot applies to */
  month: string
  /** Day of cycle elapsed (1-based) */
  elapsedDays: number
  /** Total days in the cycle */
  totalDays: number
  /** 0–100: elapsed % of the cycle */
  elapsedPercent: number
  /** Per-category runway breakdown, sorted worst-first */
  categories: BudgetRunwayCategory[]
  /** Overall budget spend / total limit (0–100+) */
  overallSpentPercent: number
  /** Overall severity: worst of any category, or 'on-track' if none */
  overallSeverity: RunwaySeverity
}

/**
 * Classify how worried the user should be about a category's pace.
 *  - over-budget:  already spent more than limit
 *  - at-risk:      spending pace would exhaust the budget before end of cycle
 *  - on-track:     spending is at or below ideal linear pace
 */
function classifySeverity(spentPct: number, idealPct: number): RunwaySeverity {
  if (spentPct >= 100) return 'over-budget'
  // Running more than 15 pp ahead of ideal linear pace → at risk
  if (idealPct > 0 && spentPct > idealPct + 15) return 'at-risk'
  // Also at-risk if in first half but already past 60%
  if (idealPct < 50 && spentPct > 60) return 'at-risk'
  return 'on-track'
}

function worstSeverity(cats: BudgetRunwayCategory[]): RunwaySeverity {
  if (cats.some((c) => c.severity === 'over-budget')) return 'over-budget'
  if (cats.some((c) => c.severity === 'at-risk')) return 'at-risk'
  return 'on-track'
}

export function computeBudgetRunway(
  transactions: Transaction[],
  budgets: Budget[],
  categories: Category[],
  month = monthKey(),
  referenceDate = new Date(),
): BudgetRunway {
  const range = monthRange(month)
  const startDate = parseLocalDay(range.start)
  const endDate = parseLocalDay(range.end)
  const totalDays = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)
  const refDay = startOfDay(referenceDate)

  let elapsed: number
  if (refDay < startDate) {
    elapsed = 0
  } else if (refDay > endDate) {
    elapsed = totalDays
  } else {
    elapsed = differenceInCalendarDays(refDay, startDate) + 1
  }

  const elapsedPercent = Math.round((elapsed / totalDays) * 100)
  const idealPercent = elapsedPercent // linear pace

  const progress = budgetProgress(budgets, transactions, categories, month)
  const runwayCategories: BudgetRunwayCategory[] = progress.map((row) => {
    const limit = row.effectiveLimit
    const spentPct = limit > 0
      ? (row.spent / limit) * 100
      : (row.spent > 0 ? 100 : 0)
    const severity = classifySeverity(spentPct, idealPercent)

    // Projected exhaustion day: at current daily burn, when does the limit run out?
    let projectedExhaustionDay: number | null = null
    if (elapsed > 0 && row.spent > 0 && limit > 0 && spentPct < 100) {
      const dailyRate = row.spent / elapsed
      const daysToExhaust = Math.ceil(limit / dailyRate)
      projectedExhaustionDay = daysToExhaust <= totalDays ? daysToExhaust : null
    }

    return {
      categoryId: row.category.id,
      categoryName: row.category.name,
      categoryColor: row.category.color,
      categoryIcon: row.category.icon,
      limitAmount: limit,
      spentAmount: row.spent,
      remaining: row.remaining,
      spentPercent: Math.round(spentPct),
      idealPercent,
      pacingDelta: Math.round(spentPct - idealPercent),
      severity,
      projectedExhaustionDay,
    }
  })

  // Sort worst first: over-budget → at-risk → on-track, then by spentPercent desc
  const severityOrder: Record<RunwaySeverity, number> = {
    'over-budget': 0,
    'at-risk': 1,
    'on-track': 2,
  }
  runwayCategories.sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity] || b.spentPercent - a.spentPercent,
  )

  const totalLimit = runwayCategories.reduce((s, c) => s + c.limitAmount, 0)
  const totalSpent = runwayCategories.reduce((s, c) => s + c.spentAmount, 0)
  const overallSpentPct = totalLimit > 0 ? Math.round((totalSpent / totalLimit) * 100) : (totalSpent > 0 ? 100 : 0)

  return {
    month,
    elapsedDays: elapsed,
    totalDays,
    elapsedPercent,
    categories: runwayCategories,
    overallSpentPercent: overallSpentPct,
    overallSeverity: worstSeverity(runwayCategories),
  }
}

