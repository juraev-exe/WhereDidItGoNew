<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { Calendar, Camera, Plus, Split, Trash2 } from '@lucide/vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import DatePickerModal from '@/components/ui/DatePickerModal.vue'
import CategoryFormSheet from '@/components/CategoryFormSheet.vue'
import ConfirmSheet from '@/components/ui/ConfirmSheet.vue'
import ReceiptScannerModal from '@/components/ReceiptScannerModal.vue'
import { amountHasExpression, formatMoney, parseMoneyToMinor } from '@/lib/money'
import { monthKey, todayDayOfMonth, todayISO, yesterdayISO } from '@/lib/dates'
import { createId } from '@/lib/id'
import { validateSplits } from '@/services/splits'
import { confirmFeedback, errorFeedback, successFeedback, tickFeedback, warningFeedback } from '@/services/native/haptics'
import { useAccountsStore } from '@/stores/accounts'
import { useCategoriesStore } from '@/stores/categories'
import { usePremiumStore } from '@/stores/premium'
import { useRecurringStore } from '@/stores/recurring'
import { useSettingsStore } from '@/stores/settings'
import { useTransactionsStore } from '@/stores/transactions'
import { useUiStore } from '@/stores/ui'
import type { Category, TransactionSplit, TransactionType } from '@/types/finance'

interface SplitRow {
  id: string
  amountStr: string
  categoryId: string
  subcategoryId?: string
  note?: string
}

const { t } = useI18n()
const ui = useUiStore()
const accounts = useAccountsStore()
const categories = useCategoriesStore()
const transactions = useTransactionsStore()
const recurring = useRecurringStore()
const settings = useSettingsStore()
const premium = usePremiumStore()

const datePickerOpen = ref(false)
const type = ref<TransactionType>('expense')
const amountStr = ref('')
const categoryId = ref<string>('')
const subcategoryId = ref<string>('')
const accountId = ref<string>('')
const toAccountId = ref<string>('')
const note = ref('')
const date = ref(todayISO())
const saving = ref(false)
const error = ref('')
const repeatMonthly = ref(false)
const dayOfMonth = ref(String(todayDayOfMonth()))

const isSplit = ref(false)
const splitRows = ref<SplitRow[]>([])

const catFormOpen = ref(false)
const catToEdit = ref<Category | null>(null)
const receiptScannerOpen = ref(false)

function openReceiptScanner() {
  receiptScannerOpen.value = true
  void tickFeedback()
}

function onReceiptApplied(data: {
  amount: number
  merchant: string
  date: string
  categoryId?: string
}) {
  type.value = 'expense'
  if (data.amount > 0) {
    amountStr.value = (data.amount / 100).toFixed(2)
  }
  if (data.merchant && data.merchant !== 'Store / Merchant' && data.merchant !== 'Store') {
    note.value = data.merchant
  }
  if (data.date) {
    date.value = data.date
  }
  if (data.categoryId) {
    categoryId.value = data.categoryId
  }
  toast.success(
    data.merchant && data.merchant !== 'Store'
      ? `${t('quickAdd.scanReceiptDetected')}: ${data.merchant}`
      : t('quickAdd.scanReceiptDetected'),
  )
}

function openDatePicker() {
  datePickerOpen.value = true
  void tickFeedback()
}

function openAddCategory() {
  catToEdit.value = null
  catFormOpen.value = true
  void tickFeedback()
}

function onCategorySaved(savedCat: Category) {
  categoryId.value = savedCat.id
}

const title = computed(() =>
  ui.editingTx ? t('quickAdd.editTitle') : t('quickAdd.addTitle'),
)

const categoryList = computed(() =>
  type.value === 'income' ? categories.income : categories.expense,
)

const categoryOptions = computed(() =>
  categoryList.value.map((c) => ({
    value: c.id,
    label: c.name,
  })),
)

const activeCategory = computed(() => categories.byId(categoryId.value))
const activeSubcategories = computed(() => activeCategory.value?.subcategories ?? [])

const accountOptions = computed(() =>
  accounts.active.map((a) => ({ value: a.id, label: a.name })),
)

const dayOptions = computed(() =>
  Array.from({ length: 28 }, (_, i) => ({
    value: String(i + 1),
    label: String(i + 1),
  })),
)

const parsedAmount = computed(() => parseMoneyToMinor(amountStr.value))
const amountFeedback = computed(() => {
  if (!amountStr.value.trim()) return 'idle'
  return parsedAmount.value > 0 ? 'valid' : 'invalid'
})

/** Live total while the amount field holds a running sum like "12+8+3.50". */
const amountPreview = computed(() => {
  if (!amountHasExpression(amountStr.value) || parsedAmount.value <= 0) return ''
  return formatMoney(
    parsedAmount.value,
    settings.currency,
    settings.intlLocale,
    settings.currencyPosition,
    settings.hideCents,
  )
})

const showRepeat = computed(() => !ui.editingTx && type.value !== 'transfer')
const isGoalMove = computed(
  () => Boolean(ui.editingTx && ui.editingTx.type === 'transfer' && !ui.editingTx.toAccountId),
)
const isToday = computed(() => date.value === todayISO())
const isYesterday = computed(() => date.value === yesterdayISO())

const dateText = computed(() => {
  if (isToday.value) return `${t('quickAdd.today')} (${date.value})`
  if (isYesterday.value) return `${t('quickAdd.yesterday')} (${date.value})`
  return date.value
})

const allocatedSplitsTotal = computed(() => {
  return splitRows.value.reduce((sum, row) => {
    return sum + parseMoneyToMinor(row.amountStr)
  }, 0)
})

const splitRemainder = computed(() => {
  return parsedAmount.value - allocatedSplitsTotal.value
})

function formatSplitMoney(cents: number) {
  return formatMoney(
    cents,
    settings.currency,
    settings.intlLocale,
    settings.currencyPosition,
    settings.hideCents,
  )
}

function getSubcategoriesForCategory(catId: string) {
  const cat = categories.byId(catId)
  return cat?.subcategories ?? []
}

function toggleSplitMode() {
  if (type.value === 'transfer') return
  isSplit.value = !isSplit.value
  void tickFeedback()
  if (isSplit.value && splitRows.value.length === 0) {
    const total = parsedAmount.value
    const catList = type.value === 'income' ? categories.income : categories.expense
    const kind = type.value === 'income' ? 'income' : 'expense'
    const firstCat = categoryId.value || pickCategory(kind)
    const secondCat = catList.find((c) => c.id !== firstCat)?.id || firstCat

    const half = Math.floor(total / 2)
    const remainder = total - half

    splitRows.value = [
      {
        id: createId('split'),
        amountStr: total > 0 ? (half / 100).toFixed(2) : '',
        categoryId: firstCat,
        subcategoryId: subcategoryId.value || undefined,
      },
      {
        id: createId('split'),
        amountStr: total > 0 ? (remainder / 100).toFixed(2) : '',
        categoryId: secondCat,
      },
    ]
  }
}

function addSplitRow() {
  const defaultCat = pickCategory(type.value === 'income' ? 'income' : 'expense')
  const rem = Math.max(0, splitRemainder.value)
  splitRows.value.push({
    id: createId('split'),
    amountStr: rem > 0 ? (rem / 100).toFixed(2) : '',
    categoryId: defaultCat,
  })
  void tickFeedback()
}

function removeSplitRow(index: number) {
  splitRows.value.splice(index, 1)
  void tickFeedback()
  if (splitRows.value.length === 0) {
    isSplit.value = false
  }
}

function fillRemaining(index: number) {
  const row = splitRows.value[index]
  if (!row) return
  const current = parseMoneyToMinor(row.amountStr)
  const rem = splitRemainder.value
  const nextAmount = current + rem
  if (nextAmount > 0) {
    row.amountStr = (nextAmount / 100).toFixed(2)
    void tickFeedback()
  }
}

function pickActiveAccount(preferred: string, fallbackIndex = 0) {
  const list = accounts.active
  if (preferred && list.some((a) => a.id === preferred)) return preferred
  return list[fallbackIndex]?.id ?? list[0]?.id ?? ''
}

function pickCategory(kind: 'expense' | 'income') {
  const list = kind === 'income' ? categories.income : categories.expense
  const preferred = kind === 'income' ? settings.lastIncomeCategoryId : settings.lastExpenseCategoryId
  if (preferred && list.some((c) => c.id === preferred)) return preferred
  return list[0]?.id ?? ''
}

function resetForm() {
  type.value = 'expense'
  amountStr.value = ''
  categoryId.value = pickCategory('expense')
  accountId.value = pickActiveAccount(settings.lastAccountId)
  const lastTo = pickActiveAccount(settings.lastToAccountId, 1)
  toAccountId.value =
    lastTo && lastTo !== accountId.value
      ? lastTo
      : (accounts.active.find((a) => a.id !== accountId.value)?.id ?? accountId.value)
  subcategoryId.value = ''
  note.value = ''
  date.value = todayISO()
  error.value = ''
  saving.value = false
  repeatMonthly.value = false
  dayOfMonth.value = String(todayDayOfMonth())
  isSplit.value = false
  splitRows.value = []
}

let prefilling = false

watch(
  [() => ui.addSheetOpen, () => ui.editingTx],
  ([open, tx]) => {
    if (!open) return
    prefilling = true
    if (tx) {
      type.value = tx.type
      amountStr.value = (tx.amount / 100).toFixed(2)
      categoryId.value = tx.categoryId ?? ''
      subcategoryId.value = tx.subcategoryId ?? ''
      accountId.value = tx.accountId
      toAccountId.value = tx.toAccountId ?? ''
      note.value = tx.note
      date.value = tx.date
      error.value = ''
      saving.value = false
      repeatMonthly.value = false
      if (tx.splits && tx.splits.length > 0) {
        isSplit.value = true
        splitRows.value = tx.splits.map((s) => ({
          id: s.id,
          amountStr: (s.amount / 100).toFixed(2),
          categoryId: s.categoryId,
          subcategoryId: s.subcategoryId,
          note: s.note,
        }))
      } else {
        isSplit.value = false
        splitRows.value = []
      }
    } else {
      resetForm()
    }
    if (ui.scanOnOpen) {
      ui.scanOnOpen = false
      void nextTick(() => {
        openReceiptScanner()
      })
    }
    void nextTick(() => {
      prefilling = false
    })
  },
  { immediate: true },
)

watch(categoryId, () => {
  // Prefilling an existing transaction assigns categoryId and subcategoryId in the
  // same tick; without this guard the (deferred) watcher would clear the subcategory.
  if (prefilling) return
  subcategoryId.value = ''
})

watch(type, (txType) => {
  if (prefilling) return
  if (txType === 'transfer') {
    categoryId.value = ''
    subcategoryId.value = ''
    isSplit.value = false
    splitRows.value = []
    return
  }
  const list = txType === 'income' ? categories.income : categories.expense
  const stillValid = list.some((c) => c.id === categoryId.value)
  if (!stillValid) {
    categoryId.value = pickCategory(txType)
  }
  // Split rows must not keep categories of the other kind.
  for (const row of splitRows.value) {
    if (list.some((c) => c.id === row.categoryId)) continue
    row.categoryId = pickCategory(txType)
    row.subcategoryId = ''
  }
})

async function save() {
  const amount = parsedAmount.value
  if (amount <= 0) {
    error.value = t('quickAdd.amountRequired')
    void errorFeedback()
    return
  }
  if (!accountId.value) {
    error.value = t('quickAdd.accountRequired')
    void errorFeedback()
    return
  }
  if (type.value !== 'transfer' && !isSplit.value && !categoryId.value) {
    error.value = t('quickAdd.categoryRequired')
    void errorFeedback()
    return
  }
  if (type.value === 'transfer' && !isGoalMove.value) {
    if (!toAccountId.value || toAccountId.value === accountId.value) {
      error.value = t('quickAdd.destinationRequired')
      void errorFeedback()
      return
    }
  }

  let finalSplits: TransactionSplit[] | undefined
  if (type.value !== 'transfer' && isSplit.value) {
    finalSplits = splitRows.value.map((r) => ({
      id: r.id,
      amount: parseMoneyToMinor(r.amountStr),
      categoryId: r.categoryId,
      subcategoryId: r.subcategoryId || undefined,
      note: r.note?.trim() || undefined,
    }))
    const v = validateSplits(finalSplits, amount)
    if (!v.valid) {
      error.value =
        t('splits.mismatchError', {
          remainder: formatSplitMoney(v.remainder),
        })
      void errorFeedback()
      return
    }
  }

  if (!ui.editingTx && !premium.canAddTransaction()) {
    premium.openPaywall(t('premium.limitTxReached'))
    return
  }

  saving.value = true
  error.value = ''
  try {
    const payload = {
      type: type.value,
      amount,
      accountId: accountId.value,
      toAccountId:
        type.value === 'transfer' && toAccountId.value && toAccountId.value !== accountId.value
          ? toAccountId.value
          : undefined,
      categoryId:
        type.value === 'transfer'
          ? undefined
          : isSplit.value && finalSplits?.length
            ? finalSplits[0].categoryId
            : categoryId.value,
      subcategoryId:
        type.value === 'transfer'
          ? undefined
          : isSplit.value
            ? undefined
            : subcategoryId.value || undefined,
      splits: isSplit.value ? finalSplits : [],
      note: note.value.trim(),
      date: date.value,
    }
    if (ui.editingTx) {
      await transactions.updateTransaction(ui.editingTx.id, payload)
    } else {
      await transactions.addTransaction(payload)
      await settings.rememberLastUsed({
        accountId: payload.accountId,
        toAccountId: payload.toAccountId,
        expenseCategoryId: payload.type === 'expense' ? payload.categoryId : undefined,
        incomeCategoryId: payload.type === 'income' ? payload.categoryId : undefined,
      })
      if (repeatMonthly.value && payload.type !== 'transfer' && payload.categoryId) {
        await recurring.addRecurring({
          type: payload.type,
          amount: payload.amount,
          accountId: payload.accountId,
          categoryId: payload.categoryId,
          note: payload.note,
          dayOfMonth: Number(dayOfMonth.value),
          lastPostedMonth: monthKey(payload.date),
        })
      }
    }
    await successFeedback()
    ui.closeAdd()
  } catch (e) {
    error.value = e instanceof Error ? e.message : t('quickAdd.saveFail')
    void errorFeedback()
  } finally {
    saving.value = false
  }
}

const confirmDeleteOpen = ref(false)

async function remove() {
  confirmDeleteOpen.value = false
  if (!ui.editingTx) return
  saving.value = true
  try {
    await transactions.deleteTransaction(ui.editingTx.id)
    void warningFeedback()
    ui.closeAdd()
  } catch (e) {
    error.value = e instanceof Error ? e.message : t('quickAdd.saveFail')
    void errorFeedback()
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BottomSheet
    :open="ui.addSheetOpen"
    :title="title"
    contain
    @close="ui.closeAdd()"
  >
    <form class="modal-body" @submit.prevent="save">
            <!-- Segmented Type Switcher & Scan Action -->
            <div class="type-and-scan-bar">
              <div class="seg" role="tablist" :aria-label="t('quickAdd.typeLabel')">
                <button
                  v-for="txType in (['expense', 'income', 'transfer'] as const)"
                  :key="txType"
                  type="button"
                  role="tab"
                  :class="{ active: type === txType }"
                  :aria-selected="type === txType"
                  @click="type = txType; confirmFeedback()"
                >
                  {{ t(`txTypes.${txType}`) }}
                </button>
              </div>

              <button
                v-if="!ui.editingTx"
                type="button"
                class="scan-receipt-pill"
                :title="t('quickAdd.scanReceipt')"
                @click="openReceiptScanner"
              >
                <Camera class="scan-pill-icon" />
                <span>{{ t('quickAdd.scanReceipt') }}</span>
              </button>
            </div>

            <!-- Amount Input -->
            <label class="field">
              <span>{{ t('quickAdd.amount') }} ({{ settings.currencySymbol }})</span>
              <input
                v-model="amountStr"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                required
                placeholder="0.00"
                class="amount-input"
                :class="{
                  'amount-input--valid': amountFeedback === 'valid',
                  'amount-input--invalid': amountFeedback === 'invalid',
                }"
                :aria-invalid="amountFeedback === 'invalid' ? 'true' : undefined"
              />
            </label>

            <!-- Account Input -->
            <label class="field">
              <span>{{ type === 'transfer' ? t('quickAdd.fromAccount') : t('quickAdd.account') }}</span>
              <AppSelect
                v-model="accountId"
                :options="accountOptions"
                :aria-label="type === 'transfer' ? t('quickAdd.fromAccount') : t('quickAdd.account')"
              />
            </label>

            <!-- Destination Account (Transfer only) -->
            <label v-if="type === 'transfer' && !isGoalMove" class="field">
              <span>{{ t('quickAdd.toAccount') }}</span>
              <AppSelect
                v-model="toAccountId"
                :options="accountOptions"
                :aria-label="t('quickAdd.toAccount')"
              />
            </label>

            <!-- Category & Split Management (Expense & Income only) -->
            <div v-if="type !== 'transfer'" class="field">
              <div class="field-header">
                <span>{{ isSplit ? t('splits.splitTitle') : t('quickAdd.category') }}</span>
                <div class="cat-header-actions">
                  <button
                    type="button"
                    class="split-toggle-btn"
                    :class="{ 'split-toggle-btn--active': isSplit }"
                    @click="toggleSplitMode"
                  >
                    <Split :size="13" />
                    <span>{{ isSplit ? t('quickAdd.category') : t('splits.splitExpense') }}</span>
                  </button>
                  <button v-if="!isSplit" type="button" class="add-cat-btn" @click="openAddCategory">
                    <Plus :size="13" />
                    <span>{{ t('settings.addCategory') }}</span>
                  </button>
                </div>
              </div>

              <!-- Standard Single Category View -->
              <AppSelect
                v-if="!isSplit"
                v-model="categoryId"
                :options="categoryOptions"
                :aria-label="t('quickAdd.category')"
              />

              <!-- Split Category Builder -->
              <div v-else class="split-builder">
                <div
                  v-for="(row, idx) in splitRows"
                  :key="row.id"
                  class="split-row-card"
                >
                  <div class="split-row-top">
                    <span class="split-row-index">#{{ idx + 1 }}</span>
                    <button
                      v-if="splitRows.length > 2"
                      type="button"
                      class="split-delete-btn"
                      :aria-label="t('splits.removeSplit')"
                      @click="removeSplitRow(idx)"
                    >
                      <Trash2 :size="14" />
                    </button>
                  </div>

                  <div class="split-row-grid">
                    <div class="split-cat-select">
                      <AppSelect
                        v-model="row.categoryId"
                        :options="categoryOptions"
                        :aria-label="t('quickAdd.category')"
                      />
                    </div>
                    <div class="split-amount-wrap">
                      <input
                        v-model="row.amountStr"
                        type="text"
                        inputmode="decimal"
                        class="split-amount-input"
                        placeholder="0.00"
                      />
                    </div>
                  </div>

                  <!-- Subcategory pills for this split if available -->
                  <div
                    v-if="getSubcategoriesForCategory(row.categoryId).length"
                    class="split-subcat-pills"
                  >
                    <button
                      type="button"
                      class="subcat-pill subcat-pill--compact"
                      :class="{ 'subcat-pill--active': !row.subcategoryId }"
                      @click="row.subcategoryId = ''; tickFeedback()"
                    >
                      {{ t('quickAdd.subcategoryNone') }}
                    </button>
                    <button
                      v-for="sub in getSubcategoriesForCategory(row.categoryId)"
                      :key="sub.id"
                      type="button"
                      class="subcat-pill subcat-pill--compact"
                      :class="{ 'subcat-pill--active': row.subcategoryId === sub.id }"
                      @click="row.subcategoryId = sub.id; tickFeedback()"
                    >
                      {{ sub.name }}
                    </button>
                  </div>

                  <!-- Quick fill remaining for this split row -->
                  <div v-if="splitRemainder !== 0" class="split-row-fill">
                    <button
                      type="button"
                      class="fill-rem-btn"
                      @click="fillRemaining(idx)"
                    >
                      {{ t('splits.fillRemaining') }}
                    </button>
                  </div>
                </div>

                <div class="split-controls">
                  <button
                    type="button"
                    class="add-split-btn"
                    @click="addSplitRow"
                  >
                    <Plus :size="14" />
                    <span>{{ t('splits.addSplit') }}</span>
                  </button>

                  <div
                    class="split-summary-badge"
                    :class="splitRemainder === 0 ? 'split-badge--ok' : 'split-badge--warn'"
                  >
                    <span v-if="splitRemainder === 0">
                      ✓ {{ t('splits.allocated') }}: {{ formatSplitMoney(allocatedSplitsTotal) }}
                    </span>
                    <span v-else>
                      {{ t('splits.remaining') }}: {{ formatSplitMoney(splitRemainder) }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Subcategories Chips (Single Mode Only) -->
            <div v-if="type !== 'transfer' && !isSplit && activeSubcategories.length" class="field">
              <span>{{ t('quickAdd.subcategoryOptional') }}</span>
              <div class="subcat-pills">
                <button
                  type="button"
                  class="subcat-pill"
                  :class="{ 'subcat-pill--active': !subcategoryId }"
                  @click="subcategoryId = ''; tickFeedback()"
                >
                  {{ t('quickAdd.subcategoryNone') }}
                </button>
                <button
                  v-for="sub in activeSubcategories"
                  :key="sub.id"
                  type="button"
                  class="subcat-pill"
                  :class="{ 'subcat-pill--active': subcategoryId === sub.id }"
                  :style="{ '--sub-color': activeCategory?.color }"
                  @click="subcategoryId = sub.id; tickFeedback()"
                >
                  {{ sub.name }}
                </button>
              </div>
            </div>

            <!-- Date -->
            <label class="field">
              <span>{{ t('quickAdd.date') }}</span>
              <button type="button" class="date-picker-btn" @click="openDatePicker">
                <Calendar :size="16" class="date-icon" />
                <span>{{ dateText }}</span>
              </button>
            </label>

            <!-- Note -->
            <label class="field">
              <span>{{ t('quickAdd.noteOptional') }}</span>
              <input
                v-model="note"
                type="text"
                maxlength="120"
                :placeholder="t('quickAdd.notePlaceholder')"
              />
            </label>

            <!-- Recurring Monthly Switch -->
            <div v-if="showRepeat" class="repeat-row">
              <span class="repeat-label">{{ t('recurring.repeatMonthly') }}</span>
              <button
                type="button"
                class="switch"
                :class="{ 'switch--on': repeatMonthly }"
                role="switch"
                :aria-checked="repeatMonthly"
                :aria-label="t('recurring.repeatMonthly')"
                @click="repeatMonthly = !repeatMonthly; tickFeedback()"
              />
            </div>

            <!-- Day of Month (if recurring) -->
            <label v-if="showRepeat && repeatMonthly" class="field">
              <span>{{ t('recurring.dayOfMonth') }}</span>
              <AppSelect
                v-model="dayOfMonth"
                :options="dayOptions"
                :aria-label="t('recurring.dayOfMonth')"
              />
            </label>

            <p v-if="amountPreview" id="amount-preview" class="amount-preview" role="status" aria-live="polite">
              = {{ amountPreview }}
            </p>

            <p v-if="error" class="error-msg" role="alert">{{ error }}</p>

            <!-- Actions -->
            <div class="form-actions">
              <button
                v-if="ui.editingTx"
                type="button"
                class="delete-btn"
                :disabled="saving"
                @click="confirmDeleteOpen = true"
              >
                {{ t('common.delete') }}
              </button>
              <button type="button" class="cancel-btn" @click="ui.closeAdd()">
                {{ t('common.cancel') }}
              </button>
              <AppButton
                type="submit"
                :disabled="saving || parsedAmount <= 0"
              >
                {{ saving ? t('quickAdd.saving') : ui.editingTx ? t('quickAdd.saveChanges') : t('common.save') }}
              </AppButton>
            </div>
          </form>
  </BottomSheet>

  <CategoryFormSheet
    :open="catFormOpen"
    :category="catToEdit"
    :default-kind="type === 'income' ? 'income' : 'expense'"
    @close="catFormOpen = false"
    @saved="onCategorySaved"
  />

  <DatePickerModal
    v-model="date"
    :open="datePickerOpen"
    @close="datePickerOpen = false"
  />

  <ConfirmSheet
    :open="confirmDeleteOpen"
    :title="t('common.delete')"
    :message="t('activity.deleteConfirm')"
    :confirm-label="t('common.delete')"
    destructive
    @confirm="remove"
    @close="confirmDeleteOpen = false"
  />

  <ReceiptScannerModal
    :open="receiptScannerOpen"
    @close="receiptScannerOpen = false"
    @apply="onReceiptApplied"
  />
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
}

.modal-card {
  width: 100%;
  max-width: 440px;
  max-height: min(90dvh, 680px);
  background: var(--color-surface);
  border-radius: var(--radius-xl);
  padding: var(--space-5);
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  overflow-y: auto;
  scrollbar-width: none;
  border: 1px solid var(--color-outline-variant);
  animation: scaleSpring var(--duration-entrance) var(--ease-standard) both;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.modal-title {
  font-family: var(--font-display);
  font-size: var(--text-title);
  font-weight: 500;
  margin: 0;
  color: var(--color-on-surface);
}

.icon-btn {
  background: none;
  border: none;
  color: var(--color-muted);
  cursor: pointer;
  padding: var(--space-1);
  border-radius: var(--radius-full);
  display: grid;
  place-items: center;
  transition: background var(--duration-fast), color var(--duration-fast);
}

.icon-btn:hover {
  background: var(--color-surface-container);
  color: var(--color-on-surface);
}

.modal-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.type-and-scan-bar {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.scan-receipt-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  color: var(--color-primary);
  font-size: var(--text-label);
  font-weight: 500;
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-standard), background var(--duration-fast) var(--ease-standard);
}

.scan-receipt-pill:active {
  transform: scale(0.98);
}

.scan-pill-icon {
  width: 16px;
  height: 16px;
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
  font-size: var(--text-label);
  color: var(--color-muted);
  background: transparent;
  border: none;
  cursor: pointer;
  transition:
    background var(--duration-fast) var(--ease-standard),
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

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.field span {
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-muted);
}

.field-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.add-cat-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-primary);
  background: var(--color-primary-container);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  border: none;
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-standard), filter var(--duration-fast) var(--ease-standard);
}

.add-cat-btn:hover {
  filter: brightness(0.96);
}

.add-cat-btn:active {
  transform: scale(0.98);
}

.field input,
.date-picker-btn {
  width: 100%;
  min-height: 44px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-outline-variant);
  background: var(--color-surface-container);
  color: var(--color-on-surface);
  font-size: var(--text-body);
  text-align: left;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  cursor: pointer;
  transition: border-color var(--duration-fast), background var(--duration-fast), box-shadow var(--duration-fast);
}

.field input.amount-input {
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 500;
}

.field input.amount-input--valid {
  border-color: var(--color-success);
}

.field input.amount-input--valid:focus {
  border-color: var(--color-success);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-success) 20%, transparent);
}

.field input.amount-input--invalid,
.field input.amount-input--invalid:focus {
  border-color: var(--color-error);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-error) 18%, transparent);
}

.field input:focus,
.date-picker-btn:hover {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 18%, transparent);
}

.date-icon {
  color: var(--color-primary);
  flex-shrink: 0;
}

.subcat-pills {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  overflow-x: auto;
  padding: var(--space-1) 0;
}

.subcat-pill {
  min-height: 32px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-muted);
  transition: transform var(--duration-fast) var(--ease-standard),
              background var(--duration-fast) var(--ease-standard),
              border-color var(--duration-fast) var(--ease-standard),
              color var(--duration-fast) var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .subcat-pill:hover {
    background: var(--color-surface-container-high);
    color: var(--color-on-surface);
  }
}

.subcat-pill:active {
  transform: scale(0.98);
}

.subcat-pill--active {
  background: color-mix(in srgb, var(--sub-color, var(--color-primary)) 12%, var(--color-surface));
  border-color: var(--sub-color, var(--color-primary));
  color: var(--sub-color, var(--color-primary));
  font-weight: 600;
}

.repeat-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-1) 0;
}

.repeat-label {
  font-size: var(--text-caption);
  font-weight: 600;
  color: var(--color-muted);
}

.switch {
  width: 44px;
  height: 24px;
  border-radius: var(--radius-full);
  background: var(--color-surface-container-highest);
  position: relative;
  border: none;
  cursor: pointer;
  transition: background var(--duration-fast);
}

.switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--color-on-primary);
  transition: transform var(--duration-fast);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
}

.switch--on {
  background: var(--color-primary);
}

.switch--on::after {
  transform: translateX(20px);
}

.amount-preview {
  margin-top: calc(var(--space-2) * -1);
  font-size: var(--text-caption);
  font-weight: 600;
  color: var(--color-primary);
  font-variant-numeric: tabular-nums;
}

.error-msg {
  color: var(--color-error);
  font-size: var(--text-caption);
  margin: 0;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: var(--space-3);
  margin-top: var(--space-2);
}

.delete-btn {
  margin-right: auto;
  background: transparent;
  border: none;
  color: var(--color-error);
  font-weight: 600;
  font-size: var(--text-label);
  cursor: pointer;
  padding: 8px 4px;
  transition: opacity var(--duration-fast);
}

.delete-btn:hover {
  opacity: 0.8;
}

.cancel-btn {
  background: transparent;
  border: none;
  color: var(--color-muted);
  font-weight: 600;
  font-size: var(--text-label);
  cursor: pointer;
  padding: 8px 12px;
  border-radius: var(--radius-full);
  transition: color var(--duration-fast), background var(--duration-fast);
}

.cancel-btn:hover {
  color: var(--color-on-surface);
  background: var(--color-surface-container);
}

.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity var(--duration-normal) var(--ease-standard);
}

.modal-fade-enter-active .modal-card,
.modal-fade-leave-active .modal-card {
  transition: transform var(--duration-normal) var(--ease-emphasized);
}

.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}

.modal-fade-enter-from .modal-card,
.modal-fade-leave-to .modal-card {
  transform: scale(0.94);
}

.cat-header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
}

.split-toggle-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-on-surface-variant);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-standard),
              color var(--duration-fast) var(--ease-standard),
              border-color var(--duration-fast) var(--ease-standard);
}

.split-toggle-btn:hover {
  background: var(--color-surface-container-high);
  color: var(--color-on-surface);
}

.split-toggle-btn--active {
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: var(--color-primary);
  border-color: var(--color-primary);
}

.split-builder {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-1);
}

.split-row-card {
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  border-radius: var(--radius-md);
  padding: var(--space-2) var(--space-3);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.split-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.split-row-index {
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-muted);
}

.split-delete-btn {
  background: none;
  border: none;
  color: var(--color-muted);
  cursor: pointer;
  padding: 4px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: color var(--duration-fast);
}

.split-delete-btn:hover {
  color: var(--color-error);
}

.split-row-grid {
  display: grid;
  grid-template-columns: 1fr 110px;
  gap: var(--space-2);
  align-items: center;
}

.split-amount-input {
  width: 100%;
  min-height: 42px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-md);
  border: 1.5px solid var(--color-outline-variant);
  background: var(--color-surface);
  color: var(--color-on-surface);
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 600;
  text-align: right;
}

.split-subcat-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding: 2px 0;
}

.subcat-pill--compact {
  min-height: 26px;
  padding: 0 8px;
  font-size: 0.7rem;
}

.split-row-fill {
  display: flex;
  justify-content: flex-end;
}

.fill-rem-btn {
  background: none;
  border: none;
  color: var(--color-primary);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  transition: background var(--duration-fast);
}

.fill-rem-btn:hover {
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
}

.split-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 4px;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.add-split-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  background: var(--color-surface-container);
  border: 1px dashed var(--color-outline-variant);
  border-radius: var(--radius-sm);
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-primary);
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-standard), border-color var(--duration-fast) var(--ease-standard);
}

.add-split-btn:hover {
  background: var(--color-surface-container-high);
  border-color: var(--color-primary);
}

.split-summary-badge {
  font-size: var(--text-caption);
  font-weight: 500;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-xs);
  display: inline-flex;
  align-items: center;
}

.split-badge--ok {
  background: color-mix(in srgb, var(--color-income) 12%, transparent);
  color: var(--color-income);
}

.split-badge--warn {
  background: color-mix(in srgb, var(--color-warning) 14%, transparent);
  color: var(--color-warning);
}
</style>
