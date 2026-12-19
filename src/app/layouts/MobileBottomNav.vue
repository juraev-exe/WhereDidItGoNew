<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ChartPie, FolderKanban, HandCoins, Home, List, PiggyBank, Plus } from '@lucide/vue'
import { useUiStore } from '@/stores/ui'
import { useSettingsStore } from '@/stores/settings'
import { tickFeedback } from '@/services/native/haptics'

const { t, locale } = useI18n()
const route = useRoute()
const ui = useUiStore()
const settings = useSettingsStore()
const navElement = ref<HTMLElement | null>(null)
const indicatorStyle = ref({
  width: '0px',
  height: '0px',
  transform: 'translate3d(0, 0, 0)',
  opacity: '0',
})
const indicatorMotionKey = ref(0)

let indicatorFrame = 0
let navResizeObserver: ResizeObserver | null = null

function updateIndicator(animate = false) {
  cancelAnimationFrame(indicatorFrame)
  indicatorFrame = requestAnimationFrame(() => {
    const nav = navElement.value
    const navInner = nav?.querySelector<HTMLElement>('.nav-inner')
    const activeTab = nav?.querySelector<HTMLElement>('.tab--active')
    if (!navInner || !activeTab) {
      indicatorStyle.value = { ...indicatorStyle.value, opacity: '0' }
      return
    }

    const navBounds = navInner.getBoundingClientRect()
    const tabBounds = activeTab.getBoundingClientRect()
    const inset = 4
    indicatorStyle.value = {
      width: `${tabBounds.width + inset * 2}px`,
      height: `${tabBounds.height + 4}px`,
      transform: `translate3d(${tabBounds.left - navBounds.left - inset}px, ${tabBounds.top - navBounds.top - 2}px, 0)`,
      opacity: '1',
    }
    if (animate) indicatorMotionKey.value += 1
  })
}

watch(() => route.name, () => updateIndicator(true), { flush: 'post' })

watch(
  () => [
    locale.value,
    settings.navLabelStyle,
    settings.showActivityTab,
    settings.showCategoriesTab,
    settings.showDebtsTab,
    settings.showBudgetsTab,
    settings.showInsightsTab,
  ],
  () => updateIndicator(),
  { flush: 'post' },
)

onMounted(() => {
  updateIndicator()
  if (navElement.value) {
    navResizeObserver = new ResizeObserver(() => updateIndicator())
    navResizeObserver.observe(navElement.value)
  }
})

onUnmounted(() => {
  cancelAnimationFrame(indicatorFrame)
  navResizeObserver?.disconnect()
})

function toggleAdd() {
  if (ui.addSheetOpen) {
    ui.closeAdd()
  } else {
    ui.openAdd()
  }
}
</script>

<template>
  <nav
    ref="navElement"
    class="nav"
    :class="{ 'nav--hidden': ui.isAnyModalOpen, 'nav--icons-only': settings.navLabelStyle === 'icons' }"
    :aria-label="t('nav.main')"
  >
    <div class="nav-inner">
      <span class="nav-indicator" :style="indicatorStyle" aria-hidden="true">
        <span
          :key="indicatorMotionKey"
          class="nav-indicator-glint"
          :class="{ 'nav-indicator-glint--active': indicatorMotionKey > 0 }"
        />
      </span>
      <!-- Left side tabs (3 tabs) -->
      <div class="nav-side nav-side--left">
        <!-- Home tab -->
        <RouterLink
          to="/"
          class="tab"
          :class="{ 'tab--active': route.name === 'home' }"
          :aria-label="t('nav.home')"
          @click="tickFeedback()"
        >
          <Home :size="20" />
          <span v-if="settings.navLabelStyle === 'labels'">{{ t('nav.home') }}</span>
        </RouterLink>

        <!-- Activity Tab -->
        <RouterLink
          v-if="settings.showActivityTab"
          to="/activity"
          class="tab"
          :class="{ 'tab--active': route.name === 'activity' }"
          :aria-label="t('nav.activity')"
          @click="tickFeedback()"
        >
          <List :size="20" />
          <span v-if="settings.navLabelStyle === 'labels'">{{ t('nav.activity') }}</span>
        </RouterLink>

        <!-- Categories Tab -->
        <RouterLink
          v-if="settings.showCategoriesTab"
          to="/categories"
          class="tab"
          :class="{ 'tab--active': route.name === 'categories' }"
          :aria-label="t('nav.categories')"
          @click="tickFeedback()"
        >
          <FolderKanban :size="20" />
          <span v-if="settings.navLabelStyle === 'labels'">{{ t('nav.categories') }}</span>
        </RouterLink>
      </div>

      <!-- Dead-Center FAB Button -->
      <div class="nav-center-slot">
        <button
          type="button"
          class="fab"
          :class="{ 'fab--open': ui.addSheetOpen }"
          :aria-label="t('nav.addTransaction')"
          :aria-expanded="ui.addSheetOpen"
          @click="toggleAdd"
        >
          <Plus :size="22" :stroke-width="1.75" />
        </button>
      </div>

      <!-- Right side tabs (3 tabs) -->
      <div class="nav-side nav-side--right">
        <!-- Debts Tab -->
        <RouterLink
          v-if="settings.showDebtsTab"
          to="/debts"
          class="tab"
          :class="{ 'tab--active': route.name === 'debts' }"
          :aria-label="t('nav.debts')"
          @click="tickFeedback()"
        >
          <HandCoins :size="20" />
          <span v-if="settings.navLabelStyle === 'labels'">{{ t('nav.debts') }}</span>
        </RouterLink>

        <!-- Budgets Tab -->
        <RouterLink
          v-if="settings.showBudgetsTab"
          to="/budgets"
          class="tab"
          :class="{ 'tab--active': route.name === 'budgets' }"
          :aria-label="t('nav.budgets')"
          @click="tickFeedback()"
        >
          <PiggyBank :size="20" />
          <span v-if="settings.navLabelStyle === 'labels'">{{ t('nav.budgets') }}</span>
        </RouterLink>

        <!-- Insights Tab -->
        <RouterLink
          v-if="settings.showInsightsTab"
          to="/insights"
          class="tab"
          :class="{ 'tab--active': route.name === 'insights' }"
          :aria-label="t('nav.insights')"
          @click="tickFeedback()"
        >
          <ChartPie :size="20" />
          <span v-if="settings.navLabelStyle === 'labels'">{{ t('nav.insights') }}</span>
        </RouterLink>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.nav {
  container-type: inline-size;
  container-name: nav;
  position: fixed;
  left: 0;
  right: 0;
  margin-inline: auto;
  bottom: calc(var(--space-3) + var(--safe-bottom));
  z-index: 40;
  width: min(
    calc(100% - (var(--space-3) * 2) - var(--safe-left) - var(--safe-right)),
    var(--content-max)
  );
  border-radius: var(--radius-xl);
  background: color-mix(in srgb, var(--color-surface) 44%, transparent);
  border: 1px solid color-mix(in srgb, var(--color-on-surface) 12%, transparent);
  box-shadow:
    0 14px 40px color-mix(in srgb, var(--color-background) 42%, transparent),
    0 0 24px color-mix(in srgb, var(--color-primary) 8%, transparent),
    inset 0 1px 0 color-mix(in srgb, var(--color-on-surface) 16%, transparent),
    inset 0 -1px 0 color-mix(in srgb, var(--color-on-surface) 7%, transparent);
  -webkit-backdrop-filter: blur(32px) saturate(185%);
  backdrop-filter: blur(32px) saturate(185%);
  isolation: isolate;
  padding: var(--space-1);
  transition: opacity var(--duration-fast) var(--ease-standard), transform var(--duration-normal) var(--ease-standard), visibility var(--duration-normal);
}

.nav::before {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: inherit;
  background:
    linear-gradient(
      122deg,
      color-mix(in srgb, var(--color-on-surface) 7%, transparent),
      transparent 36%
    ),
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-on-surface) 3%, transparent),
      transparent 48%,
      color-mix(in srgb, var(--color-primary) 2%, transparent)
    );
  content: '';
  pointer-events: none;
}

.nav--hidden {
  opacity: 0 !important;
  transform: translateY(140%) !important;
  pointer-events: none !important;
  visibility: hidden !important;
}

.nav-inner {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  min-height: calc(var(--nav-height) - var(--space-1));
  width: 100%;
}

.nav-side {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-evenly;
  min-width: 0;
}

.nav-side--right {
  justify-self: end;
  width: 100%;
}

.nav-center-slot {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 0 2px;
}

/* Content-sized rather than equal-width: short labels give their slack to long
   ones, which is what keeps Russian/Tajik names from truncating. */
.tab {
  flex: 0 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 44px;
  min-height: 44px;
  max-width: 84px;
  padding: 4px 1px;
  border-radius: var(--radius-md);
  color: var(--color-muted);
  /* Scales down on narrow screens so Russian/Tajik labels stay readable without clipping. */
  font-size: clamp(0.5625rem, 2.3vw, 0.6875rem);
  font-weight: 500;
  letter-spacing: 0;
  transition: color var(--duration-fast) var(--ease-standard),
              background var(--duration-fast) var(--ease-standard),
              transform var(--duration-fast) var(--ease-standard);
  text-decoration: none;
  position: relative;
  -webkit-tap-highlight-color: transparent;
}

.nav-indicator {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 0;
  border: 1px solid color-mix(in srgb, var(--color-primary) 38%, transparent);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, #fff 24%, transparent),
    0 3px 12px color-mix(in srgb, var(--color-primary) 14%, transparent);
  opacity: 0;
  pointer-events: none;
  transition:
    transform 320ms cubic-bezier(0.34, 1.18, 0.64, 1),
    width 180ms var(--ease-emphasized),
    height 180ms var(--ease-emphasized),
    opacity 120ms var(--ease-standard);
  will-change: transform, width, height;
}

.nav-indicator-glint {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: inherit;
  pointer-events: none;
}

.nav-indicator-glint::after {
  position: absolute;
  inset: 0;
  content: '';
  background: linear-gradient(
    108deg,
    transparent 24%,
    color-mix(in srgb, #fff 24%, transparent) 50%,
    transparent 76%
  );
  transform: translateX(-130%);
}

.nav-indicator-glint--active::after {
  animation: navIndicatorGlint 340ms var(--ease-emphasized) both;
}

@keyframes navIndicatorGlint {
  to {
    transform: translateX(130%);
  }
}

.tab > svg,
.tab > span {
  position: relative;
  z-index: 1;
}

.tab svg {
  stroke-width: 1.5;
  transition:
    transform 180ms var(--ease-emphasized),
    filter 180ms var(--ease-standard);
}

.tab:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

@media (hover: hover) and (pointer: fine) {
  .tab:hover {
    color: var(--color-on-surface);
  }
}

.tab:active {
  transform: scale(0.96);
}

.tab span {
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* When the bar itself doesn't have room for six labels — a small/older phone,
   a split-screen layout, a resized preview panel — drop to icon-only rather
   than truncating labels into unreadable fragments ("Cat", "Act"...). This is
   a fallback independent of the user's own icon/label choice in Settings,
   which still governs everything above this width. */
@container nav (max-width: 300px) {
  .tab span {
    display: none;
  }

  .tab {
    min-width: 36px;
    max-width: 48px;
    padding: var(--space-1);
  }
}

.tab--active {
  color: var(--color-primary);
  font-weight: 500;
}

.tab--active svg {
  animation: navIconSettle 180ms var(--ease-emphasized) both;
  filter: drop-shadow(0 1px 4px color-mix(in srgb, var(--color-primary) 28%, transparent));
  transform: translateY(-1px) scale(1.05);
}

@keyframes navIconSettle {
  0% {
    transform: translateY(2px) scale(0.82);
  }
  65% {
    transform: translateY(-2px) scale(1.09);
  }
  100% {
    transform: translateY(-1px) scale(1.05);
  }
}

/* Icon-only nav style */
.nav--icons-only .tab {
  min-width: 44px;
  max-width: 52px;
  padding: var(--space-2);
}

.nav--icons-only .tab--active {
  background: transparent;
}

.fab {
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  border-radius: var(--radius-full);
  background: var(--color-primary);
  color: var(--color-on-primary);
  box-shadow:
    0 5px 16px color-mix(in srgb, var(--color-primary) 30%, transparent),
    inset 0 1px 0 color-mix(in srgb, #fff 28%, transparent);
  display: grid;
  place-items: center;
  transition:
    transform 180ms var(--ease-emphasized),
    filter 180ms var(--ease-standard),
    box-shadow 180ms var(--ease-standard);
  cursor: pointer;
  border: none;
}

.fab svg {
  transition: transform 220ms var(--ease-emphasized);
}

.fab--open svg {
  transform: rotate(45deg);
}

.fab:hover {
  filter: brightness(0.94);
  box-shadow:
    0 7px 20px color-mix(in srgb, var(--color-primary) 38%, transparent),
    inset 0 1px 0 color-mix(in srgb, #fff 32%, transparent);
}

.fab:active {
  transform: scale(0.95);
}

@media (prefers-reduced-motion: reduce) {
  .nav,
  .tab,
  .nav-indicator,
  .nav-indicator-glint::after,
  .tab svg,
  .fab,
  .fab svg {
    transition-duration: 0.01ms;
  }

  .tab--active svg {
    animation: none;
  }

  .nav-indicator-glint--active::after {
    animation: none;
  }
}
</style>
