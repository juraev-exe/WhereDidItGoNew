<script setup lang="ts">
import { differenceInCalendarDays } from 'date-fns'
import { closeTopOverlay } from '@/lib/backStack'
import { today } from '@/lib/today'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Toaster, toast } from 'vue-sonner'
import 'vue-sonner/style.css'
import { App } from '@capacitor/app'
import type { PluginListenerHandle } from '@capacitor/core'
import AppShell from '@/app/layouts/AppShell.vue'
import PinLockModal from '@/components/PinLockModal.vue'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import { db } from '@/db'
import { monthKey, monthRange, parseLocalDay } from '@/lib/dates'
import { hideSplash } from '@/services/native/chrome'
import { initDeepLinks } from '@/services/native/deepLinks'
import { scheduleRecurringReminders } from '@/services/native/notifications'
import { updateAppWidgets } from '@/services/native/widget'
import { initializeAds } from '@/services/native/ads'
import { summarizeMonth } from '@/services/stats'
import { useAccountsStore } from '@/stores/accounts'
import { useBudgetsStore } from '@/stores/budgets'
import { useGoalsStore } from '@/stores/goals'
import { useCategoriesStore } from '@/stores/categories'
import { useDebtsStore } from '@/stores/debts'
import { useRecurringStore } from '@/stores/recurring'
import { useSettingsStore } from '@/stores/settings'
import { useTransactionsStore } from '@/stores/transactions'
import { useSupabaseStore } from '@/stores/supabase'
import { useUiStore } from '@/stores/ui'
import { isNative } from '@/lib/platform'

const { t } = useI18n()
const settings = useSettingsStore()
const accounts = useAccountsStore()
const categories = useCategoriesStore()
const budgets = useBudgetsStore()
const debts = useDebtsStore()
const goals = useGoalsStore()
const recurring = useRecurringStore()
const transactions = useTransactionsStore()
const supabaseStore = useSupabaseStore()
const ui = useUiStore()
const router = useRouter()

let backHandle: PluginListenerHandle | undefined
let appStateHandle: PluginListenerHandle | undefined
let removeDeepLinks: (() => void) | undefined

const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365]

async function checkStreakMilestone(current: number) {
  const milestone = [...STREAK_MILESTONES].reverse().find((m) => current >= m)
  if (!milestone) return
  const row = await db.meta.get('lastCelebratedStreak')
  const lastCelebrated = Number(row?.value ?? 0)
  if (milestone <= lastCelebrated) return
  await db.meta.put({ key: 'lastCelebratedStreak', value: String(milestone) })
  toast.success(t('streak.milestone', { count: milestone }))
}

function computeWidgetData() {
  const summary = summarizeMonth(transactions.transactions, budgets.budgets)
  // Count from the budgeting month, which need not start on the 1st.
  const cycle = monthRange(monthKey())
  const totalDays = differenceInCalendarDays(parseLocalDay(cycle.end), parseLocalDay(cycle.start)) + 1
  const currentDay = differenceInCalendarDays(parseLocalDay(today.value), parseLocalDay(cycle.start)) + 1
  const daysLeft = Math.max(0, totalDays - currentDay)

  let budgetLimit = summary.budgetTotal
  let budgetSpent = summary.budgetSpent
  let budgetRemaining = Math.max(0, budgetLimit - budgetSpent)
  let budgetPercent = budgetLimit > 0 ? (budgetSpent / budgetLimit) * 100 : budgetSpent > 0 ? 100 : 0
  let budgetStatus: 'on_track' | 'at_risk' | 'over' = 'on_track'

  // Budgets exist even when last month's overspend used every limit up (total 0).
  if (summary.budgetCount > 0) {
    if (budgetSpent > budgetLimit) {
      budgetStatus = 'over'
    } else {
      const paceFraction = currentDay / totalDays
      const spentFraction = budgetSpent / budgetLimit
      if (spentFraction >= 0.85 || spentFraction > paceFraction + 0.15) {
        budgetStatus = 'at_risk'
      } else {
        budgetStatus = 'on_track'
      }
    }
  } else {
    budgetSpent = summary.expense
    budgetLimit = summary.income > 0 ? summary.income : 0
    budgetRemaining = Math.max(0, budgetLimit - budgetSpent)
    budgetPercent = budgetLimit > 0 ? (budgetSpent / budgetLimit) * 100 : 0
    if (budgetLimit > 0 && budgetSpent > budgetLimit) {
      budgetStatus = 'over'
    } else if (budgetLimit > 0 && budgetPercent >= 85) {
      budgetStatus = 'at_risk'
    } else {
      budgetStatus = 'on_track'
    }
  }

  return {
    totalBalance: accounts.totalBalance,
    monthSpend: summary.expense,
    monthIncome: summary.income,
    currencySymbol: settings.currencySymbol,
    streakCount: transactions.streak.current,
    streakActiveToday: transactions.streak.activeToday,
    budgetSpent,
    budgetLimit,
    budgetRemaining,
    budgetPercent,
    budgetStatus,
    budgetDaysLeft: daysLeft,
    today: today.value,
    cycleEnd: cycle.end,
    masked: settings.pinEnabled || settings.privacyMode !== 'none',
  }
}

let storesStarted = false
let foregroundPromise: Promise<void> | null = null
const bootError = ref<string | null>(null)

async function startUnlockedSession() {
  if (storesStarted || !settings.ready || !settings.isUnlocked) return
  storesStarted = true
  accounts.start()
  categories.start()
  budgets.start()
  goals.start()
  debts.start()
  transactions.start()
  recurring.start()
  void supabaseStore.init()
  void initializeAds()
  await runForegroundJobs()
}

async function runForegroundJobs() {
  if (!settings.ready || !settings.isUnlocked) return
  if (foregroundPromise) return foregroundPromise
  foregroundPromise = (async () => {
    try {
      await recurring.postDue()
      const copied = await budgets.carryForwardIfNeeded()
      if (copied === 'copied') ui.notifyBudgetCopied(monthKey())
      void updateAppWidgets(computeWidgetData())
      const [recItems, catItems] = await Promise.all([
        recurring.items.length ? Promise.resolve(recurring.items) : db.recurring.toArray(),
        categories.categories.length ? Promise.resolve(categories.categories) : db.categories.toArray(),
      ])
      void scheduleRecurringReminders(recItems, catItems, hideReminderAmounts())
      if (supabaseStore.autoSyncEnabled && supabaseStore.isAuthenticated) {
        void supabaseStore.syncNow().catch(() => {})
      }
    } catch (err) {
      console.error('[foreground] background job failed', err)
    }
  })().finally(() => {
    foregroundPromise = null
  })
  return foregroundPromise
}

watch(
  [
    () => transactions.transactions.length,
    () => accounts.totalBalance,
    () => transactions.streak.current,
    () => transactions.streak.activeToday,
    () => budgets.budgets.length,
    () => settings.pinEnabled,
    () => settings.privacyMode,
    () => settings.locale,
    () => today.value,
    // The budgeting month and the symbol shape the widget's figures and its expiry.
    () => settings.startOfMonth,
    () => settings.currencySymbol,
  ],
  () => {
    // Before the first unlock the stores are empty and would zero the widgets.
    if (!settings.ready || !storesStarted) return
    void updateAppWidgets(computeWidgetData())
  },
)

const isObscured = ref(false)

/**
 * The lock screen covers the app instead of replacing it. Opening the camera
 * or a file picker sends the app to the background, which locks it; when the
 * page was torn down, the receipt scanner (and backup or CSV import) that was
 * waiting for the photo or file was gone, and nothing happened after the PIN.
 * Now the page stays put, hidden and unreachable while locked: everything on
 * the page except the lock screen (marked data-app-lock) gets visibility:
 * hidden, which also keeps it from touch, keyboard focus and screen readers,
 * until the PIN is entered. (Not inert: a file picker that is already open
 * must still be able to deliver its file.)
 */
const appLocked = computed(() => settings.pinEnabled && !settings.isUnlocked)
const shellStarted = ref(false)
watch(
  () => settings.ready && settings.isUnlocked,
  (open) => {
    if (open) shellStarted.value = true
  },
  { immediate: true },
)

// A rule on <body> (globals.css), so a sheet that opens while locked, such as
// the import step after a file picker returns, is hidden too.
watch(
  appLocked,
  (locked, wasLocked) => {
    document.body.toggleAttribute('data-app-locked', locked)
    // Sheets that opened while hidden could not take focus; let them now.
    if (wasLocked && !locked) {
      void nextTick(() => window.dispatchEvent(new Event('app-unlocked')))
    }
  },
  { immediate: true },
)

function onVisibility() {
  if (document.visibilityState === 'visible') {
    isObscured.value = false
    void runForegroundJobs()
  } else if (document.visibilityState === 'hidden') {
    if (settings.hideInRecents) {
      isObscured.value = true
    }
    settings.lockApp()
  }
}

/**
 * Un-onboarded users get sent to onboarding from anywhere except onboarding
 * itself and dev-only preview routes (meta.preview), which exist to render a
 * single component in isolation and would otherwise be unreachable.
 */
function needsOnboardingRedirect() {
  const current = router.currentRoute.value
  return !settings.onboardingDone && current.name !== 'onboarding' && current.meta.preview !== true
}

async function initializeApp() {
  bootError.value = null
  try {
    // The initial navigation resolves asynchronously, so without this the gate
    // below would inspect the start location (no name, no meta) instead of the
    // route the user actually opened. isReady() rejects when that navigation
    // fails, and the gate being accurate matters less than booting at all.
    try {
      await router.isReady()
    } catch {
      // Fall through: needsOnboardingRedirect() reads whatever route resolved.
    }

    await settings.load()
    if (settings.isUnlocked) {
      await startUnlockedSession()
    }

    if (needsOnboardingRedirect()) {
      // Can reject if the onboarding chunk itself fails to load.
      await router.replace('/onboarding')
    }
  } catch (err) {
    console.error('[boot] initialization did not complete', err)
    if (!settings.ready) {
      bootError.value = err instanceof Error ? err.message : 'Database initialization failed'
    }
  } finally {
    // Must always run: the splash is native chrome the web layer alone cannot
    // dismiss, so skipping it leaves the app looking permanently frozen.
    await hideSplash()
  }
}

const hideReminderAmounts = () => settings.pinEnabled || settings.privacyMode !== 'none'

// A widget or shortcut tapped while locked runs once the PIN is in.
let pendingLink: (() => void) | null = null
function whenUnlocked(action: () => void) {
  if (settings.ready && settings.isUnlocked) action()
  else pendingLink = action
}
function runPendingLink() {
  const action = pendingLink
  pendingLink = null
  action?.()
}

onMounted(async () => {
  await initializeApp()

  if (isNative()) {
    try {
      removeDeepLinks = await initDeepLinks({
        onAddTransaction: () => whenUnlocked(() => ui.openAdd()),
        onScanReceipt: () => whenUnlocked(() => ui.openScan()),
        onOpenBudgets: () => whenUnlocked(() => void router.push('/budgets')),
      })
      appStateHandle = await App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          isObscured.value = false
          void runForegroundJobs()
        } else {
          if (settings.hideInRecents) {
            isObscured.value = true
          }
          settings.lockApp()
        }
      })
      backHandle = await App.addListener('backButton', () => {
        // Nothing behind the lock screen may react to Back.
        // The PIN reset question on the lock screen closes first.
        if (appLocked.value) {
          if (closeTopOverlay({ locked: true })) return
          void App.exitApp()
          return
        }
        // The topmost open sheet or dialog goes first.
        if (closeTopOverlay()) return
        if (ui.addSheetOpen) {
          ui.closeAdd()
          return
        }
        if (ui.categoriesSheetOpen) {
          ui.closeCategories()
          return
        }
        if (ui.settingsSubpage !== 'root') {
          ui.setSettingsSubpage('root')
          return
        }
        const hasRouterHistory = (window.history.state as { back?: string | null } | null)?.back != null
        if (hasRouterHistory && router.currentRoute.value.name !== 'home') {
          router.back()
          return
        }
        if (router.currentRoute.value.name !== 'home' && router.currentRoute.value.name !== 'onboarding') {
          void router.replace('/')
          return
        }
        void App.exitApp()
      })
    } catch (err) {
      console.error('[boot] failed to attach native listeners', err)
    }
  }

  document.addEventListener('visibilitychange', onVisibility)
})

onUnmounted(() => {
  void backHandle?.remove()
  void appStateHandle?.remove()
  removeDeepLinks?.()
  document.removeEventListener('visibilitychange', onVisibility)
  accounts.stop()
  categories.stop()
  budgets.stop()
  goals.stop()
  debts.stop()
  transactions.stop()
  recurring.stop()
})

// Reminders name the bill and its amount, so any change to either reschedules them.
watch(
  [
    () => recurring.items.map((r) => `${r.id}|${r.dayOfMonth}|${r.amount}|${r.note}|${r.categoryId}`).join(),
    () => categories.categories.length,
    () => settings.pinEnabled,
    () => settings.privacyMode,
    () => settings.locale,
  ],
  () => {
    if (!settings.ready || !storesStarted) return
    void scheduleRecurringReminders(recurring.items, categories.categories, hideReminderAmounts())
  },
)

watch(
  () => settings.isUnlocked,
  (unlocked) => {
    if (unlocked && settings.ready) {
      runPendingLink()
      // Already started: the return to the screen still has bills to post and data to sync.
      const job = storesStarted ? runForegroundJobs() : startUnlockedSession()
      void job?.catch((err) => {
        console.error('[unlock] failed to start session', err)
      })
    }
  },
)

watch(
  () => settings.onboardingDone,
  () => {
    if (needsOnboardingRedirect()) {
      void router.replace('/onboarding')
    }
  },
)

watch(
  () => transactions.streak.current,
  (current) => void checkStreakMilestone(current),
)
</script>

<template>
  <Transition name="boot-fade">
    <div v-if="!settings.ready" class="boot" aria-busy="true" :aria-label="t('common.loading')">
      <div class="boot-content">
        <div class="boot-logo-card surface-glass">
          <img src="/logo.png" alt="WhereDidItGo Logo" class="boot-logo" />
        </div>
        <h1 class="brand">WhereDidItGo</h1>
        <div v-if="bootError" class="boot-error" role="alert">
          <p class="boot-error-msg">{{ bootError }}</p>
          <button type="button" class="boot-retry-btn" @click="initializeApp()">
            {{ t('common.retry', 'Retry') }}
          </button>
        </div>
        <div v-else class="boot-indicator">
          <LoadingSpinner :size="24" color="var(--color-primary)" variant="ios" />
        </div>
      </div>
    </div>
    <div v-else class="app-root" :class="{ 'app-obscured': isObscured && settings.hideInRecents }">
      <Toaster
        :theme="settings.resolvedTheme === 'oled' ? 'dark' : settings.resolvedTheme"
        position="top-center"
        rich-colors
      />
      <PinLockModal
        v-if="appLocked"
        mode="unlock"
        @success="settings.unlockApp()"
      />
      <AppShell v-if="shellStarted" v-show="!appLocked" />
    </div>
  </Transition>
</template>

<style scoped>
.app-root {
  min-height: 100%;
  transition: filter 0.2s var(--ease-standard);
}

.app-root.app-obscured {
  filter: blur(28px) brightness(0.65);
  pointer-events: none;
  user-select: none;
}

.boot-fade-enter-active,
.boot-fade-leave-active {
  transition: opacity 0.2s var(--ease-standard), transform 0.2s var(--ease-standard);
}

.boot-fade-leave-to {
  opacity: 0;
  transform: scale(0.99);
}

.boot-fade-enter-from {
  opacity: 0;
  transform: scale(0.99);
}

.boot {
  position: fixed;
  inset: 0;
  z-index: 10000;
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-8);
  background: var(--color-background);
}

.boot-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  text-align: center;
  animation: fadeSlideUp var(--duration-entrance) var(--ease-standard) both;
}

.boot-logo-card {
  width: 76px;
  height: 76px;
  border-radius: var(--radius-lg);
  padding: var(--space-1);
  display: grid;
  place-items: center;
  border: 1px solid var(--color-outline-variant);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}

.boot-logo {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: var(--radius-md);
}

.brand {
  font-family: var(--font-display);
  font-size: var(--text-headline);
  font-weight: 500;
  letter-spacing: var(--tracking-headline, -0.018em);
  color: var(--color-on-background);
}

.boot-indicator {
  margin-top: var(--space-2);
  display: flex;
  align-items: center;
  justify-content: center;
}

.boot-error {
  margin-top: var(--space-2);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  max-width: 280px;
}

.boot-error-msg {
  font-size: var(--text-body-sm, 0.875rem);
  color: var(--color-muted);
}

.boot-retry-btn {
  min-height: 40px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-full);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-weight: 500;
}
</style>
