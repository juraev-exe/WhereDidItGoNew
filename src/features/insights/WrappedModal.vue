<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import {
  Calendar,
  CheckCircle2,
  Flame,
  Share2,
  X,
} from '@lucide/vue'
import AppButton from '@/components/ui/AppButton.vue'
import IconByName from '@/components/ui/IconByName.vue'
import MoneyText from '@/components/ui/MoneyText.vue'
import { Share } from '@capacitor/share'
import { isNative } from '@/lib/platform'
import { tickFeedback, successFeedback } from '@/services/native/haptics'
import type { WrappedData } from '@/services/wrapped'

const props = defineProps<{
  open: boolean
  data: WrappedData
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { t } = useI18n()

const TOTAL_SLIDES = 5
const SLIDE_DURATION = 5500 // 5.5s per slide

const currentSlide = ref(0)
const isPaused = ref(false)
const slideProgress = ref(0)
let timerId: ReturnType<typeof setInterval> | null = null
let slideStartTime = Date.now()

function startSlideTimer() {
  stopSlideTimer()
  slideStartTime = Date.now()
  slideProgress.value = 0

  timerId = setInterval(() => {
    if (isPaused.value) {
      slideStartTime += 50
      return
    }
    const elapsed = Date.now() - slideStartTime
    slideProgress.value = Math.min(100, (elapsed / SLIDE_DURATION) * 100)

    if (elapsed >= SLIDE_DURATION) {
      nextSlide()
    }
  }, 50)
}

function stopSlideTimer() {
  if (timerId) {
    clearInterval(timerId)
    timerId = null
  }
}

function nextSlide() {
  if (currentSlide.value < TOTAL_SLIDES - 1) {
    currentSlide.value++
    void tickFeedback()
    startSlideTimer()
  } else {
    // End of story
    stopSlideTimer()
    slideProgress.value = 100
  }
}

function prevSlide() {
  if (currentSlide.value > 0) {
    currentSlide.value--
    void tickFeedback()
    startSlideTimer()
  } else {
    startSlideTimer()
  }
}

function onContainerClick(e: MouseEvent) {
  const target = e.target as HTMLElement
  if (target.closest('.interactive-btn') || target.closest('.close-btn')) {
    return
  }
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const clickX = e.clientX - rect.left
  if (clickX < rect.width * 0.3) {
    prevSlide()
  } else {
    nextSlide()
  }
}

function onKey(e: KeyboardEvent) {
  if (!props.open) return
  if (e.key === 'ArrowRight' || e.key === ' ') {
    nextSlide()
  } else if (e.key === 'ArrowLeft') {
    prevSlide()
  } else if (e.key === 'Escape') {
    emit('close')
  }
}

function pauseTimer() {
  isPaused.value = true
}

function resumeTimer() {
  isPaused.value = false
}

async function shareWrapped() {
  void successFeedback()
  const summaryText = `WhereDidItGo — ${props.data.monthLabel}\n` +
    `Savings Rate: ${props.data.savingsRate}%\n` +
    `Summary: ${props.data.badge.title} (${props.data.badge.subtitle})\n` +
    (props.data.topCategory ? `Top Category: ${props.data.topCategory.name}\n` : '') +
    `Local-first personal finance.`

  if (isNative()) {
    try {
      await Share.share({
        title: `WhereDidItGo - ${props.data.monthLabel}`,
        text: summaryText,
        dialogTitle: t('insights.wrappedShareBtn', 'Copy summary'),
      })
      return
    } catch {
      // fallback to clipboard
    }
  }

  try {
    await navigator.clipboard.writeText(summaryText)
    toast.success(t('insights.wrappedCopied', 'Summary copied to clipboard'))
  } catch {
    // ignore
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      currentSlide.value = 0
      startSlideTimer()
      window.addEventListener('keydown', onKey)
    } else {
      stopSlideTimer()
      window.removeEventListener('keydown', onKey)
    }
  },
  { immediate: true },
)

onUnmounted(() => {
  stopSlideTimer()
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div v-if="open" class="wrapped-backdrop" data-no-swipe @pointerdown="pauseTimer" @pointerup="resumeTimer" @mouseleave="resumeTimer">
    <div class="wrapped-container" @click="onContainerClick">
      <!-- Story Progress Bars (Instagram/Spotify Stories style) -->
      <div class="progress-bars-row">
        <div
          v-for="idx in TOTAL_SLIDES"
          :key="idx"
          class="progress-bar-track"
        >
          <div
            class="progress-bar-fill"
            :style="{
              width:
                idx - 1 < currentSlide
                  ? '100%'
                  : idx - 1 === currentSlide
                    ? `${slideProgress}%`
                    : '0%',
            }"
          />
        </div>
      </div>

      <!-- Top Header -->
      <div class="story-header">
        <div class="story-badge-pill">
          <Calendar :size="14" class="pill-accent-icon" />
          <span>{{ data.monthLabel }}</span>
        </div>
        <button type="button" class="close-btn" @click.stop="emit('close')">
          <X :size="20" />
        </button>
      </div>

      <!-- SLIDE 0: Overview & Savings Rate -->
      <div v-if="currentSlide === 0" class="slide-content slide-0">
        <span class="slide-tag">{{ t('insights.wrappedTagOverview', 'Monthly overview') }}</span>
        <h2 class="slide-title">{{ t('insights.wrappedMonthOverview', 'Month in numbers') }}</h2>

        <div class="hero-metric-box">
          <span class="metric-caption">{{ t('insights.wrappedTotalSpent', 'Total spent') }}</span>
          <div class="huge-money text-rose">
            <MoneyText :amount="data.totalOutflow" />
          </div>
          <div class="sub-stats-row">
            <div class="sub-stat">
              <span class="sub-label">{{ t('insights.wrappedInflow', 'Income') }}</span>
              <span class="sub-val text-emerald"><MoneyText :amount="data.totalInflow" /></span>
            </div>
            <div class="stat-divider" />
            <div class="sub-stat">
              <span class="sub-label">{{ t('insights.wrappedNetSavings', 'Net saved') }}</span>
              <span class="sub-val" :class="data.netSavings >= 0 ? 'text-emerald' : 'text-rose'">
                <MoneyText :amount="data.netSavings" />
              </span>
            </div>
          </div>
        </div>

        <div class="savings-card">
          <div class="savings-circle">
            <strong>{{ data.savingsRate }}%</strong>
            <small>{{ t('insights.wrappedSaved', 'Saved') }}</small>
          </div>
          <div class="savings-info">
            <h4>{{ t('insights.wrappedSavingsRate', 'Savings rate') }}</h4>
            <p v-if="data.savingsRateDelta > 0" class="text-emerald">
              +{{ data.savingsRateDelta }}% {{ t('insights.wrappedVsLastMonth', 'higher than last month') }}
            </p>
            <p v-else-if="data.savingsRate >= 20">
              {{ t('insights.wrappedHealthyBuffer', 'Savings buffer maintained.') }}
            </p>
            <p v-else>
              {{ t('insights.wrappedKeepGoing', 'Every tracked transaction improves budget clarity.') }}
            </p>
          </div>
        </div>
      </div>

      <!-- SLIDE 1: Top Category -->
      <div v-else-if="currentSlide === 1" class="slide-content slide-1">
        <span class="slide-tag">{{ t('insights.wrappedTagCategory', 'Top category') }}</span>
        <h2 class="slide-title">{{ t('insights.wrappedWhereWent', 'Spending breakdown') }}</h2>

        <div v-if="data.topCategory" class="top-cat-hero">
          <div
            class="top-cat-icon-halo"
            :style="{ background: `color-mix(in srgb, ${data.topCategory.color} 18%, #19191b)` }"
          >
            <IconByName :name="data.topCategory.icon" :size="32" />
          </div>
          <h3 class="top-cat-name">{{ data.topCategory.name }}</h3>
          <div class="top-cat-amount">
            <MoneyText :amount="data.topCategory.amount" />
          </div>
          <span class="top-cat-pct-badge">
            {{ data.topCategory.percent }}% {{ t('insights.wrappedOfAllSpend', 'of total spending') }}
          </span>
        </div>

        <div v-if="data.topCategories.length > 1" class="runner-ups-list">
          <div
            v-for="(cat, i) in data.topCategories.slice(1)"
            :key="cat.id"
            class="runner-up-item"
          >
            <span class="runner-rank">#{{ i + 2 }}</span>
            <span class="runner-name">{{ cat.name }}</span>
            <span class="runner-amt"><MoneyText :amount="cat.amount" /></span>
          </div>
        </div>
      </div>

      <!-- SLIDE 2: Splurge & Day Rhythm -->
      <div v-else-if="currentSlide === 2" class="slide-content slide-2">
        <span class="slide-tag">{{ t('insights.wrappedTagPatterns', 'Spending cadence') }}</span>
        <h2 class="slide-title">{{ t('insights.wrappedPatternsTitle', 'Daily patterns') }}</h2>

        <div v-if="data.biggestExpense" class="splurge-card">
          <div class="splurge-header">
            <Flame :size="18" class="pill-accent-icon" />
            <span>{{ t('insights.wrappedBiggestSplurge', 'Largest single outflow') }}</span>
          </div>
          <div class="splurge-amount">
            <MoneyText :amount="data.biggestExpense.amount" />
          </div>
          <p class="splurge-note">{{ data.biggestExpense.note }}</p>
          <small class="splurge-date">{{ data.biggestExpense.date }}</small>
        </div>

        <div v-if="data.busiestDayOfWeek" class="day-rhythm-card">
          <div class="day-icon">
            <Calendar :size="20" class="pill-accent-icon" />
          </div>
          <div>
            <h4>{{ data.busiestDayOfWeek.dayName }} {{ t('insights.wrappedFavDay', 'was your busiest spending day') }}</h4>
            <p>
              {{ data.busiestDayOfWeek.count }} {{ t('insights.wrappedTxsTotal', 'transactions totaling') }}
              <strong><MoneyText :amount="data.busiestDayOfWeek.totalAmount" /></strong>
            </p>
          </div>
        </div>
      </div>

      <!-- SLIDE 3: Monthly Summary Badge -->
      <div v-else-if="currentSlide === 3" class="slide-content slide-3">
        <span class="slide-tag">{{ t('insights.wrappedTagBadge', 'Monthly summary') }}</span>
        <h2 class="slide-title">{{ t('insights.wrappedBadgeTitle', 'Ledger profile') }}</h2>

        <div class="badge-hero-card">
          <div class="badge-emoji-box">
            <IconByName :name="data.badge.icon" :size="32" class="pill-accent-icon" />
          </div>
          <h3 class="badge-title">{{ data.badge.title }}</h3>
          <p class="badge-subtitle">{{ data.badge.subtitle }}</p>

          <div class="milestones-row">
            <div class="milestone-box">
              <strong>{{ data.totalTransactions }}</strong>
              <small>{{ t('insights.wrappedLoggedTxs', 'Entries') }}</small>
            </div>
            <div v-if="data.debtsPaidTotal > 0" class="milestone-box">
              <strong><MoneyText :amount="data.debtsPaidTotal" /></strong>
              <small>{{ t('insights.wrappedDebtsRepaid', 'Debts repaid') }}</small>
            </div>
            <div class="milestone-box">
              <strong><MoneyText :amount="data.dailyAverage" /></strong>
              <small>{{ t('insights.wrappedDailyAvg', 'Daily average') }}</small>
            </div>
          </div>
        </div>
      </div>

      <!-- SLIDE 4: Summary & Share -->
      <div v-else-if="currentSlide === 4" class="slide-content slide-4">
        <span class="slide-tag">{{ t('insights.wrappedTagComplete', 'Summary') }}</span>
        <h2 class="slide-title">{{ t('insights.wrappedSummaryTitle', 'Monthly Summary') }}</h2>

        <!-- Shareable card -->
        <div class="summary-share-card">
          <div class="share-card-header">
            <div class="brand-row">
              <strong>WhereDidItGo</strong>
            </div>
            <span class="month-pill">{{ data.monthLabel }}</span>
          </div>

          <div class="share-badge-highlight">
            <div class="share-icon-box">
              <IconByName :name="data.badge.icon" :size="20" class="pill-accent-icon" />
            </div>
            <div>
              <h4>{{ data.badge.title }}</h4>
              <p>{{ data.badge.subtitle }}</p>
            </div>
          </div>

          <div class="share-stats-grid">
            <div class="share-stat">
              <small>{{ t('insights.wrappedSpent', 'Spent') }}</small>
              <strong><MoneyText :amount="data.totalOutflow" /></strong>
            </div>
            <div class="share-stat">
              <small>{{ t('insights.wrappedSavingsRate', 'Savings') }}</small>
              <strong class="text-emerald">{{ data.savingsRate }}%</strong>
            </div>
            <div v-if="data.topCategory" class="share-stat">
              <small>{{ t('insights.wrappedTopCategory', 'Top Category') }}</small>
              <strong>{{ data.topCategory.name }}</strong>
            </div>
            <div class="share-stat">
              <small>{{ t('insights.wrappedTransactions', 'Entries') }}</small>
              <strong>{{ data.totalTransactions }}</strong>
            </div>
          </div>

          <div class="privacy-seal">
            <CheckCircle2 :size="14" class="text-emerald" />
            <span>Local-first & private</span>
          </div>
        </div>

        <div class="action-buttons-wrap">
          <AppButton block variant="filled" size="lg" class="share-btn" @click.stop="shareWrapped">
            <Share2 :size="18" />
            <span>{{ t('insights.wrappedShareBtn', 'Copy summary') }}</span>
          </AppButton>
          <AppButton block variant="tonal" size="md" class="close-pill-btn" @click.stop="emit('close')">
            {{ t('common.close', 'Close') }}
          </AppButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.wrapped-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(15, 15, 16, 0.88);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  user-select: none;
}

.wrapped-container {
  position: relative;
  width: 100%;
  max-width: 400px;
  height: 90vh;
  max-height: 760px;
  background: #0f0f10;
  border-radius: var(--radius-xl);
  border: 1px solid rgba(237, 237, 237, 0.08);
  box-shadow: 0 24px 48px rgba(0, 0, 0, 0.6);
  display: flex;
  flex-direction: column;
  padding: var(--space-5);
  box-sizing: border-box;
  overflow: hidden;
}

/* Progress bar segments at the top */
.progress-bars-row {
  display: flex;
  gap: var(--space-1);
  margin-bottom: var(--space-4);
}

.progress-bar-track {
  flex: 1;
  height: 3px;
  background: rgba(237, 237, 237, 0.14);
  border-radius: var(--radius-full);
  overflow: hidden;
}

.progress-bar-fill {
  height: 100%;
  background: #2dd4bf;
  border-radius: var(--radius-full);
  transition: width 0.05s linear;
}

/* Header */
.story-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-4);
  z-index: 10;
}

.story-badge-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-md);
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
  font-size: var(--text-caption);
  font-weight: 500;
  color: #ededed;
}

.pill-accent-icon {
  color: #2dd4bf;
}

.close-btn {
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
  border-radius: 50%;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #a1a1a6;
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-standard), background-color var(--duration-fast) var(--ease-standard);
}

.close-btn:hover {
  background: #19191b;
  color: #ededed;
}

.close-btn:active {
  transform: scale(0.96);
}

/* Slide content */
.slide-content {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  animation: slideFadeIn var(--duration-normal) var(--ease-standard) both;
  z-index: 5;
}

@keyframes slideFadeIn {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.slide-tag {
  font-size: var(--text-caption);
  font-weight: 500;
  color: #2dd4bf;
  margin-bottom: var(--space-1);
}

.slide-title {
  font-family: 'Fraunces', Georgia, serif;
  font-size: 1.625rem;
  font-weight: 500;
  letter-spacing: -0.02em;
  color: #ededed;
  margin: 0 0 var(--space-5);
  line-height: 1.15;
}

/* Editorial surfaces */
.hero-metric-box {
  padding: var(--space-5);
  border-radius: var(--radius-lg);
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
  margin-bottom: var(--space-3);
}

.metric-caption {
  font-size: var(--text-caption);
  color: #85858b;
  font-weight: 500;
}

.huge-money {
  font-size: 2.125rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  margin: var(--space-1) 0 var(--space-3);
  font-variant-numeric: tabular-nums;
}

.sub-stats-row {
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding-top: var(--space-3);
  border-top: 1px solid rgba(237, 237, 237, 0.08);
}

.sub-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sub-label {
  font-size: var(--text-caption);
  color: #85858b;
  font-weight: 500;
}

.sub-val {
  font-size: 1rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.stat-divider {
  width: 1px;
  height: 28px;
  background: rgba(237, 237, 237, 0.08);
}

.savings-card {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-4);
  border-radius: var(--radius-lg);
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
}

.savings-circle {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: #19191b;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border: 1px solid rgba(45, 212, 191, 0.35);
}

.savings-circle strong {
  font-size: 1.0625rem;
  font-weight: 600;
  color: #ededed;
  font-variant-numeric: tabular-nums;
}

.savings-circle small {
  font-size: 10px;
  font-weight: 500;
  color: #2dd4bf;
}

.savings-info h4 {
  font-size: var(--text-body);
  font-weight: 500;
  margin: 0 0 2px;
  color: #ededed;
}

.savings-info p {
  font-size: var(--text-label);
  color: #a1a1a6;
  margin: 0;
  line-height: 1.4;
}

/* Slide 1 Top Category */
.top-cat-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--space-6) var(--space-4);
  border-radius: var(--radius-lg);
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
  margin-bottom: var(--space-3);
  text-align: center;
}

.top-cat-icon-halo {
  width: 64px;
  height: 64px;
  border-radius: var(--radius-lg);
  border: 1px solid rgba(237, 237, 237, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: var(--space-3);
  color: #ededed;
}

.top-cat-name {
  font-size: 1.25rem;
  font-weight: 500;
  color: #ededed;
  margin: 0 0 var(--space-1);
}

.top-cat-amount {
  font-size: 1.875rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: #ededed;
  margin-bottom: var(--space-2);
  font-variant-numeric: tabular-nums;
}

.top-cat-pct-badge {
  display: inline-block;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-xs);
  background: #19191b;
  border: 1px solid rgba(237, 237, 237, 0.08);
  color: #2dd4bf;
  font-size: var(--text-caption);
  font-weight: 500;
}

.runner-ups-list {
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.runner-up-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--text-label);
}

.runner-rank {
  font-weight: 500;
  color: #85858b;
  width: 24px;
}

.runner-name {
  flex: 1;
  color: #ededed;
  font-weight: 400;
}

.runner-amt {
  font-weight: 500;
  color: #ededed;
  font-variant-numeric: tabular-nums;
}

/* Slide 2 Splurge & Rhythm */
.splurge-card {
  padding: var(--space-5);
  border-radius: var(--radius-lg);
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
  margin-bottom: var(--space-3);
}

.splurge-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-caption);
  font-weight: 500;
  color: #a1a1a6;
  margin-bottom: var(--space-2);
}

.splurge-amount {
  font-size: 1.875rem;
  font-weight: 600;
  color: #ededed;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.splurge-note {
  font-size: var(--text-body);
  color: #ededed;
  margin: var(--space-1) 0;
}

.splurge-date {
  font-size: var(--text-caption);
  color: #85858b;
  font-weight: 400;
}

.day-rhythm-card {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-4);
  border-radius: var(--radius-lg);
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
}

.day-icon {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  background: #19191b;
  border: 1px solid rgba(237, 237, 237, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.day-rhythm-card h4 {
  font-size: var(--text-body);
  font-weight: 500;
  margin: 0 0 2px;
  color: #ededed;
}

.day-rhythm-card p {
  font-size: var(--text-caption);
  color: #a1a1a6;
  margin: 0;
}

/* Slide 3 Badge */
.badge-hero-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: var(--space-6) var(--space-4);
  border-radius: var(--radius-lg);
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
}

.badge-emoji-box {
  width: 72px;
  height: 72px;
  border-radius: var(--radius-lg);
  background: #19191b;
  border: 1px solid rgba(237, 237, 237, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: var(--space-4);
}

.badge-title {
  font-size: 1.375rem;
  font-weight: 500;
  letter-spacing: -0.015em;
  color: #ededed;
  margin: 0 0 var(--space-1);
}

.badge-subtitle {
  font-size: var(--text-label);
  color: #a1a1a6;
  margin: 0 0 var(--space-5);
  line-height: 1.4;
}

.milestones-row {
  display: flex;
  width: 100%;
  justify-content: space-around;
  padding-top: var(--space-4);
  border-top: 1px solid rgba(237, 237, 237, 0.08);
}

.milestone-box {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.milestone-box strong {
  font-size: 1.0625rem;
  font-weight: 600;
  color: #ededed;
  font-variant-numeric: tabular-nums;
}

.milestone-box small {
  font-size: var(--text-caption);
  color: #85858b;
  font-weight: 400;
}

/* Slide 4 Summary & Share */
.summary-share-card {
  padding: var(--space-5);
  border-radius: var(--radius-lg);
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
  margin-bottom: var(--space-4);
  display: flex;
  flex-direction: column;
}

.share-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-4);
}

.brand-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: #ededed;
  font-size: var(--text-body);
  font-weight: 500;
}

.month-pill {
  font-size: var(--text-caption);
  font-weight: 500;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-xs);
  background: #19191b;
  border: 1px solid rgba(237, 237, 237, 0.08);
  color: #a1a1a6;
}

.share-badge-highlight {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: #19191b;
  border: 1px solid rgba(237, 237, 237, 0.08);
  margin-bottom: var(--space-4);
}

.share-icon-box {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-sm);
  background: #141415;
  border: 1px solid rgba(237, 237, 237, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.share-badge-highlight h4 {
  font-size: var(--text-body);
  font-weight: 500;
  margin: 0;
  color: #ededed;
}

.share-badge-highlight p {
  font-size: var(--text-caption);
  margin: 2px 0 0;
  color: #a1a1a6;
  line-height: 1.35;
}

.share-stats-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}

.share-stat {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: #19191b;
  border: 1px solid rgba(237, 237, 237, 0.08);
}

.share-stat small {
  font-size: var(--text-caption);
  font-weight: 400;
  color: #85858b;
}

.share-stat strong {
  font-size: 1.125rem;
  font-weight: 600;
  color: #ededed;
  font-variant-numeric: tabular-nums;
}

.privacy-seal {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  font-size: var(--text-caption);
  font-weight: 500;
  color: #4ade80;
  background: #19191b;
  border: 1px solid rgba(74, 222, 128, 0.24);
  border-radius: var(--radius-xs);
  padding: var(--space-1) var(--space-3);
  margin: 0 auto;
}

.action-buttons-wrap {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.share-btn {
  background: #ededed;
  color: #141415;
  font-weight: 500;
  border-radius: var(--radius-md);
  height: 44px;
}

.close-pill-btn {
  background: #19191b;
  border: 1px solid rgba(237, 237, 237, 0.08);
  color: #ededed;
  border-radius: var(--radius-md);
  height: 44px;
  font-weight: 500;
}

/* Semantic text tones */
.text-rose {
  color: #f87171;
}

.text-emerald {
  color: #4ade80;
}
</style>
