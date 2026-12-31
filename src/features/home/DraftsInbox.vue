<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Inbox,
  MessageSquarePlus,
  Plus,
  Trash2,
  X,
} from '@lucide/vue'
import MoneyText from '@/components/ui/MoneyText.vue'
import { useDraftsStore } from '@/stores/drafts'
import { useCategoriesStore } from '@/stores/categories'
import { useUiStore } from '@/stores/ui'
import { useBackToClose } from '@/lib/backStack'
import { parseBankNotification } from '@/services/smsParser'
import { tickFeedback, successFeedback, warningFeedback } from '@/services/native/haptics'
import type { DraftTransaction } from '@/types/finance'

const { t } = useI18n()
const draftsStore = useDraftsStore()
const categories = useCategoriesStore()
const ui = useUiStore()

const isExpanded = ref(true)
const pasteModalOpen = ref(false)
const rawInput = ref('')
const senderInput = ref('')
const pasteError = ref('')

watch(pasteModalOpen, (isOpen, wasOpen) => {
  if (isOpen && !wasOpen) ui.registerModalOpen()
  else if (!isOpen && wasOpen) ui.registerModalClose()
})

onUnmounted(() => {
  if (pasteModalOpen.value) {
    ui.registerModalClose()
  }
})

useBackToClose(
  () => pasteModalOpen.value,
  () => closePasteModal(),
)

onMounted(async () => {
  if (!draftsStore.loaded) {
    await draftsStore.loadDrafts()
  }
})

const pendingCount = computed(() => draftsStore.drafts.length)

function getCategoryName(catId?: string): string {
  if (!catId) return t('quickAdd.uncategorized') || 'Uncategorized'
  return categories.byId(catId)?.name ?? (t('quickAdd.uncategorized') || 'Uncategorized')
}

function getCategoryColor(catId?: string): string {
  if (!catId) return 'var(--color-outline)'
  return categories.byId(catId)?.color ?? 'var(--color-outline)'
}

async function handleConfirm(draft: DraftTransaction) {
  await draftsStore.confirmDraft(draft.id)
  void successFeedback()
}

async function handleDiscard(draft: DraftTransaction) {
  await draftsStore.discardDraft(draft.id)
  void warningFeedback()
}

function openPasteModal() {
  pasteError.value = ''
  rawInput.value = ''
  senderInput.value = ''
  pasteModalOpen.value = true
  void tickFeedback()
}

function closePasteModal() {
  pasteModalOpen.value = false
  void tickFeedback()
}

async function parseAndAdd() {
  pasteError.value = ''
  if (!rawInput.value.trim()) {
    pasteError.value = t('home.pasteErrorEmpty', 'Please paste a bank notification or SMS text')
    return
  }

  const parsed = parseBankNotification(rawInput.value, senderInput.value || undefined)
  if (!parsed) {
    pasteError.value = t('home.pasteErrorInvalid', 'Could not detect an amount or bank transaction in this text')
    return
  }

  await draftsStore.ingestBankMessage(parsed)
  pasteModalOpen.value = false
  void successFeedback()
}

function loadSample(sampleType: 'alif' | 'chase' | 'tinkoff') {
  if (sampleType === 'alif') {
    senderInput.value = 'Alif Bank'
    rawInput.value = 'Pokupka: 78.50 TJS v "Paykar Supermarket". Balans: 350.00 TJS'
  } else if (sampleType === 'chase') {
    senderInput.value = 'Chase Alert'
    rawInput.value = 'Chase: Your debit card was charged $34.20 at WHOLE FOODS MARKET.'
  } else if (sampleType === 'tinkoff') {
    senderInput.value = 'T-Bank'
    rawInput.value = 'Pokupka 850 RUB v Yandex Go. Karta *4821. Balans: 14200 RUB'
  }
  pasteError.value = ''
  void tickFeedback()
}
</script>

<template>
  <section v-if="pendingCount > 0" class="drafts-inbox-section">
    <!-- Main Inbox Card -->
    <div class="drafts-card">
      <div class="drafts-header">
        <button
          type="button"
          class="header-left header-toggle"
          @click="isExpanded = !isExpanded; tickFeedback()"
        >
          <div class="inbox-icon-wrap">
            <Inbox :size="18" class="inbox-icon" />
          </div>
          <div>
            <h3 class="inbox-title">
              {{ t('home.draftsTitle') || 'Bank Message Inbox' }}
              <span class="count-badge">{{ pendingCount }}</span>
            </h3>
            <p class="inbox-subtitle">
              {{ t('home.draftsSubtitle') || '1-tap confirm or dismiss detected bank transactions' }}
            </p>
          </div>
        </button>

        <div class="header-actions">
          <button
            type="button"
            class="icon-btn-ghost"
            :title="t('home.addDraft') || 'Paste SMS'"
            @click="openPasteModal"
          >
            <Plus :size="16" />
          </button>
          <button
            type="button"
            class="icon-btn-ghost"
            :aria-label="isExpanded ? t('common.collapse') : t('common.expand')"
            @click="isExpanded = !isExpanded; tickFeedback()"
          >
            <ChevronUp v-if="isExpanded" :size="18" />
            <ChevronDown v-else :size="18" />
          </button>
        </div>
      </div>

      <!-- Drafts List -->
      <div v-if="isExpanded" class="drafts-list">
        <div
          v-for="draft in draftsStore.drafts"
          :key="draft.id"
          class="draft-item"
        >
          <div class="draft-meta">
            <div class="draft-top-row">
              <span class="source-tag">
                {{ draft.rawSender || (draft.source === 'sms' ? 'SMS' : 'Push') }}
              </span>
              <span class="draft-date">{{ draft.date }}</span>
            </div>

            <p class="draft-note">{{ draft.note }}</p>

            <div class="draft-category-row">
              <span class="cat-pill">
                <span class="cat-dot" :style="{ background: getCategoryColor(draft.categoryId) }" />
                {{ getCategoryName(draft.categoryId) }}
              </span>
            </div>
          </div>

          <div class="draft-amount-col">
            <div class="amount-wrap" :class="draft.type">
              <MoneyText :amount="draft.amount" :signed="draft.type" size="md" />
            </div>

            <div class="draft-actions">
              <button
                type="button"
                class="btn-confirm"
                :title="t('common.confirm') || 'Confirm'"
                @click="handleConfirm(draft)"
              >
                <Check :size="16" />
                <span>{{ t('common.confirm') || 'Confirm' }}</span>
              </button>

              <button
                type="button"
                class="btn-discard"
                :title="t('common.discard') || 'Discard'"
                @click="handleDiscard(draft)"
              >
                <Trash2 :size="15" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Compact Paste SMS trigger button when no drafts pending -->
  <div v-else class="compact-inbox-trigger">
    <button type="button" class="ingest-trigger-btn" @click="openPasteModal">
      <MessageSquarePlus :size="14" class="ingest-icon" />
      <span>{{ t('home.pasteBankSms') || 'Ingest Bank SMS / Push' }}</span>
    </button>
  </div>

  <!-- Paste / Ingest Modal -->
  <Teleport to="body">
    <div v-if="pasteModalOpen" class="modal-backdrop" @click="closePasteModal">
      <div class="modal-card" @click.stop>
        <div class="modal-head">
          <div class="head-title">
            <MessageSquarePlus :size="18" class="ingest-icon" />
            <h4>{{ t('home.pasteBankSms') || 'Ingest Bank SMS / Notification' }}</h4>
          </div>
          <button type="button" class="close-btn" :aria-label="t('common.close')" @click="closePasteModal">
            <X :size="18" />
          </button>
        </div>

        <p class="modal-desc">
          {{ t('home.pasteBankDesc', 'Paste raw text copied from your bank push or SMS. WhereDidItGo parses the amount, merchant, and category locally on your device.') }}
        </p>

        <div class="sample-pills">
          <span class="sample-label">{{ t('home.trySample', 'Try sample:') }}</span>
          <button type="button" class="sample-btn" @click="loadSample('alif')">Alif Bank (TJS)</button>
          <button type="button" class="sample-btn" @click="loadSample('chase')">Chase ($ USD)</button>
          <button type="button" class="sample-btn" @click="loadSample('tinkoff')">T-Bank (₽ RUB)</button>
        </div>

        <div class="input-group">
          <label>{{ t('home.senderLabel', 'Sender / Bank Name (Optional)') }}</label>
          <input
            v-model="senderInput"
            type="text"
            placeholder="e.g. Alif Bank, Chase, Eskhata"
            class="text-input"
          />
        </div>

        <div class="input-group">
          <label>{{ t('home.smsBodyLabel', 'Notification / SMS Body') }}</label>
          <textarea
            v-model="rawInput"
            rows="3"
            placeholder="e.g. Pokupka: 45.00 TJS v 'Paykar'. Balans: 120 TJS"
            class="textarea-input"
          />
        </div>

        <p v-if="pasteError" class="error-msg">{{ pasteError }}</p>

        <div class="modal-foot">
          <button type="button" class="btn-secondary" @click="closePasteModal">
            {{ t('common.cancel') || 'Cancel' }}
          </button>
          <button type="button" class="btn-primary" @click="parseAndAdd">
            <Plus :size="16" />
            {{ t('home.parseAndDraft') || 'Parse & Add to Inbox' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.drafts-inbox-section {
  margin: 0;
}

.drafts-card {
  border-radius: var(--radius-lg);
  padding: var(--space-4);
  border: 1px solid var(--color-outline-variant);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}

.drafts-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.header-toggle {
  flex: 1;
  min-width: 0;
  text-align: left;
  cursor: pointer;
}

.header-left {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.inbox-icon-wrap {
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: var(--radius-sm);
  background: var(--color-surface-container);
  color: var(--color-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.inbox-title {
  font-size: var(--text-body);
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--color-on-surface);
  margin: 0;
}

.count-badge {
  font-size: var(--text-caption);
  padding: 2px var(--space-2);
  border-radius: var(--radius-xs);
  background: var(--color-primary-container);
  color: var(--color-on-primary-container);
  font-weight: 500;
}

.inbox-subtitle {
  font-size: var(--text-caption);
  color: var(--color-muted);
  margin: 0;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

.icon-btn-ghost {
  background: transparent;
  border: none;
  color: var(--color-muted);
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.drafts-list {
  margin-top: var(--space-3);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.draft-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
}

.draft-meta {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  flex: 1;
  min-width: 0;
}

.draft-top-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.source-tag {
  font-size: 11px;
  font-weight: 500;
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  padding: 2px var(--space-2);
  border-radius: var(--radius-xs);
  color: var(--color-primary);
}

.draft-date {
  font-size: var(--text-caption);
  color: var(--color-muted);
}

.draft-note {
  font-size: var(--text-label);
  font-weight: 500;
  color: var(--color-on-surface);
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.draft-category-row {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

.cat-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: 11px;
  color: var(--color-on-surface-variant);
}

.cat-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.draft-amount-col {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--space-2);
  margin-left: var(--space-3);
}

.amount-wrap {
  font-weight: 600;
}

.amount-wrap.expense {
  color: var(--color-expense);
}

.amount-wrap.income {
  color: var(--color-income);
}

.draft-actions {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

.btn-confirm {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  background: var(--color-primary);
  color: var(--color-on-primary);
  border: none;
  border-radius: var(--radius-xs);
  padding: var(--space-1) var(--space-2);
  font-size: var(--text-caption);
  font-weight: 500;
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-standard), opacity var(--duration-fast) var(--ease-standard);
}

.btn-confirm:active {
  transform: scale(0.98);
}

.btn-discard {
  background: color-mix(in srgb, var(--color-error) 12%, transparent);
  color: var(--color-error);
  border: none;
  border-radius: var(--radius-xs);
  padding: var(--space-1) var(--space-2);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-discard:active {
  transform: scale(0.98);
}

.compact-inbox-trigger {
  display: flex;
  justify-content: center;
}

.ingest-trigger-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-md);
  font-size: var(--text-caption);
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  color: var(--color-on-surface-variant);
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-standard), color var(--duration-fast) var(--ease-standard);
}

.ingest-trigger-btn:hover {
  background: var(--color-surface-container);
  color: var(--color-on-surface);
}

.ingest-icon {
  color: var(--color-primary);
}

/* Modal styles */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 999;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
}

.modal-card {
  width: 100%;
  max-width: 440px;
  border-radius: var(--radius-lg);
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  box-shadow: var(--shadow-lg);
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-2);
}

.head-title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.head-title h4 {
  font-size: var(--text-body);
  font-weight: 500;
  margin: 0;
  color: var(--color-on-surface);
}

.close-btn {
  background: transparent;
  border: none;
  color: var(--color-muted);
  cursor: pointer;
}

.modal-desc {
  font-size: var(--text-label);
  color: var(--color-on-surface-variant);
  line-height: 1.45;
  margin-bottom: var(--space-3);
}

.sample-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  margin-bottom: var(--space-3);
}

.sample-label {
  font-size: var(--text-caption);
  color: var(--color-muted);
}

.sample-btn {
  font-size: var(--text-caption);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-xs);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  color: var(--color-primary);
  cursor: pointer;
}

.input-group {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin-bottom: var(--space-3);
}

.input-group label {
  font-size: var(--text-caption);
  color: var(--color-on-surface-variant);
}

.text-input,
.textarea-input {
  width: 100%;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  color: var(--color-on-surface);
  font-size: var(--text-label);
  outline: none;
  box-sizing: border-box;
}

.text-input:focus,
.textarea-input:focus {
  border-color: var(--color-primary);
}

.error-msg {
  color: var(--color-error);
  font-size: var(--text-caption);
  margin-bottom: var(--space-2);
}

.modal-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.btn-secondary {
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  background: transparent;
  border: 1px solid var(--color-outline-variant);
  color: var(--color-on-surface-variant);
  font-size: var(--text-label);
  cursor: pointer;
}

.btn-primary {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-sm);
  background: var(--color-primary);
  border: none;
  color: var(--color-on-primary);
  font-size: var(--text-label);
  font-weight: 500;
  cursor: pointer;
}
</style>
