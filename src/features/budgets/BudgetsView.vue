<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import IconByName from '@/components/ui/IconByName.vue'
import MonthNav from '@/components/ui/MonthNav.vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'
import Snackbar from '@/components/ui/Snackbar.vue'
import MoneyText from '@/components/ui/MoneyText.vue'
import GoalsSection from '@/features/budgets/GoalsSection.vue'
import RecurringSection from '@/features/recurring/RecurringSection.vue'
import { monthKey, previousMonthKey } from '@/lib/dates'
import { parseMoneyToMinor, isAmountText } from '@/lib/money'
import { budgetProgress } from '@/services/stats'
import { useBudgetsStore } from '@/stores/budgets'
import { useCategoriesStore } from '@/stores/categories'
import { useSettingsStore } from '@/stores/settings'
import { useTransactionsStore } from '@/stores/transactions'
import HeaderActions from '@/components/ui/HeaderActions.vue'
import { tickFeedback } from '@/services/native/haptics'

const { t } = useI18n()
const budgets = useBudgetsStore()
const categories = useCategoriesStore()
const transactions = useTransactionsStore()
const settings = useSettingsStore()

const month = ref(monthKey())
const pane = ref<'monthly' | 'recurring' | 'goals'>('monthly')
function setPane(next: 'monthly' | 'recurring' | 'goals') {
  if (pane.value === next) return
  pane.value = next
  void tickFeedback()
}
const sheetOpen = ref(false)
const editCategoryId = ref('')
const limitStr = ref('')
const snackOpen = ref(false)
const snackNonce = ref('')

watch(
  month,
  async (next) => {
    // Looking ahead must not freeze future months at today's limits.
    if (next !== monthKey()) return
    const copied = await budgets.carryForwardIfNeeded(next)
    if (copied === 'copied') {
      snackNonce.value = `${next}-${Date.now()}`
      snackOpen.value = true
    }
  },
  { immediate: true },
)

const rows = computed(() =>
  budgetProgress(budgets.budgets, transactions.transactions, categories.categories, month.value),
)

const prevMonth = computed(() => previousMonthKey(month.value))
const canCopyLast = computed(
  () => !rows.value.length && budgets.forMonth(prevMonth.value).length > 0,
)

async function copyLastMonth() {
  await budgets.copyMonth(prevMonth.value, month.value)
  void tickFeedback()
}

async function undoCopy() {
  await budgets.clearMonth(month.value)
  await budgets.skipCarry(month.value)
  snackOpen.value = false
}

const unbudgeted = computed(() => {
  const set = new Set(rows.value.map((r) => r.category.id))
  return categories.expense.filter((c) => !set.has(c.id))
})

const totalLimit = computed(() => rows.value.reduce((s, r) => s + r.effectiveLimit, 0))
const totalSpent = computed(() => rows.value.reduce((s, r) => s + r.spent, 0))
const totalRemaining = computed(() => rows.value.reduce((s, r) => s + r.remaining, 0))

const rolloverEnabled = ref(false)

const limitError = ref('')

function openEdit(categoryId: string, currentLimit = 0, currentRollover = false) {
  limitError.value = ''
  editCategoryId.value = categoryId
  limitStr.value = currentLimit > 0 ? (currentLimit / 100).toFixed(2) : ''
  rolloverEnabled.value = currentRollover
  sheetOpen.value = true
}

async function saveBudget() {
  // Text that is not a number, or an emptied field, must not be read as zero, which
  // removes the budget: removing takes a typed 0.
  if (!limitStr.value.trim() || !isAmountText(limitStr.value)) {
    limitError.value = t('common.enterAmount')
    return
  }
  limitError.value = ''
  const amount = parseMoneyToMinor(limitStr.value)
  await budgets.upsertBudget(editCategoryId.value, amount, month.value, rolloverEnabled.value)
  sheetOpen.value = false
}

const editCategory = computed(() => categories.byId(editCategoryId.value))
</script>

<template>
  <div class="budgets">
    <header>
      <div class="title-row">
        <h1>{{ t('budgets.title') }}</h1>
        <HeaderActions />
      </div>
      <div class="seg" role="tablist" :aria-label="t('budgets.title')">
        <button
          type="button"
          role="tab"
          :class="{ active: pane === 'monthly' }"
          :aria-selected="pane === 'monthly'"
          @click="setPane('monthly')"
        >
          {{ t('budgets.monthly') }}
        </button>
        <button
          type="button"
          role="tab"
          :class="{ active: pane === 'recurring' }"
          :aria-selected="pane === 'recurring'"
          @click="setPane('recurring')"
        >
          {{ t('recurring.tab') }}
        </button>
        <button
          type="button"
          role="tab"
          :class="{ active: pane === 'goals' }"
          :aria-selected="pane === 'goals'"
          @click="setPane('goals')"
        >
          {{ t('goals.title') }}
        </button>
      </div>
      <MonthNav v-if="pane === 'monthly'" v-model="month" />
    </header>

    <GoalsSection v-if="pane === 'goals'" />
    <RecurringSection v-else-if="pane === 'recurring'" />

    <template v-else>

    <div v-if="rows.length" class="summary surface-glass">
      <div>
        <span>{{ t('budgets.spent') }}</span>
        <strong><MoneyText :amount="totalSpent" /></strong>
      </div>
      <div>
        <span>{{ t('budgets.budgeted') }}</span>
        <strong><MoneyText :amount="totalLimit" /></strong>
      </div>
      <div>
        <span>{{ totalRemaining < 0 ? t('budgets.over') : t('budgets.remainingLabel') }}</span>
        <strong :class="totalRemaining < 0 ? 'over' : 'under'">
          <MoneyText :amount="Math.abs(totalRemaining)" />
        </strong>
      </div>
    </div>

    <EmptyState
      v-if="!rows.length"
      :title="t('budgets.emptyTitle')"
      :description="t('budgets.emptyDesc')"
      :action-label="canCopyLast ? t('budgets.copyLastMonth') : t('budgets.addBudget')"
      @action="canCopyLast ? copyLastMonth() : unbudgeted[0] && openEdit(unbudgeted[0].id)"
    >
      <template #icon>
        <IconByName name="piggy-bank" :size="28" />
      </template>
    </EmptyState>

    <div v-else class="list">
      <button
        v-for="row in rows"
        :key="row.budget.id"
        type="button"
        class="card surface-glass"
        @click="openEdit(row.category.id, row.budget.limitAmount, row.budget.rollover)"
      >
        <div class="card-top">
          <span class="icon" :style="{ background: `color-mix(in srgb, ${row.category.color} 22%, transparent)` }">
            <IconByName :name="row.category.icon" :size="18" />
          </span>
          <div class="meta">
            <strong>{{ row.category.name }}</strong>
            <span>
              <MoneyText :amount="row.spent" /> {{ t('common.of') }}
              <MoneyText :amount="row.effectiveLimit" />
            </span>
            <span v-if="row.rollover !== 0" class="rollover-pill" :class="row.rollover > 0 ? 'surplus' : 'deficit'">
              {{ row.rollover > 0 ? '+' : '−' }}<MoneyText :amount="Math.abs(row.rollover)" /> {{ row.rollover > 0 ? t('budgets.rolledOver') : t('budgets.deficit') }}
            </span>
          </div>
          <span class="remain" :class="{ over: row.remaining < 0 }">
            {{ row.remaining < 0 ? t('budgets.over') : t('budgets.left') }}
            <MoneyText :amount="Math.abs(row.remaining)" />
          </span>
        </div>
        <ProgressBar
          :value="row.percent"
          :color="row.percent > 100 ? 'var(--color-expense)' : row.category.color"
        />
      </button>
    </div>

    <section v-if="unbudgeted.length" class="section">
      <h2>{{ t('budgets.addCategoryBudget') }}</h2>
      <div class="chips">
        <button
          v-for="c in unbudgeted"
          :key="c.id"
          type="button"
          class="chip"
          @click="openEdit(c.id)"
        >
          <IconByName :name="c.icon" :size="16" />
          {{ c.name }}
        </button>
      </div>
    </section>

    <BottomSheet :open="sheetOpen" :title="t('budgets.sheetTitle')" @close="sheetOpen = false">
      <div class="sheet">
        <p class="cat-name">{{ editCategory?.name }}</p>
        <label class="field">
          <span>{{ t('budgets.monthlyLimit', { currency: settings.currency }) }}</span>
          <input
            v-model="limitStr"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            placeholder="0.00"
          />
        </label>

        <!-- Rollover Envelopes Toggle -->
        <label class="rollover-toggle-row">
          <div class="rollover-toggle-text">
            <span>{{ t('budgets.rolloverEnvelope') }}</span>
            <small>{{ t('budgets.rolloverHint') }}</small>
          </div>
          <input v-model="rolloverEnabled" type="checkbox" class="toggle-checkbox" />
        </label>

        <p class="hint">{{ t('budgets.removeHint') }}</p>
        <p v-if="limitError" class="form-error" role="alert">{{ limitError }}</p>
        <AppButton block size="lg" @click="saveBudget">{{ t('budgets.saveBudget') }}</AppButton>
      </div>
    </BottomSheet>

    <Snackbar
      :open="snackOpen"
      :message="t('home.copiedBudgets')"
      :action-label="t('common.undo')"
      :nonce="snackNonce"
      @update:open="snackOpen = $event"
      @action="undoCopy"
    />
    </template>
  </div>
</template>

<style scoped>
.summary strong.over {
  color: var(--color-expense);
}

.summary strong.under {
  color: var(--color-income);
}

.budgets {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
}

h1 {
  font-size: var(--text-headline);
  margin: 0;
}

.seg {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: var(--space-1);
  padding: var(--space-1);
  margin-bottom: var(--space-3);
  background: var(--color-surface-container);
  border-radius: var(--radius-md);
}

.seg button {
  min-height: 36px;
  border-radius: var(--radius-sm);
  font-weight: 500;
  font-size: var(--text-label);
  color: var(--color-muted);
  white-space: nowrap;
  padding: 0 var(--space-2);
  border: none;
  background: transparent;
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-standard),
              color var(--duration-fast) var(--ease-standard),
              transform var(--duration-fast) var(--ease-standard);
}

.seg button:active {
  transform: scale(0.98);
}

@media (max-width: 360px) {
  .seg button {
    font-size: 0.75rem;
  }
}

.seg button.active {
  background: var(--color-surface);
  color: var(--color-on-surface);
  border: 1px solid var(--color-outline-variant);
  box-shadow: var(--shadow-sm);
}

.seg button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-2);
  padding: var(--space-4);
  border-radius: var(--radius-lg);
}

.summary span {
  display: block;
  font-size: var(--text-caption);
  color: var(--color-muted);
  margin-bottom: var(--space-1);
  font-weight: 500;
}

.summary strong {
  display: block;
  min-width: 0;
  overflow-wrap: anywhere;
  font-family: var(--font-display);
  font-size: var(--text-title);
  font-weight: 500;
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border-radius: var(--radius-lg);
  text-align: left;
  width: 100%;
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-standard),
              border-color var(--duration-fast) var(--ease-standard),
              transform var(--duration-fast) var(--ease-standard);
}

.card:hover {
  background: var(--color-surface-container);
}

.card:active {
  transform: scale(0.99);
}

.card-top {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: var(--space-3);
  align-items: center;
}

.icon {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-sm);
  display: grid;
  place-items: center;
}

.meta {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.meta span {
  font-size: var(--text-caption);
  color: var(--color-muted);
}

.remain {
  font-size: var(--text-label);
  font-weight: 500;
  color: var(--color-income);
  text-align: right;
}

.remain.over {
  color: var(--color-expense);
}

.section h2 {
  font-size: var(--text-title);
  margin-bottom: var(--space-3);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 40px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  font-size: var(--text-label);
  font-weight: 500;
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-standard),
              border-color var(--duration-fast) var(--ease-standard),
              transform var(--duration-fast) var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .chip:hover {
    background: var(--color-surface-container-high);
    border-color: var(--color-outline);
  }
}

.chip:active {
  transform: scale(0.98);
}

.sheet {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.cat-name {
  font-family: var(--font-display);
  font-size: var(--text-title);
  font-weight: 600;
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.field span {
  font-size: var(--text-label);
  font-weight: 600;
  color: var(--color-muted);
}

.field input {
  min-height: var(--touch-min);
  padding: 0 var(--space-4);
  border-radius: var(--radius-md);
  border: 1.5px solid var(--color-outline-variant);
  background: var(--color-surface);
  transition: border-color var(--duration-fast), box-shadow var(--duration-fast);
}

.field input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent);
}

.hint {
  font-size: var(--text-caption);
  color: var(--color-muted);
}

.rollover-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 4px;
  margin-top: 2px;
  width: fit-content;
}

.rollover-pill.surplus {
  background: rgba(16, 185, 129, 0.15);
  color: #10b981;
}

.rollover-pill.deficit {
  background: rgba(239, 68, 68, 0.15);
  color: #ef4444;
}

.rollover-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--color-surface-container, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--color-outline-variant, rgba(255, 255, 255, 0.1));
  cursor: pointer;
}

.rollover-toggle-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rollover-toggle-text span {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-on-surface);
}

.rollover-toggle-text small {
  font-size: 11px;
  color: var(--color-muted);
}

.toggle-checkbox {
  width: 18px;
  height: 18px;
  cursor: pointer;
  accent-color: var(--color-primary);
}
</style>
