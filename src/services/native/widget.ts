/**
 * Home-screen Android Widgets Synchronization Service.
 *
 * Writes plain, already-formatted display strings into the SharedPreferences file
 * used by @capacitor/preferences on Android ("CapacitorStorage") so native
 * AppWidgetProviders (BalanceWidgetProvider, QuickAddWidgetProvider, StreakWidgetProvider, BudgetWidgetProvider)
 * can read them directly without going through the WebView/Capacitor bridge.
 */
import { Preferences } from '@capacitor/preferences'
import { isNative } from '@/lib/platform'

const KEY_TOTAL_BALANCE = 'widget_total_balance'
const KEY_MONTH_SPEND = 'widget_month_spend'
const KEY_MONTH_INCOME = 'widget_month_income'
const KEY_CURRENCY_SYMBOL = 'widget_currency_symbol'
const KEY_STREAK_CURRENT = 'widget_streak_current'
const KEY_STREAK_ACTIVE_TODAY = 'widget_streak_active_today'
const KEY_BUDGET_SPENT = 'widget_budget_spent'
const KEY_BUDGET_LIMIT = 'widget_budget_limit'
const KEY_BUDGET_PERCENT = 'widget_budget_percent'
const KEY_BUDGET_STATUS = 'widget_budget_status'
const KEY_BUDGET_REMAINING = 'widget_budget_remaining'
const KEY_BUDGET_DAYS_LEFT = 'widget_budget_days_left'
const KEY_BUDGET_NEXT_LIMIT = 'widget_budget_next_limit'
const KEY_COMPUTED_DATE = 'widget_computed_date'
const KEY_CYCLE_END = 'widget_cycle_end'

export interface WidgetSyncData {
  /** Overall balance across all active accounts, in minor units (cents). */
  totalBalance: number
  /** This month's total spend, in minor units (cents). */
  monthSpend: number
  /** This month's total income, in minor units (cents). */
  monthIncome: number
  /** Currency symbol to prefix the formatted amounts with, e.g. "$". */
  currencySymbol: string
  /** Current consecutive active daily streak count. */
  streakCount: number
  /** Whether a transaction has already been logged today. */
  streakActiveToday: boolean
  /** Monthly budget total limit, in minor units (cents). Optional. */
  budgetLimit?: number
  /** Monthly budget spent amount, in minor units (cents). Optional. */
  budgetSpent?: number
  /** Monthly budget remaining amount, in minor units (cents). Optional. */
  budgetRemaining?: number
  /** Spend percentage 0..100. Optional. */
  budgetPercent?: number
  /** Budget status: 'on_track' | 'at_risk' | 'over'. Optional. */
  budgetStatus?: 'on_track' | 'at_risk' | 'over'
  /** Days left in current billing cycle / month. Optional. */
  budgetDaysLeft?: number
  /** Budget limit of the cycle after this one, in minor units, when it can be known. */
  budgetNextLimit?: number | null
  /** The day these figures were worked out, so a widget can tell they are old. */
  today?: string
  /** Last day of the budgeting month the month figures belong to. */
  cycleEnd?: string
  /** When true (PIN lock or privacy mode active), monetary figures are masked. */
  masked?: boolean
}

export interface WidgetBalanceData {
  /** This month's total spend, in minor units (cents). */
  monthSpend: number
  /** This month's total income, in minor units (cents). */
  monthIncome: number
  /** Currency symbol to prefix the formatted amounts with, e.g. "$". */
  currencySymbol: string
  masked?: boolean
}

const MASKED_AMOUNT = '••••'

function formatAmount(minorUnits: number): string {
  const value = Number.isFinite(minorUnits) ? Math.round(minorUnits) / 100 : 0
  return value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

/** Pure serializer for Android SharedPreferences widget entries. */
export function buildWidgetStorageEntries(data: WidgetSyncData): Record<string, string> {
  const masked = Boolean(data.masked)
  const entries: Record<string, string> = {
    [KEY_TOTAL_BALANCE]: masked ? MASKED_AMOUNT : formatAmount(data.totalBalance),
    [KEY_MONTH_SPEND]: masked ? MASKED_AMOUNT : formatAmount(data.monthSpend),
    [KEY_MONTH_INCOME]: masked ? MASKED_AMOUNT : formatAmount(data.monthIncome),
    [KEY_CURRENCY_SYMBOL]: masked ? '' : data.currencySymbol,
    [KEY_STREAK_CURRENT]: String(Math.max(0, data.streakCount)),
    [KEY_STREAK_ACTIVE_TODAY]: String(Boolean(data.streakActiveToday)),
  }

  if (data.today) entries[KEY_COMPUTED_DATE] = data.today
  if (data.cycleEnd) entries[KEY_CYCLE_END] = data.cycleEnd
  if (data.budgetSpent !== undefined) {
    entries[KEY_BUDGET_SPENT] = masked ? MASKED_AMOUNT : formatAmount(data.budgetSpent)
  }
  if (data.budgetLimit !== undefined) {
    entries[KEY_BUDGET_LIMIT] = masked ? MASKED_AMOUNT : formatAmount(data.budgetLimit)
  }
  if (data.budgetPercent !== undefined) {
    entries[KEY_BUDGET_PERCENT] = masked ? '0' : String(Math.round(data.budgetPercent))
  }
  if (data.budgetStatus !== undefined) {
    entries[KEY_BUDGET_STATUS] = masked ? 'on_track' : data.budgetStatus
  }
  if (data.budgetRemaining !== undefined) {
    entries[KEY_BUDGET_REMAINING] = masked ? MASKED_AMOUNT : formatAmount(data.budgetRemaining)
  }
  if (data.budgetDaysLeft !== undefined) {
    entries[KEY_BUDGET_DAYS_LEFT] = String(data.budgetDaysLeft)
  }
  // Always written, so a limit that is no longer known does not linger.
  entries[KEY_BUDGET_NEXT_LIMIT] =
    data.budgetNextLimit == null ? '' : masked ? MASKED_AMOUNT : formatAmount(data.budgetNextLimit)
  return entries
}

/**
 * Pushes full balance, expense, income, streak, and budget metrics to Android home-screen widgets.
 */
export async function updateAppWidgets(data: WidgetSyncData): Promise<void> {
  if (!isNative()) return
  try {
    const entries = buildWidgetStorageEntries(data)
    await Promise.all(
      Object.entries(entries).map(([key, value]) => Preferences.set({ key, value })),
    )
  } catch {
    // Preferences unavailable — widgets will retain last cached values
  }
}

/**
 * Backwards-compatible alias for updating balance figures.
 */
export async function updateBalanceWidget(data: WidgetBalanceData): Promise<void> {
  if (!isNative()) return
  try {
    const masked = Boolean(data.masked)
    await Promise.all([
      Preferences.set({ key: KEY_MONTH_SPEND, value: masked ? MASKED_AMOUNT : formatAmount(data.monthSpend) }),
      Preferences.set({ key: KEY_MONTH_INCOME, value: masked ? MASKED_AMOUNT : formatAmount(data.monthIncome) }),
      Preferences.set({ key: KEY_CURRENCY_SYMBOL, value: masked ? '' : data.currencySymbol }),
    ])
  } catch {
    // Preferences unavailable
  }
}
