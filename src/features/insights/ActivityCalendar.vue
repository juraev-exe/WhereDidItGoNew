<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarClock, Flame, Trophy, X } from '@lucide/vue'
import MoneyText from '@/components/ui/MoneyText.vue'
import { formatTxDate, type ActivityHeatmap, type CalendarDay } from '@/services/stats'
import { weekdayLabels } from '@/lib/dates'
import { useSettingsStore } from '@/stores/settings'
import { useRecurringStore } from '@/stores/recurring'
import { tickFeedback } from '@/services/native/haptics'

const props = defineProps<{
  heatmap: ActivityHeatmap
}>()

const { t } = useI18n()
const settings = useSettingsStore()
const scroller = ref<HTMLElement | null>(null)
const selectedDate = ref<string | null>(null)

const weekdays = computed(() => weekdayLabels(settings.intlLocale, 'short'))
const recurringStore = useRecurringStore()

onMounted(() => {
  recurringStore.start()
})

const upcomingByDate = computed(() => {
  const map = new Map<string, typeof recurringStore.items>()
  const futureDays = props.heatmap.days.filter((d) => d.future)
  for (const day of futureDays) {
    const dayNum = Number.parseInt(day.date.slice(8, 10), 10)
    const matches = recurringStore.items.filter((r) => r.dayOfMonth === dayNum)
    if (matches.length > 0) {
      map.set(day.date, matches)
    }
  }
  return map
})

const selected = computed<CalendarDay | null>(() => {
  if (!selectedDate.value) return null
  return props.heatmap.days.find((d) => d.date === selectedDate.value) ?? null
})

const selectedUpcoming = computed(() => {
  if (!selectedDate.value) return []
  return upcomingByDate.value.get(selectedDate.value) ?? []
})

// GitHub-style Streak and Total Stats calculation
const stats = computed(() => {
  const pastDays = props.heatmap.days.filter((d) => !d.future)
  let totalTx = 0
  let longestStreak = 0
  let tempStreak = 0
  let currentStreak = 0

  for (const day of pastDays) {
    totalTx += day.count
    if (day.count > 0) {
      tempStreak++
      if (tempStreak > longestStreak) longestStreak = tempStreak
    } else {
      tempStreak = 0
    }
  }

  // Calculate current streak backwards from today
  for (let i = pastDays.length - 1; i >= 0; i--) {
    const d = pastDays[i]
    if (d && d.count > 0) {
      currentStreak++
    } else if (i === pastDays.length - 1 && d && d.count === 0) {
      // Today hasn't had activity yet, allow checking from yesterday
      continue
    } else {
      break
    }
  }

  return {
    totalTx,
    activeDays: props.heatmap.activeDays,
    longestStreak,
    currentStreak,
  }
})

function cellLabel(day: CalendarDay): string {
  const date = formatTxDate(day.date, settings.intlLocale)
  const up = upcomingByDate.value.get(day.date)
  if (up && up.length > 0) {
    const names = up.map((u) => u.note || t('insights.subscription')).join(', ')
    return `${date}: ${t('insights.upcomingDay', { names })}`
  }
  if (day.future) return date
  return `${date}: ${t('activity.transactionsCount', { count: day.count })}`
}

function selectDay(day: CalendarDay) {
  const hasUpcoming = upcomingByDate.value.has(day.date)
  if (day.future && !hasUpcoming) return
  void tickFeedback()
  selectedDate.value = selectedDate.value === day.date ? null : day.date
}

async function scrollToEnd() {
  await nextTick()
  const el = scroller.value
  if (!el) return
  el.scrollLeft = el.scrollWidth
}

onMounted(scrollToEnd)
watch(() => props.heatmap.start, scrollToEnd)
</script>

<template>
  <section class="github-card" :aria-label="t('insights.activity')">
    <!-- GitHub Stats Header -->
    <div class="github-header">
      <div class="header-main">
        <h2 class="title">{{ t('insights.yearTotal', { count: stats.totalTx }) }}</h2>
        <p class="subtitle">
          {{
            heatmap.activeDays
              ? t('insights.activityLede', { count: heatmap.activeDays })
              : t('insights.activityNone')
          }}
        </p>
      </div>

      <!-- Quick Streak Chips -->
      <div class="streak-chips">
        <div class="chip">
          <Flame :size="13" class="chip-icon icon-fire" />
          <span class="chip-label">{{ t('insights.streakShort', { count: stats.currentStreak }) }}</span>
        </div>
        <div class="chip">
          <Trophy :size="13" class="chip-icon icon-trophy" />
          <span class="chip-label">{{ t('insights.maxShort', { count: stats.longestStreak }) }}</span>
        </div>
      </div>
    </div>

    <!-- GitHub Contribution Graph Heatmap Scroller -->
    <div ref="scroller" class="scroller" data-h-scroll tabindex="0">
      <div
        class="github-graph"
        :style="{
          '--weeks': heatmap.weeks,
        }"
      >
        <!-- Month labels along top row -->
        <div class="months" aria-hidden="true">
          <span
            v-for="m in heatmap.monthLabels"
            :key="`${m.weekIndex}-${m.label}`"
            class="month-label"
            :style="{ gridColumn: m.weekIndex + 1 }"
          >
            {{ m.label }}
          </span>
        </div>

        <!-- Weekday labels column on left (Mon, Wed, Fri) -->
        <div class="weekdays" aria-hidden="true">
          <span class="wday-label"></span>
          <span class="wday-label">{{ weekdays[1] || 'Mon' }}</span>
          <span class="wday-label"></span>
          <span class="wday-label">{{ weekdays[3] || 'Wed' }}</span>
          <span class="wday-label"></span>
          <span class="wday-label">{{ weekdays[5] || 'Fri' }}</span>
          <span class="wday-label"></span>
        </div>

        <!-- Heatmap Squares Grid (7 rows x N weeks) -->
        <div class="cells-grid">
          <button
            v-for="day in heatmap.days"
            :key="day.date"
            type="button"
            class="square"
            :class="[
              `lvl-${day.level}`,
              {
                future: day.future && !upcomingByDate.has(day.date),
                'has-upcoming': upcomingByDate.has(day.date),
                active: selectedDate === day.date,
              },
            ]"
            :disabled="day.future && !upcomingByDate.has(day.date)"
            :aria-label="cellLabel(day)"
            :title="cellLabel(day)"
            :aria-pressed="selectedDate === day.date"
            @click="selectDay(day)"
          />
        </div>
      </div>
    </div>

    <!-- GitHub Foot Bar -->
    <div class="github-foot">
      <div v-if="selectedUpcoming.length" class="selection-pill upcoming-pill">
        <CalendarClock :size="14" class="upcoming-icon" />
        <span class="sel-date">{{ formatTxDate(selectedDate!, settings.intlLocale) }}</span>
        <span class="sel-dot">·</span>
        <span class="upcoming-desc">
          {{ selectedUpcoming.map((u) => u.note || t('insights.subscription')).join(', ') }}
        </span>
        <span class="sel-dot">·</span>
        <span class="expense-tag">
          <MoneyText :amount="selectedUpcoming.reduce((acc, u) => acc + (u.type === 'expense' ? u.amount : -u.amount), 0)" signed="expense" />
        </span>
        <button type="button" class="clear-sel-btn" :aria-label="t('common.close', 'Close')" @click="selectedDate = null">
          <X :size="12" />
        </button>
      </div>
      <div v-else-if="selected" class="selection-pill">
        <span class="sel-date">{{ formatTxDate(selected.date, settings.intlLocale) }}</span>
        <span class="sel-dot">·</span>
        <span class="sel-count">{{ t('activity.transactionsCount', { count: selected.count }) }}</span>
        <template v-if="selected.expense">
          <span class="sel-dot">·</span>
          <span class="expense-tag">
            <MoneyText :amount="selected.expense" signed="expense" />
          </span>
        </template>
        <template v-else-if="selected.income">
          <span class="sel-dot">·</span>
          <span class="income-tag">
            <MoneyText :amount="selected.income" signed="income" />
          </span>
        </template>
        <button type="button" class="clear-sel-btn" :aria-label="t('common.close', 'Close')" @click="selectedDate = null">
          <X :size="12" />
        </button>
      </div>
      <p v-else class="foot-hint">{{ t('insights.activityHint', 'Click any square for details') }}</p>

      <!-- GitHub Scale Legend -->
      <div class="scale-legend" aria-hidden="true">
        <span>{{ t('insights.less', 'Less') }}</span>
        <i class="legend-box lvl-0" />
        <i class="legend-box lvl-1" />
        <i class="legend-box lvl-2" />
        <i class="legend-box lvl-3" />
        <i class="legend-box lvl-4" />
        <span>{{ t('insights.more', 'More') }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.github-card {
  padding: var(--space-4);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  overflow: hidden;
}

/* Header */
.github-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.header-main {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.title {
  font-size: var(--text-title);
  font-weight: 500;
  color: var(--color-on-surface);
  font-family: var(--font-display);
  letter-spacing: -0.015em;
}

.subtitle {
  font-size: var(--text-caption);
  font-weight: 400;
  color: var(--color-muted);
}

.streak-chips {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: 4px var(--space-2);
  border-radius: var(--radius-xs);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  font-size: 11px;
  color: var(--color-on-surface-variant);
}

.chip strong {
  color: var(--color-on-surface);
}

.chip-icon {
  flex-shrink: 0;
}

.icon-fire {
  color: var(--color-warning);
}

.icon-trophy {
  color: var(--color-warning);
}

/* Scroller & Graph */
.scroller {
  overflow-x: auto;
  overflow-y: hidden;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  overscroll-behavior-x: contain;
  padding: 8px 4px 6px 2px;
}

.scroller::-webkit-scrollbar {
  display: none;
}

.github-graph {
  --cell: 10.5px;
  --gap: 3px;
  display: grid;
  grid-template-columns: 28px max-content;
  grid-template-rows: 20px auto;
  column-gap: 6px;
  width: max-content;
  padding: 2px 2px;
}

/* Month labels along top */
.months {
  grid-column: 2;
  display: grid;
  grid-template-columns: repeat(var(--weeks), var(--cell));
  column-gap: var(--gap);
  font-size: 10px;
  font-weight: 500;
  color: var(--color-muted);
  line-height: 1;
  align-items: center;
  height: 20px;
  margin-bottom: 2px;
}

.month-label {
  white-space: nowrap;
  overflow: visible;
}

/* Weekday labels along left */
.weekdays {
  grid-row: 2;
  display: grid;
  grid-template-rows: repeat(7, var(--cell));
  row-gap: var(--gap);
  font-size: 9px;
  font-weight: 500;
  color: var(--color-muted);
  line-height: var(--cell);
  user-select: none;
}

.wday-label {
  height: var(--cell);
  line-height: var(--cell);
  display: flex;
  align-items: center;
}

/* Squares grid */
.cells-grid {
  grid-column: 2;
  grid-row: 2;
  display: grid;
  grid-template-rows: repeat(7, var(--cell));
  grid-auto-flow: column;
  grid-auto-columns: var(--cell);
  gap: var(--gap);
}

.square {
  width: var(--cell);
  height: var(--cell);
  border-radius: 2px;
  padding: 0;
  margin: 0;
  min-height: 0;
  transition: transform var(--duration-fast) var(--ease-standard), outline var(--duration-fast) var(--ease-standard);
  cursor: pointer;
  box-sizing: border-box;
}

.square:hover:not(.future) {
  transform: scale(1.12);
  z-index: 5;
}

.square:focus-visible {
  outline: 2px solid var(--heat-focus);
  outline-offset: 1px;
  z-index: 6;
}

.square.active {
  outline: 2px solid var(--heat-focus);
  outline-offset: 1px;
  transform: scale(1.2);
  z-index: 5;
}

.square.future {
  opacity: 0.12;
  cursor: default;
}

.square.has-upcoming {
  opacity: 0.9 !important;
  border: 1.5px dashed var(--color-primary, #60a5fa) !important;
  background: rgba(96, 165, 250, 0.22) !important;
  cursor: pointer !important;
  position: relative;
}

.square.has-upcoming::after {
  content: '';
  position: absolute;
  top: 1px;
  right: 1px;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--color-primary, #60a5fa);
}

.upcoming-pill {
  border-color: rgba(96, 165, 250, 0.45) !important;
  background: rgba(96, 165, 250, 0.12) !important;
}

.upcoming-icon {
  color: var(--color-primary, #60a5fa);
}

.upcoming-desc {
  font-weight: 600;
  color: var(--color-on-surface, #fff);
}

/* ═══════════════════════════════════════════════
   Heat scale — see --heat-* in tokens.css
   ═══════════════════════════════════════════════ */

.lvl-0 { background-color: var(--heat-0); }
.lvl-1 { background-color: var(--heat-1); }
.lvl-2 { background-color: var(--heat-2); }
.lvl-3 { background-color: var(--heat-3); }
.lvl-4 { background-color: var(--heat-4); }

.lvl-0,
.lvl-1,
.lvl-2,
.lvl-3,
.lvl-4 {
  border: 1px solid var(--heat-border);
}

/* Foot Bar */
.github-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  font-size: 0.8rem;
  color: var(--color-muted);
  padding-top: 10px;
  border-top: 1px solid var(--color-outline-variant);
}

.selection-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: var(--radius-full);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--color-on-surface);
  animation: popSpring 0.2s var(--ease-spring) both;
}

.sel-date {
  font-weight: 600;
}

.sel-dot {
  color: var(--color-muted);
}

.sel-count {
  color: var(--color-on-surface-variant);
}

.expense-tag {
  color: var(--color-expense);
  font-weight: 600;
}

.income-tag {
  color: var(--color-income);
  font-weight: 600;
}

.clear-sel-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--color-outline) 30%, transparent);
  border: none;
  color: var(--color-muted);
  cursor: pointer;
  margin-left: 2px;
}

.foot-hint {
  font-size: 0.78rem;
  color: var(--color-muted);
}

.scale-legend {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 500;
  color: var(--color-muted);
  margin-left: auto;
}

.legend-box {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  display: block;
  box-sizing: border-box;
}

@media (min-width: 500px) {
  .github-graph {
    --cell: 11px;
  }
  .legend-box {
    width: 11px;
    height: 11px;
  }
}
</style>
