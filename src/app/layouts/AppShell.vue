<script setup lang="ts">
import { computed, onMounted, ref, shallowReactive, watch } from 'vue'
import { loadRouteLocation, RouterView, useRoute, useRouter, type RouteLocationNormalizedLoaded } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { WifiOff } from '@lucide/vue'
import MobileBottomNav from '@/app/layouts/MobileBottomNav.vue'
import QuickAddSheet from '@/features/transactions/QuickAddSheet.vue'
import CategoryFormSheet from '@/components/CategoryFormSheet.vue'
import PaywallModal from '@/components/PaywallModal.vue'
import { useNetworkStatus } from '@/lib/useNetworkStatus'
import { useSwipePager } from '@/lib/useSwipePager'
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

// Swipe left/right between the tabs shown in MobileBottomNav, in the same
// left-to-right order they appear there. Only active on tab routes, not subpages.
const TAB_ORDER: Array<{ name: string; visible: () => boolean }> = [
  { name: 'home', visible: () => true },
  { name: 'activity', visible: () => settings.showActivityTab },
  { name: 'categories', visible: () => settings.showCategoriesTab },
  { name: 'debts', visible: () => settings.showDebtsTab },
  { name: 'budgets', visible: () => settings.showBudgetsTab },
  { name: 'insights', visible: () => settings.showInsightsTab },
]
const visibleTabs = computed(() => TAB_ORDER.filter((tab) => tab.visible()).map((tab) => tab.name))

/** Pages opened from a tab sit to its right, so going back slides the other way. */
const SUBPAGE_DEPTH: Record<string, number> = { settings: 1, accounts: 2 }

const mainElement = ref<HTMLElement | null>(null)

// Each pane keeps the route it was opened with, so a page that is leaving, or
// one that is only being peeked at, can be on screen next to the current one.
const paneRoutes = shallowReactive<Record<string, RouteLocationNormalizedLoaded>>({})
watch(
  router.currentRoute,
  (to) => {
    if (typeof to.name === 'string') paneRoutes[to.name] = to
  },
  { immediate: true, flush: 'sync' },
)

async function loadTab(name: string) {
  if (paneRoutes[name]) return
  try {
    const loaded = await loadRouteLocation(router.resolve({ name }))
    paneRoutes[name] ??= loaded
  } catch (err) {
    console.warn(`Could not preload the ${name} page:`, err)
  }
}

const { current: currentPane, keys: panes, moving } = useSwipePager({
  root: mainElement,
  track: mainElement,
  scrollToTop: true,
  current: () => (typeof route.name === 'string' ? route.name : ''),
  enabled: () => showNav.value && !ui.isAnyModalOpen,
  neighbour(step) {
    const index = visibleTabs.value.indexOf(currentPane.value)
    const name = index < 0 ? undefined : visibleTabs.value[index + step]
    if (!name) return null
    if (paneRoutes[name]) return name
    void loadTab(name)
    return null
  },
  direction(from, to) {
    if (from === 'onboarding' || to === 'onboarding') return 0
    const depth = (SUBPAGE_DEPTH[to] ?? 0) - (SUBPAGE_DEPTH[from] ?? 0)
    if (depth) return depth > 0 ? 1 : -1
    const distance = visibleTabs.value.indexOf(to) - visibleTabs.value.indexOf(from)
    return distance === 0 ? 0 : distance > 0 ? 1 : -1
  },
  commit(name) {
    void tickFeedback()
    return router.push({ name })
  },
  onDrag(to, progress) {
    ui.tabDrag = to ? { to, progress } : null
  },
})

onMounted(() => {
  ui.closeAdd()
  ui.closeCategories()
  void premium.load()
  // Ready before the first swipe, so there is a page to show under the finger.
  setTimeout(() => visibleTabs.value.forEach((name) => void loadTab(name)), 600)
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
    <main ref="mainElement" class="main" :class="{ 'main--moving': moving }">
      <div
        v-for="name in panes"
        :key="name"
        class="pane"
        :class="{
          'pane--nav': paneRoutes[name]?.meta.hideNav !== true,
          'pane--beside': name !== currentPane,
        }"
        :data-pane="name"
        :inert="name !== currentPane"
      >
        <RouterView :route="paneRoutes[name]" />
      </div>
    </main>
    <div
      v-if="showNav"
      class="nav-bottom-scrim"
      :class="{ 'nav-bottom-scrim--hidden': ui.isAnyModalOpen }"
      aria-hidden="true"
    />
    <!-- Keeps page text from running behind the clock and battery, and behind
         Android's back and home buttons, on every page. -->
    <div class="status-bar-scrim" aria-hidden="true" />
    <div class="system-bar-scrim" aria-hidden="true" />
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
  position: relative;
  /* Sideways movement belongs to the page swipe; the browser keeps scrolling and zoom. */
  touch-action: pan-y pinch-zoom;
}

.main--moving {
  overflow-x: clip;
  user-select: none;
  -webkit-user-select: none;
}

.pane {
  padding:
    calc(var(--space-4) + var(--safe-top))
    var(--space-4)
    var(--space-6);
}

.pane--nav {
  padding-bottom: calc(
    var(--nav-height) + var(--space-3) + var(--safe-bottom) + var(--space-8)
  );
}

.pane--beside {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  overflow: hidden;
  pointer-events: none;
}

.main--moving > .pane {
  will-change: transform;
}

/* The bar sits under the clock, so it clears the status bar itself and the page
   below it does not have to. */
.offline-bar ~ .main > .pane {
  padding-top: var(--space-4);
}

.offline-bar {
  position: relative;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: calc(var(--space-1) + var(--safe-top)) var(--space-3) var(--space-1);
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
  opacity: var(--nav-scrim);
  z-index: 39;
  transition: opacity 0.2s var(--ease-standard), visibility 0.25s;
}

.nav-bottom-scrim--hidden {
  opacity: 0;
  visibility: hidden;
}

.status-bar-scrim {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  height: var(--safe-top);
  background: var(--color-background);
  pointer-events: none;
  z-index: 39;
}

/* Separate from the fade above, which follows the user's bar transparency. */
.system-bar-scrim {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: var(--safe-bottom);
  background: color-mix(in srgb, var(--color-background) 92%, transparent);
  pointer-events: none;
  z-index: 39;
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
