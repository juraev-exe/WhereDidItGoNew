<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Edit2, FolderKanban, GripVertical, Plus, Search, Trash2 } from '@lucide/vue'
import { withKindOrder } from '@/lib/category-order'
import { edgeScrollStep } from '@/lib/edge-scroll'
import { useSwipePager } from '@/lib/useSwipePager'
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
const CATEGORY_DRAG_HOLD_MS = 240
const CATEGORY_DRAG_START_DISTANCE = 8

const filter = ref<CategoryFilter>('all')
const searchQuery = ref('')
const dragPreviewOrder = ref<Category[] | null>(null)
const draggingCategoryId = ref<string | null>(null)
/** The card whose place is held open: while it is dragged, and until it has landed. */
const liftedCategoryId = ref<string | null>(null)
const dragOverTrash = ref(false)
const categoryReorderAnnouncement = ref('')
let dragPointerId: number | null = null
let pendingDragCategory: Category | null = null
let dragStartX = 0
let dragStartY = 0
let dragHoldTimer: ReturnType<typeof setTimeout> | null = null
let lastDragTargetId = ''
let dragGhost: HTMLElement | null = null
let dragPoint = { clientX: 0, clientY: 0 }
let dragScrollFrame = 0
let dragScrollTime = 0

function setFilter(next: CategoryFilter) {
  if (filter.value === next) return
  filter.value = next
  void tickFeedback()
}

const pageElement = ref<HTMLElement | null>(null)
const listsElement = ref<HTMLElement | null>(null)

const filterDistance = (from: string, to: string) =>
  FILTER_ORDER.indexOf(to as CategoryFilter) - FILTER_ORDER.indexOf(from as CategoryFilter)

// Past the first and last filter the swipe carries on to the neighbouring page.
const { current: currentList, keys: lists, moving: listsMoving } = useSwipePager({
  root: pageElement,
  track: listsElement,
  nested: true,
  current: () => filter.value,
  neighbour: (step) => FILTER_ORDER[FILTER_ORDER.indexOf(filter.value) + step] ?? null,
  direction: (from, to) => (filterDistance(from, to) > 0 ? 1 : -1),
  commit: (key) => setFilter(key as CategoryFilter),
})

/** While filters slide, a category can be in both lists: this is the one the user is on. */
function cardElement(id: string) {
  return listsElement.value?.querySelector<HTMLElement>(
    `[data-pane="${currentList.value}"] [data-category-id="${CSS.escape(id)}"]`,
  )
}

/** Lifts a copy of the card off the page so it can follow the finger. */
function liftCard(id: string) {
  const card = cardElement(id)
  if (!card) return
  const bounds = card.getBoundingClientRect()
  const ghost = card.cloneNode(true) as HTMLElement
  ghost.removeAttribute('data-category-id')
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  ghost.classList.add('cat-card--ghost')
  ghost.style.left = `${bounds.left}px`
  ghost.style.top = `${bounds.top}px`
  ghost.style.width = `${bounds.width}px`
  ghost.style.height = `${bounds.height}px`
  document.body.append(ghost)
  dragGhost = ghost
  liftedCategoryId.value = id
  moveGhost()
}

function moveGhost() {
  if (!dragGhost) return
  dragGhost.style.transform = `translate3d(${dragPoint.clientX - dragStartX}px, ${dragPoint.clientY - dragStartY}px, 0)`
}

/** Sets the lifted card down in its new place, or lets it fade out over the trash. */
async function dropGhost(intoTrash: boolean) {
  const ghost = dragGhost
  const id = liftedCategoryId.value
  dragGhost = null
  if (!ghost || !id) return
  await nextTick()
  const place = cardElement(id)?.getBoundingClientRect()
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const landing: Keyframe =
      intoTrash || !place
        ? { opacity: 0, scale: 0.9 }
        : {
            transform: `translate3d(${place.left - ghost.offsetLeft}px, ${place.top - ghost.offsetTop}px, 0)`,
            scale: 1,
          }
    await ghost.animate([landing], { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }).finished.catch(() => {})
  }
  ghost.remove()
  if (liftedCategoryId.value === id && !dragGhost) liftedCategoryId.value = null
}

function startCategoryDrag(category: Category) {
  if (dragPointerId === null) return
  dragPreviewOrder.value = [...categoriesStore.categories]
  draggingCategoryId.value = category.id
  liftCard(category.id)
  categoryReorderAnnouncement.value = t('settings.draggingCategory', { name: category.name })
  void tickFeedback()
  dragScrollTime = performance.now()
  dragScrollFrame = requestAnimationFrame(scrollWhileDragging)
}

/** Keeps the page moving while a card is held near the top or just above the trash target. */
function scrollWhileDragging(now: number) {
  if (!draggingCategoryId.value) return
  const elapsed = Math.max(0, now - dragScrollTime)
  dragScrollTime = now
  dragScrollFrame = requestAnimationFrame(scrollWhileDragging)
  if (dragOverTrash.value) return
  const bottom =
    document.querySelector('[data-category-trash-zone]')?.getBoundingClientRect().top ?? window.innerHeight
  const step = edgeScrollStep(dragPoint.clientY, 0, bottom, elapsed)
  if (!step) return
  const before = window.scrollY
  window.scrollBy({ top: step, behavior: 'instant' })
  if (window.scrollY !== before) updateCategoryDragTarget(dragPoint)
}

function onCategoryDragPointerDown(category: Category, e: PointerEvent) {
  if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
  e.preventDefault()
  dragPointerId = e.pointerId
  pendingDragCategory = category
  dragStartX = e.clientX
  dragStartY = e.clientY
  dragPoint = { clientX: e.clientX, clientY: e.clientY }
  const captureTarget =
    e.currentTarget instanceof HTMLElement
      ? e.currentTarget.closest('.categories-page')
      : null
  if (captureTarget instanceof HTMLElement) {
    captureTarget.setPointerCapture(e.pointerId)
  }
  dragHoldTimer = setTimeout(() => startCategoryDrag(category), CATEGORY_DRAG_HOLD_MS)
}

/** Moves the dragged card into the target's place, pushing the target towards where it came from. */
function movePreviewCategory(categoryId: string, targetId: string) {
  const order = dragPreviewOrder.value
  if (!order) return
  const fromIndex = order.findIndex((category) => category.id === categoryId)
  const targetIndex = order.findIndex((category) => category.id === targetId)
  const moving = order[fromIndex]
  if (!moving || targetIndex === -1) return

  const next = order.filter((category) => category.id !== categoryId)
  next.splice(targetIndex, 0, moving)
  // Only the order within a kind is saved, so preview the mixed list the way it will read back.
  dragPreviewOrder.value = withKindOrder(
    next,
    moving.kind,
    next.filter((category) => category.kind === moving.kind).map((category) => category.id),
  )
}

function updateCategoryDragTarget(e: { clientX: number; clientY: number }) {
  const categoryId = draggingCategoryId.value
  const draggedCategory = dragPreviewOrder.value?.find((category) => category.id === categoryId)
  if (!categoryId || !draggedCategory) return

  const element = document.elementFromPoint(e.clientX, e.clientY)
  dragOverTrash.value = Boolean(element?.closest('[data-category-trash-zone]'))
  const targetId = element?.closest<HTMLElement>('[data-category-id]')?.dataset.categoryId ?? ''
  if (targetId === lastDragTargetId) return
  lastDragTargetId = targetId
  if (!targetId || targetId === categoryId) return

  const target = dragPreviewOrder.value?.find((category) => category.id === targetId)
  if (target?.kind !== draggedCategory.kind) return
  movePreviewCategory(categoryId, targetId)
  void tickFeedback()
}

function clearCategoryDrag() {
  void dropGhost(dragOverTrash.value)
  if (dragHoldTimer) clearTimeout(dragHoldTimer)
  dragHoldTimer = null
  cancelAnimationFrame(dragScrollFrame)
  dragPointerId = null
  pendingDragCategory = null
  draggingCategoryId.value = null
  dragPreviewOrder.value = null
  dragOverTrash.value = false
  lastDragTargetId = ''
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
  dragPoint = { clientX: e.clientX, clientY: e.clientY }
  if (!draggingCategoryId.value) {
    const distance = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY)
    if (distance < CATEGORY_DRAG_START_DISTANCE) return
    if (dragHoldTimer) clearTimeout(dragHoldTimer)
    dragHoldTimer = null
    startCategoryDrag(pendingDragCategory)
  }
  e.preventDefault()
  moveGhost()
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

onUnmounted(() => {
  dragGhost?.remove()
  dragGhost = null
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

function categoriesFor(kind: string) {
  let list = dragPreviewOrder.value ?? categoriesStore.categories
  if (kind !== 'all') {
    list = list.filter((c) => c.kind === kind)
  }
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter((c) => c.name.toLowerCase().includes(q))
  }
  return list
}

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
    ref="pageElement"
    class="categories-page"
    @pointermove="onCategoryDragPointerMove"
    @pointerup="onCategoryDragPointerUp"
    @pointercancel="onCategoryDragPointerCancel"
    @lostpointercapture="onCategoryDragPointerCancel"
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

    <!-- One list per filter, side by side while swiping -->
    <div ref="listsElement" class="lists" :class="{ 'lists--moving': listsMoving }">
      <div
        v-for="list in lists"
        :key="list"
        class="list-pane"
        :class="{ 'list-pane--beside': list !== currentList }"
        :data-pane="list"
        :inert="list !== currentList"
      >
        <!-- Empty State -->
        <EmptyState
          v-if="!categoriesFor(list).length"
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
            v-for="cat in categoriesFor(list)"
            :key="cat.id"
            class="cat-card"
            :class="{
              'cat-card--lifted': liftedCategoryId === cat.id,
            }"
            :data-category-id="cat.id"
            :style="{ '--cat-color': cat.color }"
          >
            <span
              class="drag-handle"
              data-no-swipe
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

        <section v-if="categoriesFor(list).length" class="section">
          <div class="chips">
            <button type="button" class="chip" @click="openAddCategory">
              <Plus :size="16" />
              {{ t('settings.addCategory') }}
            </button>
          </div>
        </section>
      </div>
    </div>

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
}

.header {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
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

.lists {
  position: relative;
  /* Cards slide to the edge of the screen instead of being cut off at the page margin. */
  margin-inline: calc(var(--space-4) * -1);
}

.lists--moving {
  overflow-x: clip;
}

.list-pane {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-inline: var(--space-4);
}

.list-pane--beside {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  overflow: hidden;
  pointer-events: none;
}

.lists--moving > .list-pane {
  will-change: transform;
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
  transition: transform 220ms var(--ease-emphasized);
  /* A card sliding under the finger is not a new target. */
  pointer-events: none;
}

/* The gap a lifted card leaves behind. */
.cat-card--lifted {
  background: transparent;
  border-style: dashed;
  border-color: var(--color-outline);
  box-shadow: none;
}

.cat-card--lifted > * {
  visibility: hidden;
}

.cat-card--ghost {
  position: fixed;
  z-index: 70;
  margin: 0;
  pointer-events: none;
  border-color: color-mix(in srgb, var(--color-primary) 45%, var(--color-outline-variant));
  box-shadow: 0 16px 36px color-mix(in srgb, #000 38%, transparent);
  scale: 1.03;
  transition: scale 160ms var(--ease-emphasized);
  will-change: transform;

  @starting-style {
    scale: 1;
  }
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
