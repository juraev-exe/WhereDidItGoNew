<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Flame, Moon, Settings, Sun, Wallet } from '@lucide/vue'
import { getThemeTransitionOrigin } from '@/lib/theme-transition'
import { toggleOffFeedback, toggleOnFeedback } from '@/services/native/haptics'
import { useSettingsStore } from '@/stores/settings'
import { useTransactionsStore } from '@/stores/transactions'

const { t } = useI18n()
const settings = useSettingsStore()
const transactions = useTransactionsStore()
const spinning = ref(false)

const streakLabel = computed(() =>
  transactions.streak.current > 0
    ? t('streak.active', { count: transactions.streak.current })
    : t('streak.none'),
)

async function toggleTheme(event: MouseEvent) {
  spinning.value = true
  // Light and dark only; OLED is chosen in Settings.
  const nextMode = settings.resolvedTheme === 'light' ? 'dark' : 'light'
  await settings.setTheme(nextMode, getThemeTransitionOrigin(event))
  if (nextMode === 'dark') void toggleOnFeedback()
  else void toggleOffFeedback()
  setTimeout(() => { spinning.value = false }, 400)
}
</script>

<template>
  <div class="header-actions">
    <!-- Streak Day Indicator -->
    <RouterLink
      to="/insights"
      class="streak-btn"
      :class="{ 'streak-active': transactions.streak.current > 0, 'streak-today': transactions.streak.activeToday }"
      :aria-label="streakLabel"
      :title="streakLabel"
    >
      <Flame :size="17" class="streak-flame" />
      <span class="streak-count">{{ transactions.streak.current }}</span>
    </RouterLink>

    <!-- Theme Toggle -->
    <button
      type="button"
      class="icon-btn"
      :class="{ 'icon-spinning': spinning }"
      :aria-label="t('settings.appearance')"
      :disabled="settings.themeTransitioning"
      @click="toggleTheme"
    >
      <Moon v-if="settings.resolvedTheme === 'light'" :size="19" />
      <Sun v-else :size="19" />
    </button>

    <!-- Accounts -->
    <RouterLink to="/accounts" class="icon-btn" :aria-label="t('home.accounts')">
      <Wallet :size="19" />
    </RouterLink>

    <!-- Settings -->
    <RouterLink to="/settings" class="icon-btn" :aria-label="t('home.settings')">
      <Settings :size="19" />
    </RouterLink>
  </div>
</template>

<style scoped>
.header-actions {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

/* Streak Pill Button */
.streak-btn {
  height: var(--touch-min);
  padding: 0 var(--space-3) 0 var(--space-2);
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  border-radius: var(--radius-full);
  color: var(--color-muted);
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  text-decoration: none;
  cursor: pointer;
  transition:
    background var(--duration-fast) var(--ease-standard),
    border-color var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard);
}

.header-actions svg {
  stroke-width: 1.5;
}

.streak-flame {
  color: var(--color-muted);
  transition: color var(--duration-fast) var(--ease-standard);
}

.streak-count {
  font-size: var(--text-label);
  font-weight: 500;
  font-family: var(--font-body);
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
  line-height: 1;
}

.streak-active {
  background: color-mix(in srgb, var(--color-warning) 10%, var(--color-surface));
  border-color: color-mix(in srgb, var(--color-warning) 28%, transparent);
}

.streak-active .streak-flame {
  color: var(--color-warning);
}

.streak-active .streak-count {
  color: var(--color-on-surface);
}

.streak-btn:hover {
  background: var(--color-surface-container);
}

.streak-btn:active {
  transform: scale(0.97);
}

/* Icon Buttons */
.icon-btn {
  width: var(--touch-min);
  height: var(--touch-min);
  display: grid;
  place-items: center;
  border-radius: var(--radius-full);
  color: var(--color-on-surface-variant);
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  transition:
    background var(--duration-fast) var(--ease-standard),
    color var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard);
  text-decoration: none;
  cursor: pointer;
}

.icon-btn:hover {
  background: var(--color-surface-container);
  color: var(--color-on-surface);
}

.icon-btn:active {
  transform: scale(0.96);
}

.icon-btn:disabled {
  cursor: wait;
  opacity: 0.72;
}

.icon-spinning {
  transform: scale(0.96);
}
</style>

<style>
/* On narrow screens (320px) the buttons drop to their own line instead of running off the right edge. */
*:has(> .header-actions) {
  flex-wrap: wrap;
}

*:has(> .header-actions) > .header-actions {
  margin-left: auto;
}

/* 360px phones still fit one row with a tighter gap. */
@media (max-width: 374px) {
  :is(header, div):has(> .header-actions.header-actions) {
    column-gap: var(--space-2);
  }
}
</style>
