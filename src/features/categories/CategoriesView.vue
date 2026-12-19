<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ArrowDown, ArrowUp, Edit2, FolderKanban, GripVertical, Plus, Search, Trash2 } from '@lucide/vue'
import ConfirmSheet from '@/components/ui/ConfirmSheet.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import IconByName from '@/components/ui/IconByName.vue'
import MoneyText from '@/components/ui/MoneyText.vue'
import { tickFeedback, warningFeedback } from '@/services/native/haptics'
import { isCategoryInUse } from '@/services/splits'
import { spendByCategory } from '@/services/stats'
import { useBudgetsStore } from '@/stores/budgets'
import { useCategoriesStore } from '@/stores/categories'
import { usePremiumStore } from '@/stores/premium'
import { useRecurringStore } from '@/stores/recurring'
import { useTransactionsStore } from '@/stores/transactions'
import { useUiStore } from '@/stores/ui'
import HeaderActions from '@/components/ui/HeaderActions.vue'
import type { Category, CategoryKind } from '@/types/finance'

const { t } = useI18n()
const router = useRouter()
const categoriesStore = useCategoriesStore()
const transactionsStore = useTransactionsStore()
const budgetsStore = useBudgetsStore()
const recurringStore = useRecurringStore()
const premium = usePremiumStore()
const ui = useUiStore()

type CategoryFilter = 'all' | CategoryKind

const FILTER_ORDER: CategoryFilter[] = ['all', 'expense', 'income']
const SWIPE_MIN_DISTANCE = 52
const SWIPE_MAX_OFF_AXIS = 45
const SWIPE_DECIDE_THRESHOLD = 12
const CATEGORY_DRAG_HOLD_MS = 240
const CATEGORY_DRAG_START_DISTANCE = 8

const filter = ref<CategoryFilter>('all')
const searchQuery = ref('')
const dragPreviewOrder = ref<Category[] | null>(null)
const draggingCategoryId = ref<string | null>(null)
const dragTargetId = ref<string | null>(null)
const dragOverTrash = ref(false)
const categoryReorderAnnouncement = ref('')
let swipeTracking = false
let swipePointerId: number | null = null
let swipeStartX = 0
let swipeStartY = 0
let swipeStartTime = 0
let swipeAxis: 'horizontal' | 'vertical' | null = null
let suppressSwipeClick = false
let suppressSwipeClickTimer: ReturnType<typeof setTimeout> | null = null
let dragPointerId: number | null = null
let pendingDragCategory: Category | null = null
let dragStartX = 0
let dragStartY = 0
let dragHoldTimer: ReturnType<typeof setTimeout> | null = null
let lastDragTargetKey = ''

function setFilter(next: CategoryFilter) {
  if (filter.value === next) return
  filter.value = next
  void tickFeedback()
}

function onCategoryPointerDown(e: PointerEvent) {
  if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
  if (
    e.target instanceof Element &&
    e.target.closest('input, textarea, select, [contenteditable="true"], [data-category-drag-handle]')
  ) {
    return
  }
  swipeTracking = true
  swipePointerId = e.pointerId
  swipeStartX = e.clientX
  swipeStartY = e.clientY
  swipeStartTime = performance.now()
  swipeAxis = null
}

function onCategoryPointerMove(e: PointerEvent) {
  if (!swipeTracking || e.pointerId !== swipePointerId || swipeAxis) return
  const dx = e.clientX - swipeStartX
  const dy = e.clientY - swipeStartY
  if (Math.abs(dx) > SWIPE_DECIDE_THRESHOLD || Math.abs(dy) > SWIPE_DECIDE_THRESHOLD) {
    swipeAxis = Math.abs(dx) > Math.abs(dy) * 1.35 ? 'horizontal' : 'vertical'
  }
}

function onCategoryPointerUp(e: PointerEvent) {
  if (!swipeTracking || e.pointerId !== swipePointerId) return
  swipeTracking = false
  swipePointerId = null
  const axis = swipeAxis
  swipeAxis = null
  if (axis !== 'horizontal') return

  const dx = e.clientX - swipeStartX
  const dy = e.clientY - swipeStartY
  if (Math.abs(dy) > SWIPE_MAX_OFF_AXIS) return
  const elapsed = Math.max(performance.now() - swipeStartTime, 1)
  const velocity = Math.abs(dx) / elapsed
  if (Math.abs(dx) < SWIPE_MIN_DISTANCE && velocity < 0.5) return

  suppressSwipeClick = true
  if (suppressSwipeClickTimer) clearTimeout(suppressSwipeClickTimer)
  suppressSwipeClickTimer = setTimeout(() => {
    suppressSwipeClick = false
    suppressSwipeClickTimer = null
  }, 0)

  const currentIndex = FILTER_ORDER.indexOf(filter.value)
  const nextIndex = currentIndex + (dx < 0 ? 1 : -1)
  const nextFilter = FILTER_ORDER[nextIndex]
  if (nextFilter) setFilter(nextFilter)
}

function startCategoryDrag(category: Category) {
  if (dragPointerId === null) return
  dragPreviewOrder.value = [...categoriesStore.categories]
  draggingCategoryId.value = category.id
  categoryReorderAnnouncement.value = t('settings.draggingCategory', { name: category.name })
  void tickFeedback()
}

function onCategoryDragPointerDown(category: Category, e: PointerEvent) {
  if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
  e.preventDefault()
  dragPointerId = e.pointerId
  pendingDragCategory = category
  dragStartX = e.clientX
  dragStartY = e.clientY
  const captureTarget =
    e.currentTarget instanceof HTMLElement
      ? e.currentTarget.closest('.categories-page')
      : null
  if (captureTarget instanceof HTMLElement) {
    captureTarget.setPointerCapture(e.pointerId)
  }
  dragHoldTimer = setTimeout(() => startCategoryDrag(category), CATEGORY_DRAG_HOLD_MS)
}

function movePreviewCategory(categoryId: string, targetId: string, insertBefore: boolean) {
  const order = dragPreviewOrder.value
  if (!order) return
  const fromIndex = order.findIndex((category) => category.id === categoryId)
  if (fromIndex === -1) return

  const [moving] = order.splice(fromIndex, 1)
  const targetIndex = order.findIndex((category) => category.id === targetId)
  if (targetIndex === -1 || !moving) {
    if (moving) order.splice(fromIndex, 0, moving)
    return
  }

  order.splice(targetIndex + (insertBefore ? 0 : 1), 0, moving)
  dragPreviewOrder.value = [...order]
}

function updateCategoryDragTarget(e: PointerEvent) {
  const categoryId = draggingCategoryId.value
  const draggedCategory = dragPreviewOrder.value?.find((category) => category.id === categoryId)
  if (!categoryId || !draggedCategory) return

  const element = document.elementFromPoint(e.clientX, e.clientY)
  if (element?.closest('[data-category-trash-zone]')) {
    dragOverTrash.value = true
    dragTargetId.value = null
    lastDragTargetKey = 'trash'
    return
  }

  dragOverTrash.value = false
  const targetElement = element?.closest<HTMLElement>('[data-category-id]')
  const targetId = targetElement?.dataset.categoryId
  if (!targetElement || !targetId || targetId === categoryId) {
    dragTargetId.value = null
    lastDragTargetKey = ''
    return
  }

  const targetCategory = dragPreviewOrder.value?.find((category) => category.id === targetId)
  if (!targetCategory || targetCategory.kind !== draggedCategory.kind) {
    dragTargetId.value = null
    lastDragTargetKey = ''
    return
  }

  const bounds = targetElement.getBoundingClientRect()
  const insertBefore = e.clientY < bounds.top + bounds.height / 2
  const targetKey = `${targetId}:${insertBefore ? 'before' : 'after'}`
  dragTargetId.value = targetId
  if (targetKey !== lastDragTargetKey) {
    movePreviewCategory(categoryId, targetId, insertBefore)
    lastDragTargetKey = targetKey
  }
}

function clearCategoryDrag() {
  if (dragHoldTimer) clearTimeout(dragHoldTimer)
  dragHoldTimer = null
  dragPointerId = null
  pendingDragCategory = null
  draggingCategoryId.value = null
  dragPreviewOrder.value = null
  dragTargetId.value = null
  dragOverTrash.value = false
  lastDragTargetKey = ''
}

async function saveCategoryOrder(kind: CategoryKind, orderedIds: string[]) {
  try {
    await categoriesStore.reorderCategories(kind, orderedIds)
    categoryReorderAnnouncement.value = t('settings.categoryOrderUpdated')
    void tickFeedback()
  } catch (error) {
    console.error('Failed to save category order:', error)
    categoryReorderAnnouncement.value = t('settings.categoryOrderFailed')
  }
}

function onCategoryDragPointerMove(e: PointerEvent) {
  if (e.pointerId !== dragPointerId || !pendingDragCategory) return
  if (!draggingCategoryId.value) {
    const distance = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY)
    if (distance < CATEGORY_DRAG_START_DISTANCE) return
    if (dragHoldTimer) clearTimeout(dragHoldTimer)
    dragHoldTimer = null
    startCategoryDrag(pendingDragCategory)
  }
  e.preventDefault()
  updateCategoryDragTarget(e)
}

async function onCategoryDragPointerUp(e: PointerEvent) {
  if (e.pointerId !== dragPointerId) return
  if (draggingCategoryId.value) updateCategoryDragTarget(e)

  const category = pendingDragCategory
  const didDrag = Boolean(draggingCategoryId.value)
  const droppedInTrash = dragOverTrash.value
  const previewOrder = dragPreviewOrder.value
  clearCategoryDrag()

  if (!category || !didDrag || !previewOrder) {
    if (didDrag) categoryReorderAnnouncement.value = ''
    return
  }
  if (droppedInTrash) {
    categoryReorderAnnouncement.value = ''
    askDeleteCategory(category)
    return
  }

  const originalOrder = categoriesStore.categories
    .filter((item) => item.kind === category.kind)
    .map((item) => item.id)
  const nextOrder = previewOrder
    .filter((item) => item.kind === category.kind)
    .map((item) => item.id)
  if (nextOrder.some((id, index) => id !== originalOrder[index])) {
    await saveCategoryOrder(category.kind, nextOrder)
  } else {
    categoryReorderAnnouncement.value = ''
  }
}

function onCategoryDragPointerCancel(e: PointerEvent) {
  if (e.pointerId === dragPointerId) {
    clearCategoryDrag()
    categoryReorderAnnouncement.value = ''
  }
}

function onCategoriesPointerMove(e: PointerEvent) {
  onCategoryPointerMove(e)
  onCategoryDragPointerMove(e)
}

async function onCategoriesPointerUp(e: PointerEvent) {
  onCategoryPointerUp(e)
  await onCategoryDragPointerUp(e)
}

function onCategoriesPointerCancel(e: PointerEvent) {
  onCategoryPointerCancel(e)
  onCategoryDragPointerCancel(e)
}

async function moveCategory(category: Category, offset: -1 | 1) {
  const kindOrder = categoriesStore.categories.filter((item) => item.kind === category.kind)
  const index = kindOrder.findIndex((item) => item.id === category.id)
  const targetIndex = index + offset
  if (index < 0 || targetIndex < 0 || targetIndex >= kindOrder.length) return

  const [moving] = kindOrder.splice(index, 1)
  if (!moving) return
  kindOrder.splice(targetIndex, 0, moving)
  await saveCategoryOrder(category.kind, kindOrder.map((item) => item.id))
}

function canMoveCategory(category: Category, offset: -1 | 1) {
  const kindOrder = categoriesStore.categories.filter((item) => item.kind === category.kind)
  const index = kindOrder.findIndex((item) => item.id === category.id)
  return index + offset >= 0 && index + offset < kindOrder.length
}

function onCategoryClickCapture(e: MouseEvent) {
  if (!suppressSwipeClick || e.detail === 0) return
  suppressSwipeClick = false
  if (suppressSwipeClickTimer) clearTimeout(suppressSwipeClickTimer)
  suppressSwipeClickTimer = null
  e.preventDefault()
  e.stopPropagation()
}

function onCategoryPointerCancel(e: PointerEvent) {
  if (e.pointerId !== swipePointerId) return
  swipeTracking = false
  swipePointerId = null
  swipeAxis = null
}

onUnmounted(() => {
  if (suppressSwipeClickTimer) clearTimeout(suppressSwipeClickTimer)
  clearCategoryDrag()
})

const expenseCount = computed(
  () => categoriesStore.categories.filter((c) => c.kind === 'expense').length,
)
const incomeCount = computed(
  () => categoriesStore.categories.filter((c) => c.kind === 'income').length,
)

/** This month's expense total per category, for the at-a-glance spend on each card. */
const monthSpend = computed(() => {
  const rows = spendByCategory(transactionsStore.transactions, categoriesStore.categories)
  return new Map(rows.map((r) => [r.categoryId, r]))
})

const filteredCategories = computed(() => {
  let list = dragPreviewOrder.value ?? categoriesStore.categories
  if (filter.value !== 'all') {
    list = list.filter((c) => c.kind === filter.value)
  }
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter((c) => c.name.toLowerCase().includes(q))
  }
  return list
})

function openCategoryActivity(cat: Category) {
  void tickFeedback()
  void router.push({
    name: 'activity',
    query: { category: cat.id },
  })
}

function openAddCategory() {
  if (!premium.canAddCategory()) {
    premium.openPaywall(t('premium.limitCategoriesReached'))
    return
  }
  void tickFeedback()
  const defKind: CategoryKind = filter.value === 'income' ? 'income' : 'expense'
  ui.openCategories(null, defKind)
}

function openEditCategory(cat: Category) {
  void tickFeedback()
  ui.openCategories(cat)
}

const pendingDelete = ref<Category | null>(null)
const blockedCategory = ref<Category | null>(null)

function askDeleteCategory(cat: Category) {
  const used = isCategoryInUse(cat.id, transactionsStore.transactions, recurringStore.items)
  if (used) {
    blockedCategory.value = cat
    void warningFeedback()
    return
  }
  pendingDelete.value = cat
}

async function confirmDeleteCategory() {
  const cat = pendingDelete.value
  if (!cat) return
  pendingDelete.value = null
  void warningFeedback()
  await categoriesStore.removeCategory(cat.id)
  const relatedBudgets = budgetsStore.budgets.filter((b) => b.categoryId === cat.id)
  await Promise.all(relatedBudgets.map((b) => budgetsStore.removeBudget(b.id)))
}
</script>

<template>
  <div
    class="categories-page"
    data-horizontal-swipe
    @pointerdown="onCategoryPointerDown"
    @pointermove="onCategoriesPointerMove"
    @pointerup="onCategoriesPointerUp"
    @pointercancel="onCategoriesPointerCancel"
    @lostpointercapture="onCategoryDragPointerCancel"
    @click.capture="onCategoryClickCapture"
  >
    <!-- Header with Title & Filter Pills -->
    <header class="header">
      <div class="header-title-row">
        <h1>{{ t('nav.categories') }}</h1>
        <HeaderActions />
      </div>

      <!-- Segmented Control Tabs -->
      <div class="seg" role="tablist" :aria-label="t('nav.categories')">
        <button
          type="button"
          role="tab"
          :class="{ active: filter === 'all' }"
          :aria-selected="filter === 'all'"
          @click="setFilter('all')"
        >
          {{ t('insights.periodAll') }} ({{ categoriesStore.categories.length }})
        </button>
        <button
          type="button"
          role="tab"
          :class="{ active: filter === 'expense' }"
          :aria-selected="filter === 'expense'"
          @click="setFilter('expense')"
        >
          {{ t('settings.expense') }} ({{ expenseCount }})
        </button>
        <button
          type="button"
          role="tab"
          :class="{ active: filter === 'income' }"
          :aria-selected="filter === 'income'"
          @click="setFilter('income')"
        >
          {{ t('settings.income') }} ({{ incomeCount }})
        </button>
      </div>
    </header>

    <!-- Search Input Bar -->
    <div class="search-box">
      <Search :size="16" class="search-icon" />
      <input
        v-model="searchQuery"
        type="text"
        :placeholder="t('activity.searchPlaceholder')"
        class="search-input"
      />
    </div>

    <!-- Empty State -->
    <EmptyState
      v-if="!filteredCategories.length"
      :title="t('settings.categoriesEmptyTitle')"
      :description="t('settings.categoriesEmptyDesc')"
      :action-label="t('settings.addCategory')"
      @action="openAddCategory"
    >
      <template #icon>
        <FolderKanban :size="28" />
      </template>
    </EmptyState>

    <!-- Categories List Grid -->
    <TransitionGroup v-else name="cat-order" tag="div" class="cat-grid">
      <div
        v-for="cat in filteredCategories"
        :key="cat.id"
        class="cat-card"
        :class="{
          'cat-card--dragging': draggingCategoryId === cat.id,
          'cat-card--drop-target': dragTargetId === cat.id,
        }"
        :data-category-id="cat.id"
        :style="{ '--cat-color': cat.color }"
      >
        <span
          class="drag-handle"
          data-category-drag-handle
          aria-hidden="true"
          @pointerdown="onCategoryDragPointerDown(cat, $event)"
        >
          <GripVertical :size="17" />
        </span>

        <button type="button" class="cat-left" @click="openCategoryActivity(cat)">
          <div class="icon-badge">
            <IconByName :name="cat.icon" :size="18" />
          </div>
          <div class="cat-info">
            <span class="cat-name">{{ cat.name }}</span>
            <div class="cat-meta">
              <span
                class="kind-pill"
                :class="cat.kind === 'income' ? 'pill-income' : 'pill-expense'"
              >
                {{ cat.kind === 'income' ? t('settings.income') : t('settings.expense') }}
              </span>
              <span v-if="cat.subcategories?.length" class="subcat-badge">
                {{ t('settings.subcategoriesCount', { count: cat.subcategories.length }) }}
              </span>
            </div>
            <div v-if="cat.subcategories?.length" class="card-subcats">
              <span
                v-for="sub in cat.subcategories.slice(0, 3)"
                :key="sub.id"
                class="card-subcat-chip"
              >
                {{ sub.name }}
              </span>
              <span v-if="cat.subcategories.length > 3" class="card-subcat-more">
                +{{ cat.subcategories.length - 3 }}
              </span>
            </div>
            <div v-if="cat.kind === 'expense' && monthSpend.get(cat.id)" class="card-spend">
              <span class="card-spend-bar">
                <span
                  class="card-spend-fill"
                  :style="{ width: `${Math.min(100, monthSpend.get(cat.id)!.percent)}%` }"
                />
              </span>
              <MoneyText class="card-spend-amount" :amount="monthSpend.get(cat.id)!.amount" />
            </div>
          </div>
        </button>

        <div class="cat-actions">
          <div class="reorder-controls">
            <button
              type="button"
              class="action-icon reorder-icon"
              :aria-label="t('settings.moveCategoryUp', { name: cat.name })"
              :title="t('settings.moveCategoryUp', { name: cat.name })"
              :disabled="!canMoveCategory(cat, -1)"
              @click="moveCategory(cat, -1)"
            >
              <ArrowUp :size="15" />
            </button>
            <button
              type="button"
              class="action-icon reorder-icon"
              :aria-label="t('settings.moveCategoryDown', { name: cat.name })"
              :title="t('settings.moveCategoryDown', { name: cat.name })"
              :disabled="!canMoveCategory(cat, 1)"
              @click="moveCategory(cat, 1)"
            >
              <ArrowDown :size="15" />
            </button>
          </div>
          <button
            type="button"
            class="action-icon edit-icon"
            :aria-label="t('common.edit')"
            :title="t('common.edit')"
            @click="openEditCategory(cat)"
          >
            <Edit2 :size="16" />
          </button>
          <button
            type="button"
            class="action-icon delete-icon"
            :aria-label="t('common.delete')"
            :title="t('common.delete')"
            @click="askDeleteCategory(cat)"
          >
            <Trash2 :size="16" />
          </button>
        </div>
      </div>
    </TransitionGroup>

    <Transition name="trash-drop">
      <div
        v-if="draggingCategoryId"
        class="category-trash-zone"
        :class="{ 'category-trash-zone--active': dragOverTrash }"
        data-category-trash-zone
        aria-hidden="true"
      >
        <Trash2 :size="18" />
        <span>{{ t('settings.dropCategoryToDelete') }}</span>
      </div>
    </Transition>
    <p class="category-reorder-status" role="status" aria-live="polite" aria-atomic="true">
      {{ categoryReorderAnnouncement }}
    </p>

    <section v-if="filteredCategories.length" class="section">
      <div class="chips">
        <button type="button" class="chip" @click="openAddCategory">
          <Plus :size="16" />
          {{ t('settings.addCategory') }}
        </button>
      </div>
    </section>

    <ConfirmSheet
      :open="Boolean(pendingDelete)"
      :title="t('common.delete')"
      :message="t('settings.deleteCategoryConfirm', { name: pendingDelete?.name ?? '' })"
      :confirm-label="t('common.delete')"
      destructive
      @confirm="confirmDeleteCategory"
      @close="pendingDelete = null"
    />

    <ConfirmSheet
      :open="Boolean(blockedCategory)"
      :title="t('common.delete')"
      :message="t('settings.categoryInUse', { name: blockedCategory?.name ?? '' })"
      acknowledge-only
      @confirm="blockedCategory = null"
      @close="blockedCategory = null"
    />
  </div>
</template>

<style scoped>
.categories-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-bottom: var(--space-6);
  touch-action: pan-y;
}

.header {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  animation: fadeSlideUp var(--duration-entrance) var(--ease-emphasized) both;
}

.header-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

h1 {
  font-size: var(--text-headline);
  font-family: var(--font-display);
  font-weight: 600;
  line-height: var(--leading-tight);
  margin: 0;
  color: var(--color-on-surface);
}

h1 {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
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
  min-height: var(--touch-min);
  padding: 0 var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  color: var(--color-on-surface);
  font-size: var(--text-label);
  font-weight: 500;
  transition: background var(--duration-fast) var(--ease-standard),
              transform var(--duration-fast) var(--ease-standard);
}

.chip:hover {
  background: var(--color-surface-container-high);
}

.chip:active {
  transform: scale(0.98);
}

.seg {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-1);
  padding: var(--space-1);
  background: var(--color-surface-container);
  border-radius: var(--radius-md);
}

.seg button {
  min-height: 36px;
  border-radius: var(--radius-sm);
  font-weight: 500;
  font-size: var(--text-caption);
  color: var(--color-muted);
  background: transparent;
  border: none;
  cursor: pointer;
  white-space: nowrap;
  padding: 0 var(--space-2);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background var(--duration-fast) var(--ease-standard),
              color var(--duration-fast) var(--ease-standard),
              transform var(--duration-fast) var(--ease-standard);
}

.seg button:active {
  transform: scale(0.98);
}

.seg button.active {
  background: var(--color-surface);
  color: var(--color-on-surface);
  border: 1px solid var(--color-outline-variant);
  box-shadow: var(--shadow-sm);
}

.search-box {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  border-radius: var(--radius-md);
  color: var(--color-muted);
}

.search-input {
  flex: 1;
  border: none;
  background: transparent;
  font-size: var(--text-body);
  color: var(--color-on-surface);
  outline: none;
}

.cat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--space-3);
}

.cat-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  transition: background var(--duration-fast) var(--ease-standard),
              border-color var(--duration-fast) var(--ease-standard);
}

.cat-order-move {
  transition: transform 180ms var(--ease-emphasized);
}

.cat-card--dragging {
  opacity: 0.42;
  transform: scale(0.98);
}

.cat-card--drop-target {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 24%, transparent);
}

.drag-handle {
  display: grid;
  place-items: center;
  width: 30px;
  min-height: 36px;
  flex-shrink: 0;
  color: var(--color-muted);
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.drag-handle:active {
  cursor: grabbing;
  color: var(--color-primary);
}

@media (hover: hover) and (pointer: fine) {
  .cat-card:hover {
    background: var(--color-surface-container);
    border-color: var(--color-outline);
  }
}

.cat-left {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  flex: 1;
  text-align: left;
  cursor: pointer;
}

.icon-badge {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--cat-color) 14%, var(--color-surface-container));
  color: var(--cat-color);
  border: 1px solid color-mix(in srgb, var(--cat-color) 22%, transparent);
  display: grid;
  place-items: center;
}

.cat-info {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.cat-name {
  font-size: var(--text-body);
  font-weight: 500;
  color: var(--color-on-surface);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cat-meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.subcat-badge {
  font-size: 11px;
  font-weight: 500;
  color: var(--color-muted);
}

.card-subcats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  margin-top: 2px;
}

.card-subcat-chip {
  font-size: 11px;
  font-weight: 500;
  padding: 2px var(--space-2);
  border-radius: var(--radius-xs);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  color: var(--color-on-surface-variant);
}

.card-subcat-more {
  font-size: 11px;
  font-weight: 500;
  color: var(--color-muted);
}

.card-spend {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-1);
}

.card-spend-bar {
  flex: 1;
  max-width: 72px;
  height: 4px;
  border-radius: var(--radius-full);
  background: var(--color-surface-container-high);
  overflow: hidden;
}

.card-spend-fill {
  display: block;
  height: 100%;
  background: var(--cat-color);
  border-radius: var(--radius-full);
}

.card-spend-amount {
  font-size: 11px;
  font-weight: 500;
  color: var(--color-muted);
  font-variant-numeric: tabular-nums;
}

.kind-pill {
  font-size: 11px;
  font-weight: 500;
  padding: 2px var(--space-2);
  border-radius: var(--radius-xs);
  width: fit-content;
}

.pill-expense {
  background: color-mix(in srgb, var(--color-expense) 14%, transparent);
  color: var(--color-expense);
}

.pill-income {
  background: color-mix(in srgb, var(--color-income) 14%, transparent);
  color: var(--color-income);
}

.cat-actions {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  flex-shrink: 0;
}

.reorder-controls {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.action-icon {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-full);
  display: grid;
  place-items: center;
  border: none;
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
  transition: background var(--duration-fast), color var(--duration-fast);
}

.reorder-icon {
  width: 26px;
  height: 24px;
  border-radius: var(--radius-xs);
}

.action-icon:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.edit-icon:hover {
  background: var(--color-surface-container);
  color: var(--color-primary);
}

.delete-icon:hover {
  background: color-mix(in srgb, var(--color-error) 15%, transparent);
  color: var(--color-error);
}

.category-trash-zone {
  position: fixed;
  z-index: 60;
  left: 50%;
  bottom: calc(var(--nav-height) + var(--safe-bottom) + var(--space-3));
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: min(320px, calc(100vw - var(--space-8)));
  min-height: 52px;
  padding: 0 var(--space-4);
  border: 1px dashed color-mix(in srgb, var(--color-error) 55%, transparent);
  border-radius: var(--radius-full);
  background: color-mix(in srgb, var(--color-error) 12%, var(--color-surface));
  color: var(--color-error);
  font-size: var(--text-label);
  font-weight: 600;
  pointer-events: auto;
  transform: translateX(-50%);
  box-shadow: var(--shadow-md);
  transition:
    background var(--duration-fast) var(--ease-standard),
    border-color var(--duration-fast) var(--ease-standard),
    scale var(--duration-fast) var(--ease-standard);
}

.category-trash-zone--active {
  border-style: solid;
  background: color-mix(in srgb, var(--color-error) 22%, var(--color-surface));
  scale: 1.04;
}

.trash-drop-enter-active,
.trash-drop-leave-active {
  transition:
    opacity var(--duration-fast) var(--ease-standard),
    translate var(--duration-fast) var(--ease-standard);
}

.trash-drop-enter-from,
.trash-drop-leave-to {
  opacity: 0;
  translate: 0 8px;
}

.category-reorder-status {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
