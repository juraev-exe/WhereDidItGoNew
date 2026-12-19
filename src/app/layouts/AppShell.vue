<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { WifiOff } from '@lucide/vue'
import MobileBottomNav from '@/app/layouts/MobileBottomNav.vue'
import QuickAddSheet from '@/features/transactions/QuickAddSheet.vue'
import CategoryFormSheet from '@/components/CategoryFormSheet.vue'
import PaywallModal from '@/components/PaywallModal.vue'
import { useNetworkStatus } from '@/lib/useNetworkStatus'
import { tickFeedback } from '@/services/native/haptics'
import { usePremiumStore } from '@/stores/premium'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const showNav = computed(() => route.meta.hideNav !== true)
const { isOnline } = useNetworkStatus()
const premium = usePremiumStore()
const settings = useSettingsStore()
const ui = useUiStore()
const pageTransitionName = ref('page')

// Swipe left/right between the tabs shown in MobileBottomNav, in the same
// left-to-right order they appear there. Only active on tab routes (not
// sheets/subpages) and bails out of anything starting inside a horizontally
// scrollable element (tagged data-h-scroll) so it doesn't fight native scroll.
const TAB_ORDER: Array<{ name: string; visible: () => boolean }> = [
  { name: 'home', visible: () => true },
  { name: 'activity', visible: () => settings.showActivityTab },
  { name: 'categories', visible: () => settings.showCategoriesTab },
  { name: 'debts', visible: () => settings.showDebtsTab },
  { name: 'budgets', visible: () => settings.showBudgetsTab },
  { name: 'insights', visible: () => settings.showInsightsTab },
]

watch(
  () => route.name,
  (to, from) => {
    const visibleTabs = TAB_ORDER.filter((tab) => tab.visible()).map((tab) => tab.name)
    const fromIndex = visibleTabs.indexOf(typeof from === 'string' ? from : '')
    const toIndex = visibleTabs.indexOf(typeof to === 'string' ? to : '')
    pageTransitionName.value =
      fromIndex < 0 || toIndex < 0 || fromIndex === toIndex
        ? 'page'
        : toIndex > fromIndex
          ? 'page-forward'
          : 'page-backward'
  },
  { flush: 'sync' },
)

const SWIPE_MIN_DISTANCE = 60
const SWIPE_MAX_OFF_AXIS = 45
const SWIPE_DECIDE_THRESHOLD = 12

let swipeTracking = false
let swipePointerId: number | null = null
let swipeStartX = 0
let swipeStartY = 0
let swipeStartTime = 0
let swipeAxis: 'horizontal' | 'vertical' | null = null

function onMainPointerDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  if (!showNav.value || ui.isAnyModalOpen) return
  if ((e.target as HTMLElement).closest('[data-h-scroll], [data-horizontal-swipe]')) return
  swipeTracking = true
  swipeAxis = null
  swipePointerId = e.pointerId
  swipeStartX = e.clientX
  swipeStartY = e.clientY
  swipeStartTime = performance.now()
}

function onMainPointerMove(e: PointerEvent) {
  if (!swipeTracking || e.pointerId !== swipePointerId || swipeAxis) return
  const dx = e.clientX - swipeStartX
  const dy = e.clientY - swipeStartY
  if (Math.abs(dx) > SWIPE_DECIDE_THRESHOLD || Math.abs(dy) > SWIPE_DECIDE_THRESHOLD) {
    swipeAxis = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'horizontal' : 'vertical'
  }
}

function onMainPointerUp(e: PointerEvent) {
  if (!swipeTracking || e.pointerId !== swipePointerId) return
  swipeTracking = false
  if (swipeAxis !== 'horizontal') return
  const dx = e.clientX - swipeStartX
  const dy = e.clientY - swipeStartY
  if (Math.abs(dy) > SWIPE_MAX_OFF_AXIS) return
  const elapsed = Math.max(performance.now() - swipeStartTime, 1)
  const velocity = Math.abs(dx) / elapsed
  if (Math.abs(dx) < SWIPE_MIN_DISTANCE && velocity < 0.5) return

  const tabs = TAB_ORDER.filter((t) => t.visible()).map((t) => t.name)
  const currentIndex = tabs.indexOf(route.name as string)
  if (currentIndex === -1) return
  const targetName = dx < 0 ? tabs[currentIndex + 1] : tabs[currentIndex - 1]
  if (!targetName) return
  void tickFeedback()
  void router.push({ name: targetName })
}

onMounted(() => {
  ui.closeAdd()
  ui.closeCategories()
  void premium.load()
})

watch(
  () => route.path,
  () => {
    ui.closeAdd()
    ui.closeCategories()
  },
)
</script>

<template>
  <div class="shell">
    <Transition name="offline-banner">
      <div v-if="!isOnline" class="offline-bar" role="status" aria-live="polite">
        <WifiOff :size="14" />
        <span>{{ t('common.offlineNotice') }}</span>
      </div>
    </Transition>
    <main
      class="main"
      :class="{ 'main--nav': showNav }"
      @pointerdown="onMainPointerDown"
      @pointermove="onMainPointerMove"
      @pointerup="onMainPointerUp"
      @pointercancel="onMainPointerUp"
    >
      <RouterView v-slot="{ Component }">
        <Transition :name="pageTransitionName" mode="out-in">
          <component :is="Component" />
        </Transition>
      </RouterView>
    </main>
    <div
      v-if="showNav"
      class="nav-bottom-scrim"
      :class="{ 'nav-bottom-scrim--hidden': ui.isAnyModalOpen }"
      aria-hidden="true"
    />
    <Transition name="nav-slide">
      <MobileBottomNav v-if="showNav" />
    </Transition>
    <QuickAddSheet />
    <CategoryFormSheet
      :open="ui.categoriesSheetOpen"
      :category="ui.categoryToEdit"
      :default-kind="ui.categoryDefaultKind"
      @close="ui.closeCategories()"
    />
    <PaywallModal />
  </div>
</template>

<style scoped>
.shell {
  min-height: 100%;
  width: 100%;
  display: flex;
  flex-direction: column;
  background: var(--color-background);
}

.main {
  flex: 1;
  width: min(100%, var(--content-max));
  margin: 0 auto;
  padding:
    calc(var(--space-4) + var(--safe-top))
    var(--space-4)
    var(--space-6);
}

.main--nav {
  padding-bottom: calc(
    var(--nav-height) + var(--space-3) + var(--safe-bottom) + var(--space-8)
  );
}

.page-enter-active {
  transition:
    opacity var(--duration-normal) var(--ease-standard),
    transform var(--duration-normal) var(--ease-standard);
}

.page-leave-active {
  transition:
    opacity var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard);
}

.page-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.page-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.page-forward-enter-active,
.page-backward-enter-active {
  transition:
    opacity 180ms var(--ease-standard),
    transform 220ms var(--ease-emphasized);
}

.page-forward-leave-active,
.page-backward-leave-active {
  transition:
    opacity 130ms var(--ease-standard),
    transform 150ms var(--ease-standard);
}

.page-forward-enter-from {
  opacity: 0;
  transform: translateX(16px);
}

.page-forward-leave-to {
  opacity: 0;
  transform: translateX(-8px);
}

.page-backward-enter-from {
  opacity: 0;
  transform: translateX(-16px);
}

.page-backward-leave-to {
  opacity: 0;
  transform: translateX(8px);
}

@media (prefers-reduced-motion: reduce) {
  .page-enter-active,
  .page-leave-active,
  .page-forward-enter-active,
  .page-forward-leave-active,
  .page-backward-enter-active,
  .page-backward-leave-active {
    transition: opacity var(--duration-fast) var(--ease-standard);
  }
  .page-enter-from,
  .page-leave-to,
  .page-forward-enter-from,
  .page-forward-leave-to,
  .page-backward-enter-from,
  .page-backward-leave-to {
    transform: none;
  }
}

.offline-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3);
  background: color-mix(in srgb, var(--color-warning) 14%, var(--color-surface));
  border-bottom: 1px solid color-mix(in srgb, var(--color-warning) 28%, transparent);
  color: var(--color-warning);
  font-size: var(--text-caption);
  font-weight: 500;
  text-align: center;
}

.offline-banner-enter-active {
  transition: opacity var(--duration-normal) var(--ease-standard), transform var(--duration-normal) var(--ease-standard);
}

.offline-banner-leave-active {
  transition: opacity var(--duration-fast) var(--ease-standard), transform var(--duration-fast) var(--ease-standard);
}

.offline-banner-enter-from,
.offline-banner-leave-to {
  opacity: 0;
  transform: translateY(-100%);
}

.nav-bottom-scrim {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: calc(var(--nav-height) * 0.55 + var(--space-3) + var(--safe-bottom));
  background: linear-gradient(
    to top,
    var(--color-background) 42%,
    color-mix(in srgb, var(--color-background) 85%, transparent) 72%,
    transparent
  );
  pointer-events: none;
  z-index: 39;
  transition: opacity 0.2s var(--ease-standard), visibility 0.25s;
}

.nav-bottom-scrim--hidden {
  opacity: 0;
  visibility: hidden;
}

.nav-slide-enter-active,
.nav-slide-leave-active {
  transition: opacity 0.22s var(--ease-standard), transform 0.25s var(--ease-emphasized);
}

.nav-slide-enter-from,
.nav-slide-leave-to {
  opacity: 0;
  transform: translateY(120%);
}
</style>
