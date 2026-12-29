<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { addMonths } from 'date-fns'
import {
  ArrowDownNarrowWide,
  ArrowUpNarrowWide,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  TrendingDown,
} from '@lucide/vue'
import MoneyText from '@/components/ui/MoneyText.vue'
import { shortMonthLabel } from '@/lib/dates'
import { useSettingsStore } from '@/stores/settings'
import { tickFeedback } from '@/services/native/haptics'
import type { Debt } from '@/types/finance'

const props = defineProps<{
  debts: Debt[]
}>()

const { t } = useI18n()
const settings = useSettingsStore()

const isExpanded = ref(true)
const strategy = ref<'snowball' | 'avalanche'>('snowball')

interface SimulatedDebt extends Debt {
  remaining: number
  initialRemaining: number
}

interface PayoffStep {
  monthIndex: number
  dateStr: string
  remainingTotal: number
  settledDebts: string[]
}

interface PayoffItem {
  debt: Debt
  originalRemaining: number
  monthSettled: number
  dateStr: string
}

// Active borrowed debts
const borrowedDebts = computed<SimulatedDebt[]>(() => {
  return props.debts
    .filter((d) => d.type === 'borrowed' && d.status === 'active')
    .map((d) => {
      const remaining = Math.max(0, d.amount - d.paidAmount)
      return {
        ...d,
        remaining,
        initialRemaining: remaining,
      }
    })
    .filter((d) => d.remaining > 0)
})

const totalDebtRemaining = computed(() =>
  borrowedDebts.value.reduce((sum, d) => sum + d.remaining, 0),
)

// Default monthly payment allocation: ~15% of total or minimum $50
const defaultPayment = computed(() => {
  if (totalDebtRemaining.value === 0) return 0
  const candidate = Math.round(totalDebtRemaining.value * 0.15)
  return Math.max(5000, candidate)
})

const monthlyPayment = ref<number>(5000)

// Keep monthly payment in sync if debts change
watch(
  defaultPayment,
  (val) => {
    if (val > 0 && monthlyPayment.value === 5000) {
      monthlyPayment.value = val
    }
  },
  { immediate: true },
)

function setStrategy(s: 'snowball' | 'avalanche') {
  strategy.value = s
  void tickFeedback()
}

const simulation = computed(() => {
  if (borrowedDebts.value.length === 0 || monthlyPayment.value <= 0) {
    return {
      monthsCount: 0,
      debtFreeDate: '',
      steps: [] as PayoffStep[],
      payoffOrder: [] as PayoffItem[],
    }
  }

  // Clone debts and sort according to strategy
  const queue = borrowedDebts.value.map((d) => ({ ...d }))
  if (strategy.value === 'snowball') {
    // Smallest balance first
    queue.sort((a, b) => a.remaining - b.remaining)
  } else {
    // Largest balance first
    queue.sort((a, b) => b.remaining - a.remaining)
  }

  const steps: PayoffStep[] = []
  const payoffOrder: PayoffItem[] = []
  let monthIndex = 0
  const maxMonths = 120 // 10 year cap safety
  const paymentPerMonth = monthlyPayment.value
  const startDate = new Date()

  let currentRemaining = totalDebtRemaining.value

  while (currentRemaining > 0 && monthIndex < maxMonths) {
    monthIndex++
    const monthDate = addMonths(startDate, monthIndex)
    const dateStr = `${shortMonthLabel(monthDate, settings.intlLocale)} ${monthDate.getFullYear()}`

    let available = paymentPerMonth
    const newlySettled: string[] = []

    for (const item of queue) {
      if (item.remaining <= 0) continue

      if (available >= item.remaining) {
        available -= item.remaining
        item.remaining = 0
        newlySettled.push(item.personName)
        payoffOrder.push({
          debt: item,
          originalRemaining: item.initialRemaining,
          monthSettled: monthIndex,
          dateStr,
        })
      } else {
        item.remaining -= available
        available = 0
        break
      }
    }

    currentRemaining = queue.reduce((s, i) => s + i.remaining, 0)
    steps.push({
      monthIndex,
      dateStr,
      remainingTotal: currentRemaining,
      settledDebts: newlySettled,
    })
  }

  const debtFreeDate = steps.length > 0 ? steps[steps.length - 1].dateStr : ''

  return {
    monthsCount: monthIndex,
    debtFreeDate,
    steps,
    payoffOrder,
  }
})
</script>

<template>
  <section v-if="borrowedDebts.length > 0" class="payoff-planner-card">
    <button
      type="button"
      class="planner-header"
      :aria-expanded="isExpanded"
      @click="isExpanded = !isExpanded; tickFeedback()"
    >
      <div class="header-left">
        <div class="planner-icon-wrap">
          <TrendingDown :size="18" />
        </div>
        <div>
          <h3 class="planner-title">
            {{ t('debts.payoffTitle', 'Debt Payoff Snowball & Avalanche') }}
          </h3>
          <p class="planner-subtitle">
            <template v-if="simulation.debtFreeDate">
              {{ t('debts.debtFreeBy', 'Debt-free by') }} <strong>{{ simulation.debtFreeDate }}</strong> ({{ simulation.monthsCount }} {{ t('common.mo', 'mo') }})
            </template>
            <template v-else>
              {{ t('debts.payoffCalcDesc', 'Interactive payoff timeline calculator') }}
            </template>
          </p>
        </div>
      </div>

      <span class="icon-toggle-btn" aria-hidden="true">
        <ChevronUp v-if="isExpanded" :size="18" />
        <ChevronDown v-else :size="18" />
      </span>
    </button>

    <div v-if="isExpanded" class="planner-body">
      <!-- Strategy Selector -->
      <div class="strategy-switcher">
        <button
          type="button"
          class="strategy-btn"
          :class="{ active: strategy === 'snowball' }"
          @click="setStrategy('snowball')"
        >
          <ArrowDownNarrowWide :size="14" />
          <span>{{ t('debts.strategySnowball', 'Snowball (Smallest First)') }}</span>
        </button>
        <button
          type="button"
          class="strategy-btn"
          :class="{ active: strategy === 'avalanche' }"
          @click="setStrategy('avalanche')"
        >
          <ArrowUpNarrowWide :size="14" />
          <span>{{ t('debts.strategyAvalanche', 'Avalanche (Largest First)') }}</span>
        </button>
      </div>

      <!-- Monthly Payment Allocation Slider / Input -->
      <div class="allocation-row">
        <div class="allocation-meta">
          <span class="alloc-label">{{ t('debts.monthlyBudgetLabel', 'Monthly Repayment Budget:') }}</span>
          <strong class="alloc-amount">
            <MoneyText :amount="monthlyPayment" /> / {{ t('common.mo', 'mo') }}
          </strong>
        </div>

        <input
          v-model.number="monthlyPayment"
          type="range"
          :min="Math.max(1000, Math.round(totalDebtRemaining * 0.02))"
          :max="totalDebtRemaining"
          :step="1000"
          class="payment-range"
        />
      </div>

      <!-- Debt-Free Projection Highlight -->
      <div class="projection-banner">
        <div class="banner-icon">
          <CalendarCheck :size="18" />
        </div>
        <div class="banner-info">
          <p class="banner-title">
            {{ t('debts.projectedDebtFree', 'Projected Debt-Free:') }} <span class="highlight-date">{{ simulation.debtFreeDate }}</span>
          </p>
          <p class="banner-sub">
            {{ t('debts.payoffProjectionStart', 'At') }} <MoneyText :amount="monthlyPayment" />/{{ t('common.mo', 'mo') }}, {{ t(borrowedDebts.length === 1 ? 'debts.payoffProjectionOne' : 'debts.payoffProjectionEnd', { count: borrowedDebts.length, months: simulation.monthsCount }) }}
          </p>
        </div>
      </div>

      <!-- Payoff Sequence Steps -->
      <div class="payoff-sequence">
        <h4 class="sequence-title">{{ t('debts.plannedSequence', 'Planned Payoff Sequence:') }}</h4>
        <div class="sequence-list">
          <div
            v-for="(item, idx) in simulation.payoffOrder"
            :key="item.debt.id"
            class="sequence-item"
          >
            <div class="step-num">{{ idx + 1 }}</div>
            <div class="step-details">
              <strong>{{ item.debt.personName }}</strong>
              <small>{{ item.dateStr }} ({{ t('common.month', 'Month') }} {{ item.monthSettled }})</small>
            </div>
            <div class="step-amount">
              <MoneyText :amount="item.originalRemaining" />
              <CheckCircle2 :size="14" class="seq-check" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.payoff-planner-card {
  border-radius: var(--radius-lg);
  padding: var(--space-4);
  margin-bottom: var(--space-4);
  border: 1px solid var(--color-outline-variant);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}

.planner-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  text-align: left;
  cursor: pointer;
  user-select: none;
}

.header-left {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.planner-icon-wrap {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-income) 12%, var(--color-surface-container));
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-income);
  flex-shrink: 0;
}

.planner-title {
  font-size: var(--text-body);
  font-weight: 500;
  color: var(--color-on-surface);
  margin: 0;
}

.planner-subtitle {
  font-size: var(--text-caption);
  color: var(--color-muted);
  margin: 0;
}

.icon-toggle-btn {
  color: var(--color-muted);
  padding: var(--space-1);
  display: inline-flex;
  align-items: center;
}

.planner-body {
  margin-top: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.strategy-switcher {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-1);
  background: var(--color-surface-container);
  padding: var(--space-1);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-outline-variant);
}

.strategy-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  padding: var(--space-2) var(--space-2);
  border-radius: var(--radius-sm);
  font-size: var(--text-caption);
  font-weight: 500;
  background: transparent;
  border: none;
  color: var(--color-muted);
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-standard), color var(--duration-fast) var(--ease-standard);
}

.strategy-btn.active {
  background: var(--color-surface);
  color: var(--color-on-surface);
  border: 1px solid var(--color-outline-variant);
  box-shadow: var(--shadow-sm);
}

.allocation-row {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
}

.allocation-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--text-label);
}

.alloc-label {
  color: var(--color-on-surface-variant);
}

.alloc-amount {
  color: var(--color-primary);
  font-weight: 500;
}

.payment-range {
  width: 100%;
  accent-color: var(--color-primary);
  cursor: pointer;
}

.projection-banner {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-income) 8%, var(--color-surface-container));
  border: 1px solid color-mix(in srgb, var(--color-income) 24%, transparent);
}

.banner-icon {
  flex-shrink: 0;
  color: var(--color-income);
}

.banner-title {
  font-size: var(--text-label);
  font-weight: 500;
  margin: 0;
  color: var(--color-on-surface);
}

.highlight-date {
  color: var(--color-income);
  font-weight: 600;
}

.banner-sub {
  font-size: var(--text-caption);
  color: var(--color-on-surface-variant);
  margin: var(--space-1) 0 0;
}

.payoff-sequence {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.sequence-title {
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-muted);
  margin: 0;
}

.sequence-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.sequence-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  font-size: var(--text-label);
}

.step-num {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--color-surface-container-high);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-on-surface);
}

.step-details {
  display: flex;
  flex-direction: column;
  flex: 1;
  margin: 0 var(--space-3);
}

.step-details strong {
  color: var(--color-on-surface);
  font-size: var(--text-label);
  font-weight: 500;
}

.step-details small {
  color: var(--color-muted);
  font-size: var(--text-caption);
}

.step-amount {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-weight: 500;
  color: var(--color-on-surface);
}

.seq-check {
  color: var(--color-income);
}
</style>
