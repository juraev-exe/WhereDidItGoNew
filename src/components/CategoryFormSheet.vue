<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Plus, Search, Trash2, X } from '@lucide/vue'
import AppButton from '@/components/ui/AppButton.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import ConfirmSheet from '@/components/ui/ConfirmSheet.vue'
import IconByName from '@/components/ui/IconByName.vue'
import { CATEGORY_COLORS } from '@/lib/categoryColors'
import { CATEGORY_ICON_GROUPS } from '@/lib/categoryIcons'
import { createId } from '@/lib/id'
import { confirmFeedback, errorFeedback, successFeedback, tickFeedback, warningFeedback } from '@/services/native/haptics'
import { isCategoryInUse } from '@/services/splits'
import { useCategoriesStore } from '@/stores/categories'
import { useTransactionsStore } from '@/stores/transactions'
import { useBudgetsStore } from '@/stores/budgets'
import { useRecurringStore } from '@/stores/recurring'
import type { Category, CategoryKind, Subcategory } from '@/types/finance'

const props = withDefaults(
  defineProps<{
    open: boolean
    category?: Category | null
    defaultKind?: CategoryKind
  }>(),
  {
    category: null,
    defaultKind: 'expense',
  },
)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved', category: Category): void
  (e: 'deleted', id: string): void
}>()

const { t } = useI18n()
const categories = useCategoriesStore()
const transactions = useTransactionsStore()
const budgets = useBudgetsStore()
const recurring = useRecurringStore()

const nameInputRef = ref<HTMLInputElement | null>(null)
const name = ref('')
const kind = ref<CategoryKind>('expense')
const color = ref<string>('#e76f51')
const icon = ref<string>('shopping-bag')
const subcategories = ref<Subcategory[]>([])
const newSubcatName = ref('')
const searchQuery = ref('')
const saving = ref(false)
const errorMessage = ref('')

function addSubcategory() {
  const trimmed = newSubcatName.value.trim()
  if (!trimmed) return
  subcategories.value.push({
    id: createId('subcat'),
    name: trimmed,
  })
  newSubcatName.value = ''
  void tickFeedback()
}

function removeSubcategory(id: string) {
  subcategories.value = subcategories.value.filter((s) => s.id !== id)
  void tickFeedback()
}

/**
 * Vue wraps `subcategories.value` in a reactive Proxy; IndexedDB's structured-clone
 * algorithm can't clone that ("DataCloneError: ... could not be cloned") on some
 * WebView builds. Every field here is a primitive, so a shallow copy per item is
 * enough to strip the proxy before it reaches Dexie.
 */
function plainSubcategories(): Subcategory[] {
  return subcategories.value.map((s) => ({ ...s }))
}

const isEditing = computed(() => Boolean(props.category))
const title = computed(() =>
  isEditing.value ? t('settings.editCategory') : t('settings.newCategory'),
)

const iconGroups = computed(() => CATEGORY_ICON_GROUPS[kind.value])
const activeGroup = ref('all')

const visibleGroups = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return iconGroups.value.filter((group) => activeGroup.value === 'all' || group.key === activeGroup.value)
  // Searching looks through every topic, and a topic's own name finds all of its icons.
  return iconGroups.value
    .map((group) => ({
      ...group,
      icons: t(`settings.iconGroups.${group.key}`).toLowerCase().includes(q)
        ? group.icons
        : group.icons.filter((entry) => entry.icon.includes(q) || entry.label.toLowerCase().includes(q)),
    }))
    .filter((group) => group.icons.length)
})

function selectGroup(key: string) {
  activeGroup.value = key
  searchQuery.value = ''
  void tickFeedback()
}

const isAutoFilledName = ref(false)

function onSelectIcon(iconName: string, label: string) {
  icon.value = iconName
  confirmFeedback()
  if (!name.value.trim() || isAutoFilledName.value) {
    name.value = label
    isAutoFilledName.value = true
  }
}

function onNameInput() {
  isAutoFilledName.value = false
  if (errorMessage.value) errorMessage.value = ''
}

watch(
  () => [props.open, props.category, props.defaultKind] as const,
  ([isOpen, cat, defKind]) => {
    if (!isOpen) return
    errorMessage.value = ''
    searchQuery.value = ''
    activeGroup.value = 'all'
    newSubcatName.value = ''
    isAutoFilledName.value = false
    if (cat) {
      name.value = cat.name
      kind.value = cat.kind
      color.value = cat.color
      icon.value = cat.icon
      subcategories.value = cat.subcategories ? [...cat.subcategories] : []
    } else {
      name.value = ''
      kind.value = defKind || 'expense'
      color.value = kind.value === 'income' ? '#2a9d8f' : '#e76f51'
      icon.value = kind.value === 'income' ? 'wallet' : 'shopping-bag'
      subcategories.value = []
    }

    void nextTick(() => {
      setTimeout(() => {
        nameInputRef.value?.focus()
      }, 60)
    })
  },
  { immediate: true },
)

watch(kind, (newKind) => {
  activeGroup.value = 'all'
  if (!props.category) {
    const offered = CATEGORY_ICON_GROUPS[newKind].some((group) => group.icons.some((entry) => entry.icon === icon.value))
    if (!offered) icon.value = newKind === 'income' ? 'wallet' : 'shopping-bag'
    if (newKind === 'income' && (color.value === '#e76f51' || color.value === '#6c757d')) {
      color.value = '#2a9d8f'
      icon.value = 'wallet'
    } else if (newKind === 'expense' && color.value === '#2a9d8f') {
      color.value = '#e76f51'
      icon.value = 'shopping-bag'
    }
  }
})

async function save() {
  const trimmedName = name.value.trim()
  if (!trimmedName) {
    errorMessage.value = t('settings.nameRequired', 'Please enter a category name')
    nameInputRef.value?.focus()
    void errorFeedback()
    return
  }

  // A subcategory typed but not yet added with the button is kept too.
  addSubcategory()
  saving.value = true
  errorMessage.value = ''
  try {
    let savedCat: Category
    if (props.category) {
      await categories.updateCategory(props.category.id, {
        name: trimmedName,
        kind: kind.value,
        color: color.value,
        icon: icon.value,
        subcategories: plainSubcategories(),
      })
      savedCat = {
        ...props.category,
        name: trimmedName,
        kind: kind.value,
        color: color.value,
        icon: icon.value,
        subcategories: plainSubcategories(),
      }
    } else {
      savedCat = await categories.addCategory({
        name: trimmedName,
        kind: kind.value,
        color: color.value,
        icon: icon.value,
        subcategories: plainSubcategories(),
      })
    }
    void successFeedback()
    emit('saved', savedCat)
    emit('close')
  } catch (e) {
    errorMessage.value = e instanceof Error ? e.message : t('quickAdd.saveFail')
    void errorFeedback()
  } finally {
    saving.value = false
  }
}

const confirmDeleteOpen = ref(false)
const blockedOpen = ref(false)

function askRemove() {
  if (!props.category) return
  const id = props.category.id
  const used = isCategoryInUse(id, transactions.transactions, recurring.items)
  if (used) {
    blockedOpen.value = true
    void warningFeedback()
    return
  }
  confirmDeleteOpen.value = true
}

async function remove() {
  confirmDeleteOpen.value = false
  if (!props.category) return
  const id = props.category.id

  void warningFeedback()
  await categories.removeCategory(id)
  const related = budgets.budgets.filter((b) => b.categoryId === id)
  await Promise.all(related.map((b) => budgets.removeBudget(b.id)))

  emit('deleted', id)
  emit('close')
}
</script>

<template>
  <BottomSheet :open="open" :title="title" contain @close="emit('close')">
    <div class="category-form">
      <!-- Category Kind Segmented Control -->
      <div v-if="!isEditing" class="type-seg" role="tablist" :aria-label="t('quickAdd.category')">
        <button
          type="button"
          role="tab"
          class="type-btn"
          :class="{ 'type-btn--active': kind === 'expense' }"
          :aria-selected="kind === 'expense'"
          @click="kind = 'expense'; confirmFeedback()"
        >
          {{ t('settings.expense') }}
        </button>
        <button
          type="button"
          role="tab"
          class="type-btn"
          :class="{ 'type-btn--active': kind === 'income' }"
          :aria-selected="kind === 'income'"
          @click="kind = 'income'; confirmFeedback()"
        >
          {{ t('settings.income') }}
        </button>
      </div>

      <div class="form-scroll-body">
        <!-- Category Name with Live Dynamic Icon Badge -->
        <div class="field">
          <label class="field-label" for="cat-name-input">{{ t('settings.name') }}</label>
          <div class="input-badge-wrapper" :style="{ '--cat-theme-color': color }">
            <div class="badge-icon" :style="{ backgroundColor: color }">
              <IconByName :name="icon" :size="20" />
            </div>
            <input
              id="cat-name-input"
              ref="nameInputRef"
              v-model="name"
              type="text"
              maxlength="40"
              :placeholder="t('settings.namePlaceholder')"
              @input="onNameInput"
              @keydown.enter.prevent="save"
            />
          </div>
        </div>

        <!-- Subcategories Section -->
        <div class="field">
          <div class="field-head">
            <span class="field-label">{{ t('settings.subcategories') }}</span>
            <span v-if="subcategories.length" class="subcat-count-badge">{{ subcategories.length }}</span>
          </div>

          <div class="subcat-input-row">
            <input
              v-model="newSubcatName"
              type="text"
              :placeholder="t('settings.subcategoryPlaceholder')"
              class="subcat-input"
              @keydown.enter.prevent="addSubcategory"
            />
            <button
              type="button"
              class="subcat-add-btn"
              :disabled="!newSubcatName.trim()"
              @click="addSubcategory"
            >
              <Plus :size="16" />
            </button>
          </div>

          <div v-if="subcategories.length" class="subcats-chips">
            <div
              v-for="sub in subcategories"
              :key="sub.id"
              class="subcat-chip"
              :style="{ '--subcat-color': color }"
            >
              <span>{{ sub.name }}</span>
              <button
                type="button"
                class="subcat-del-btn"
                @click="removeSubcategory(sub.id)"
              >
                <X :size="12" />
              </button>
            </div>
          </div>
        </div>

        <!-- Color Palette -->
        <div class="field">
          <div class="field-head">
            <span class="field-label">{{ t('settings.color') }}</span>
            <span class="color-hex-tag">{{ color.toUpperCase() }}</span>
          </div>
          <div class="color-swatches-grid">
            <button
              v-for="c in CATEGORY_COLORS"
              :key="c.hex"
              type="button"
              class="swatch-item"
              :class="{ 'swatch-item--active': color.toLowerCase() === c.hex.toLowerCase() }"
              :style="{ backgroundColor: c.hex }"
              :aria-label="c.name"
              @click="color = c.hex; confirmFeedback()"
            >
              <Check v-if="color.toLowerCase() === c.hex.toLowerCase()" :size="14" class="swatch-check" />
            </button>

            <!-- Custom native color picker -->
            <label class="custom-color-swatch" :title="t('settings.color')">
              <input v-model="color" type="color" class="native-color-input" />
              <span class="custom-color-plus">+</span>
            </label>
          </div>
        </div>

        <!-- Icon Grid with Filter Search -->
        <div class="field">
          <div class="field-head">
            <span class="field-label">{{ t('settings.icon') }}</span>
            <div class="icon-search-bar">
              <Search :size="14" />
              <input
                v-model="searchQuery"
                type="text"
                :placeholder="t('common.search')"
                class="search-input"
              />
            </div>
          </div>
          <div :key="kind" class="icon-topics" data-h-scroll>
            <button
              v-for="key in ['all', ...iconGroups.map((group) => group.key)]"
              :key="key"
              type="button"
              class="topic-chip"
              :class="{ 'topic-chip--active': !searchQuery.trim() && activeGroup === key }"
              :aria-pressed="!searchQuery.trim() && activeGroup === key"
              @click="selectGroup(key)"
            >
              {{ t(`settings.iconGroups.${key}`) }}
            </button>
          </div>
          <div class="icon-list" role="listbox" :aria-label="t('settings.icon')">
            <div
              v-for="group in visibleGroups"
              :key="group.key"
              role="group"
              :aria-labelledby="`icon-topic-${group.key}`"
            >
              <h3 :id="`icon-topic-${group.key}`" class="icon-topic-title">
                {{ t(`settings.iconGroups.${group.key}`) }}
              </h3>
              <div class="icon-grid">
                <button
                  v-for="entry in group.icons"
                  :key="entry.icon"
                  type="button"
                  role="option"
                  class="icon-tile"
                  :class="{ 'icon-tile--active': icon === entry.icon }"
                  :aria-selected="icon === entry.icon"
                  :aria-label="entry.label"
                  @click="onSelectIcon(entry.icon, entry.label)"
                >
                  <IconByName :name="entry.icon" :size="20" class="tile-icon" />
                  <span class="tile-label">{{ entry.label }}</span>
                </button>
              </div>
            </div>
            <p v-if="!visibleGroups.length" class="icon-empty">{{ t('settings.iconGroups.none') }}</p>
          </div>
        </div>
      </div>

      <!-- Action Footer -->
      <div class="form-footer">
        <p v-if="errorMessage" class="error-msg" role="alert">{{ errorMessage }}</p>
        <AppButton block size="lg" :disabled="saving" @click="save">
          {{ saving ? t('quickAdd.saving') : isEditing ? t('settings.saveCategory') : t('settings.addCategoryBtn') }}
        </AppButton>
        <AppButton v-if="isEditing" variant="ghost" block class="btn-delete-animated" :disabled="saving" @click="askRemove">
          <Trash2 :size="16" class="delete-icon" />
          <span>{{ t('common.delete') }}</span>
        </AppButton>
      </div>
    </div>
  </BottomSheet>

  <ConfirmSheet
    :open="confirmDeleteOpen"
    :title="t('common.delete')"
    :message="t('settings.deleteCategoryConfirm', { name: props.category?.name ?? '' })"
    :confirm-label="t('common.delete')"
    destructive
    @confirm="remove"
    @close="confirmDeleteOpen = false"
  />

  <ConfirmSheet
    :open="blockedOpen"
    :title="t('common.delete')"
    :message="t('settings.categoryInUse', { name: props.category?.name ?? '' })"
    acknowledge-only
    @confirm="blockedOpen = false"
    @close="blockedOpen = false"
  />
</template>

<style scoped>
.category-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  flex: 1;
  min-height: 0;
  width: 100%;
}

.type-seg {
  flex-shrink: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-1);
  padding: var(--space-1);
  background: var(--color-surface-container);
  border-radius: var(--radius-md);
}

.type-btn {
  min-height: 36px;
  border-radius: var(--radius-sm);
  font-weight: 500;
  font-size: var(--text-label);
  color: var(--color-muted);
  transition: background var(--duration-fast) var(--ease-standard),
              color var(--duration-fast) var(--ease-standard),
              transform var(--duration-fast) var(--ease-standard);
}

.type-btn:active {
  transform: scale(0.98);
}

.type-btn--active {
  background: var(--color-surface);
  color: var(--color-on-surface);
  border: 1px solid var(--color-outline-variant);
  box-shadow: var(--shadow-sm);
}

.form-scroll-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-right: 4px;
  scrollbar-width: none;
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.field-label {
  font-size: var(--text-label);
  font-weight: 600;
  color: var(--color-muted);
}

.color-hex-tag {
  font-size: var(--text-caption);
  font-family: var(--font-mono, monospace);
  font-weight: 600;
  color: var(--color-muted);
  opacity: 0.8;
}

/* Integrated Input with Dynamic Icon Badge */
.input-badge-wrapper {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-lg);
  border: 1.5px solid var(--color-outline-variant);
  background: var(--color-surface);
  transition: border-color var(--duration-fast), box-shadow var(--duration-fast);
}

.input-badge-wrapper:focus-within {
  border-color: var(--cat-theme-color);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--cat-theme-color) 25%, transparent);
}

.badge-icon {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: var(--radius-md);
  color: #ffffff;
  display: grid;
  place-items: center;
  box-shadow: var(--shadow-sm);
}

.input-badge-wrapper input {
  flex: 1;
  border: none;
  background: transparent;
  font-size: var(--text-body);
  font-weight: 550;
  color: var(--color-on-surface);
  outline: none;
  min-height: 36px;
}

.input-badge-wrapper input::placeholder {
  color: var(--color-muted);
  font-weight: 400;
}

/* Subcategories Styles */
.subcat-count-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: var(--radius-full);
  background: var(--color-surface-container-high);
  color: var(--color-muted);
}

.subcat-input-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.subcat-input {
  flex: 1;
  min-height: 40px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-md);
  border: 1.5px solid var(--color-outline-variant);
  background: var(--color-surface);
  font-size: var(--text-label);
  font-weight: 550;
  color: var(--color-on-surface);
  outline: none;
  transition: border-color var(--duration-fast);
}

.subcat-input:focus {
  border-color: var(--color-primary);
}

.subcat-add-btn {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: var(--radius-md);
  border: none;
  background: var(--color-primary);
  color: #ffffff;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: opacity var(--duration-fast), transform var(--duration-fast);
}

.subcat-add-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.subcat-add-btn:not(:disabled):hover {
  transform: scale(1.05);
}

.subcats-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: 4px;
}

.subcat-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-full);
  background: color-mix(in srgb, var(--subcat-color, var(--color-primary)) 10%, var(--color-surface-container));
  border: 1px solid var(--color-outline-variant);
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-on-surface);
}

.subcat-del-btn {
  border: none;
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
  display: grid;
  place-items: center;
  padding: 2px;
  border-radius: 50%;
  transition: color var(--duration-fast);
}

.subcat-del-btn:hover {
  color: var(--color-error);
}

/* Color Swatches Grid */
.color-swatches-grid {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
}

.swatch-item {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: 1px solid rgba(0, 0, 0, 0.08);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-standard);
}

.swatch-item:hover {
  transform: scale(1.06);
}

.swatch-item:active {
  transform: scale(0.96);
}

.swatch-item--active {
  transform: scale(1.06);
  box-shadow: 0 0 0 2px var(--color-surface), 0 0 0 4px var(--color-primary);
}

.swatch-check {
  color: #ffffff;
}

.custom-color-swatch {
  position: relative;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1.5px dashed var(--color-outline);
  display: grid;
  place-items: center;
  cursor: pointer;
  background: var(--color-surface-container);
  transition: border-color var(--duration-fast);
}

.custom-color-swatch:hover {
  border-color: var(--color-primary);
}

.native-color-input {
  position: absolute;
  inset: -10px;
  width: 50px;
  height: 50px;
  opacity: 0;
  cursor: pointer;
}

.custom-color-plus {
  font-size: 16px;
  font-weight: 500;
  color: var(--color-muted);
  pointer-events: none;
}

/* Icon Grid Search & Icons */
.icon-search-bar {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  color: var(--color-muted);
}

.search-input {
  border: none !important;
  background: transparent !important;
  font-size: var(--text-caption) !important;
  color: var(--color-on-surface) !important;
  outline: none !important;
  padding: 0 !important;
  width: 90px;
}

.icon-topics {
  display: flex;
  gap: var(--space-2);
  overflow-x: auto;
  scrollbar-width: none;
}

.topic-chip {
  flex-shrink: 0;
  min-height: 36px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-full);
  border: 1px solid var(--color-outline-variant);
  background: var(--color-surface);
  color: var(--color-muted);
  font-size: var(--text-caption);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.topic-chip--active {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-surface));
  color: var(--color-primary);
}

.icon-list {
  height: 300px;
  padding: 0 var(--space-3) var(--space-3);
  overflow-y: auto;
  border-radius: var(--radius-lg);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
}

.icon-topic-title {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: var(--space-3) 0 var(--space-2);
  background: var(--color-surface-container);
  font-size: var(--text-caption);
  font-weight: 600;
  color: var(--color-on-surface);
}

.icon-empty {
  padding: var(--space-5) 0;
  text-align: center;
  font-size: var(--text-label);
  color: var(--color-muted);
}

.icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(68px, 1fr));
  gap: var(--space-2);
}

.icon-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  padding: var(--space-2) 2px;
  min-height: 64px;
  border-radius: var(--radius-md);
  border: 1px solid transparent;
  color: var(--color-on-surface-variant);
  background: var(--color-surface);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-standard),
              background var(--duration-fast) var(--ease-standard),
              border-color var(--duration-fast) var(--ease-standard);
  user-select: none;
}

.tile-icon {
  flex-shrink: 0;
  color: var(--color-on-surface-variant);
  transition: color var(--duration-fast);
}

.tile-label {
  font-size: 11px;
  font-weight: 500;
  line-height: 1.15;
  text-align: center;
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--color-muted);
  transition: color var(--duration-fast);
}

@media (hover: hover) and (pointer: fine) {
  .icon-tile:hover {
    background: var(--color-surface-container-high);
    border-color: var(--color-outline);
  }

  .icon-tile:hover .tile-icon {
    color: var(--color-primary);
  }

  .icon-tile:hover .tile-label {
    color: var(--color-on-surface);
  }
}

.icon-tile:active {
  transform: scale(0.98);
}

.icon-tile--active {
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-surface));
  border-color: var(--color-primary);
}

.icon-tile--active .tile-icon {
  color: var(--color-primary);
}

.icon-tile--active .tile-label {
  color: var(--color-primary);
  font-weight: 600;
}

.form-footer {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-outline-variant);
}

.btn-delete-animated {
  color: var(--color-on-surface-variant);
  transition:
    color var(--duration-fast) var(--ease-standard),
    background-color var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard);
}

.btn-delete-animated:hover:not(:disabled) {
  color: var(--color-error);
  background-color: color-mix(in srgb, var(--color-error) 10%, transparent);
}

.btn-delete-animated:active:not(:disabled) {
  transform: scale(0.98);
  background-color: color-mix(in srgb, var(--color-error) 16%, transparent);
}

.error-msg {
  color: var(--color-error);
  font-size: var(--text-label);
}
</style>
