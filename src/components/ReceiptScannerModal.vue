<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Camera,
  Check,
  FileText,
  Image as ImageIcon,
  RotateCcw,
  Store,
  X,
} from '@lucide/vue'
import AppButton from '@/components/ui/AppButton.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import { scanReceiptImage, type OcrProgress } from '@/services/receiptOcr'
import { useCategoriesStore } from '@/stores/categories'
import { useSettingsStore } from '@/stores/settings'
import { confirmFeedback, errorFeedback, successFeedback, tickFeedback } from '@/services/native/haptics'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
  apply: [data: { amount: number; merchant: string; date: string; categoryId?: string }]
}>()

const { t } = useI18n()
const categories = useCategoriesStore()
const settings = useSettingsStore()

const cameraInput = ref<HTMLInputElement | null>(null)
const galleryInput = ref<HTMLInputElement | null>(null)

type ScanState = 'idle' | 'scanning' | 'result' | 'error'
const state = ref<ScanState>('idle')

const scanProgress = ref(0)
const scanStepText = ref('')
const previewImage = ref<string | null>(null)

// Parsed / Editable Results
const editedMerchant = ref('')
const editedAmountStr = ref('')
const editedDate = ref('')
const selectedCategoryId = ref<string | undefined>(undefined)
const rawExtractedText = ref('')

function resetState() {
  state.value = 'idle'
  scanProgress.value = 0
  scanStepText.value = ''
  previewImage.value = null
  editedMerchant.value = ''
  editedAmountStr.value = ''
  editedDate.value = ''
  selectedCategoryId.value = undefined
  rawExtractedText.value = ''
  if (cameraInput.value) cameraInput.value.value = ''
  if (galleryInput.value) galleryInput.value.value = ''
}

function onClose() {
  resetState()
  emit('close')
}

function triggerCamera() {
  void tickFeedback()
  settings.allowSystemPicker()
  cameraInput.value?.click()
}

function triggerGallery() {
  void tickFeedback()
  settings.allowSystemPicker()
  galleryInput.value?.click()
}

async function handleFileSelect(e: Event) {
  settings.systemPickerClosed()
  const target = e.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return

  state.value = 'scanning'
  scanProgress.value = 0.05
  scanStepText.value = t('quickAdd.scanReceiptAnalyzing')
  void confirmFeedback()

  try {
    const result = await scanReceiptImage(
      file,
      categories.expense,
      (p: OcrProgress) => {
        scanProgress.value = p.progress
        if (p.status === 'preprocessing') scanStepText.value = 'Optimizing image contrast…'
        else if (p.status === 'recognizing') scanStepText.value = 'Reading receipt characters…'
        else if (p.status === 'parsing') scanStepText.value = 'Extracting amount & store name…'
      },
    )

    previewImage.value = result.previewUrl
    rawExtractedText.value = result.rawText

    const p = result.parsed
    editedMerchant.value = p.merchant || 'Store'
    editedAmountStr.value = p.amount > 0 ? (p.amount / 100).toFixed(2) : ''
    editedDate.value = p.date
    selectedCategoryId.value = p.suggestedCategoryId

    state.value = 'result'
    void successFeedback()
  } catch (err) {
    console.error('[ReceiptScanner] OCR failed:', err)
    state.value = 'error'
    void errorFeedback()
  }
}

function applyToTransaction() {
  const numericAmount = parseFloat(editedAmountStr.value.replace(',', '.'))
  const minorAmount = Number.isFinite(numericAmount) && numericAmount > 0
    ? Math.round(numericAmount * 100)
    : 0

  emit('apply', {
    amount: minorAmount,
    merchant: editedMerchant.value.trim() || 'Store',
    date: editedDate.value || new Date().toISOString().slice(0, 10),
    categoryId: selectedCategoryId.value,
  })

  void successFeedback()
  onClose()
}
</script>

<template>
  <BottomSheet :open="open" :title="t('quickAdd.scanReceipt')" @close="onClose">
    <div class="receipt-scanner-container">
      <!-- Hidden file inputs for Camera & Gallery -->
      <input
        ref="cameraInput"
        type="file"
        accept="image/*"
        capture="environment"
        class="hidden-input"
        @change="handleFileSelect"
        @cancel="settings.systemPickerClosed()"
      />
      <input
        ref="galleryInput"
        type="file"
        accept="image/*"
        class="hidden-input"
        @change="handleFileSelect"
        @cancel="settings.systemPickerClosed()"
      />

      <!-- STATE: IDLE (Choose Capture Mode) -->
      <div v-if="state === 'idle'" class="idle-view">
        <div class="scanner-hero">
          <div class="hero-icon-bubble">
            <Camera class="hero-icon" />
          </div>
          <h3 class="hero-title">{{ t('quickAdd.scanReceipt') }}</h3>
          <p class="hero-desc">
            {{ t('quickAdd.scanReceiptSubtitle') }}
          </p>
        </div>

        <div class="action-grid">
          <button type="button" class="action-card primary" @click="triggerCamera">
            <div class="action-icon-box">
              <Camera class="action-icon" />
            </div>
            <div class="action-meta">
              <span class="action-label">{{ t('quickAdd.scanReceiptCamera') }}</span>
              <span class="action-sub">Snap photo with camera</span>
            </div>
          </button>

          <button type="button" class="action-card secondary" @click="triggerGallery">
            <div class="action-icon-box">
              <ImageIcon class="action-icon" />
            </div>
            <div class="action-meta">
              <span class="action-label">{{ t('quickAdd.scanReceiptGallery') }}</span>
              <span class="action-sub">Select from album / files</span>
            </div>
          </button>
        </div>
      </div>

      <!-- STATE: SCANNING (Animated Optical Viewfinder) -->
      <div v-else-if="state === 'scanning'" class="scanning-view">
        <div class="scanner-viewfinder">
          <div class="viewfinder-frame">
            <div class="corner top-left"></div>
            <div class="corner top-right"></div>
            <div class="corner bottom-left"></div>
            <div class="corner bottom-right"></div>
            <!-- Laser scan beam line -->
            <div class="laser-beam"></div>
            <FileText class="viewfinder-icon" />
          </div>
        </div>

        <div class="scanning-status">
          <h4 class="status-title">{{ t('quickAdd.scanReceiptAnalyzing') }}</h4>
          <p class="status-sub">{{ scanStepText }}</p>
          <div class="progress-track">
            <div
              class="progress-fill"
              :style="{ width: `${Math.round(scanProgress * 100)}%` }"
            ></div>
          </div>
          <span class="progress-num">{{ Math.round(scanProgress * 100) }}%</span>
        </div>
      </div>

      <!-- STATE: RESULT (Extracted Data & Confirmation) -->
      <div v-else-if="state === 'result'" class="result-view">
        <div class="result-header">
          <div class="success-badge">
            <Check class="badge-icon" />
            <span>{{ t('quickAdd.scanReceiptDetected') }}</span>
          </div>
          <button type="button" class="retake-btn" @click="resetState">
            <RotateCcw class="retake-icon" />
            <span>{{ t('quickAdd.scanReceiptRetake') }}</span>
          </button>
        </div>

        <!-- Form fields to review and edit -->
        <div class="extracted-card">
          <!-- Total Amount Field -->
          <div class="field-row">
            <label class="field-label">{{ t('quickAdd.scanReceiptTotal') }}</label>
            <div class="amount-input-box">
              <span class="curr-sign">{{ settings.currencySymbol }}</span>
              <input
                v-model="editedAmountStr"
                type="text"
                inputmode="decimal"
                class="field-input amount-val"
                placeholder="0.00"
              />
            </div>
          </div>

          <!-- Merchant Field -->
          <div class="field-row">
            <label class="field-label">{{ t('quickAdd.scanReceiptStore') }}</label>
            <div class="input-with-icon">
              <Store class="input-icon" />
              <input
                v-model="editedMerchant"
                type="text"
                class="field-input text-val"
                placeholder="Store Name"
              />
            </div>
          </div>

          <!-- Date Field -->
          <div class="field-row">
            <label class="field-label">{{ t('quickAdd.scanReceiptDate') }}</label>
            <input
              v-model="editedDate"
              type="date"
              class="field-input text-val"
            />
          </div>

          <!-- Category Selection -->
          <div class="field-row">
            <label class="field-label">{{ t('quickAdd.scanReceiptCategory') }}</label>
            <select v-model="selectedCategoryId" class="field-select">
              <option :value="undefined">-- Select Category --</option>
              <option
                v-for="cat in categories.expense"
                :key="cat.id"
                :value="cat.id"
              >
                {{ cat.name }}
              </option>
            </select>
          </div>
        </div>

        <!-- Apply Button -->
        <AppButton
          variant="filled"
          class="apply-btn"
          @click="applyToTransaction"
        >
          <Check class="btn-icon" />
          {{ t('quickAdd.scanReceiptUseData') }}
        </AppButton>
      </div>

      <!-- STATE: ERROR (Retry Screen) -->
      <div v-else-if="state === 'error'" class="error-view">
        <div class="error-bubble">
          <X class="error-icon" />
        </div>
        <h4 class="error-title">{{ t('quickAdd.scanReceiptError') }}</h4>
        <div class="error-actions">
          <AppButton variant="tonal" @click="resetState">
            <RotateCcw class="btn-icon" />
            {{ t('quickAdd.scanReceiptRetake') }}
          </AppButton>
        </div>
      </div>
    </div>
  </BottomSheet>
</template>

<style scoped>
.receipt-scanner-container {
  display: flex;
  flex-direction: column;
  padding: 0.5rem 1rem 1.5rem;
  min-height: 280px;
}

.hidden-input {
  display: none;
}

/* Idle View */
.idle-view {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 1rem 0;
}

.scanner-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-bottom: 1.5rem;
}

.hero-icon-bubble {
  position: relative;
  width: 64px;
  height: 64px;
  border-radius: var(--radius-lg);
  background: var(--color-surface-container);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: var(--space-4);
  border: 1px solid var(--color-outline-variant);
}

.hero-icon {
  width: 32px;
  height: 32px;
  color: var(--color-primary);
}

.hero-title {
  font-size: var(--text-title);
  font-weight: 500;
  color: var(--color-on-surface);
  margin: 0 0 var(--space-1);
}

.hero-desc {
  font-size: var(--text-body);
  color: var(--color-muted);
  margin: 0;
  max-width: 280px;
  line-height: 1.4;
}

.action-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-3);
  width: 100%;
}

.action-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--space-5) var(--space-3);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-outline-variant);
  background: var(--color-surface-container);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-standard),
              background-color var(--duration-fast) var(--ease-standard);
}

.action-card:active {
  transform: scale(0.98);
}

.action-card.primary {
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-surface-container));
  border-color: color-mix(in srgb, var(--color-primary) 28%, transparent);
}

.action-icon-box {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: var(--space-3);
}

.action-card.primary .action-icon-box {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-on-primary);
}

.action-icon {
  width: 20px;
  height: 20px;
}

.action-meta {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.action-label {
  font-weight: 500;
  font-size: var(--text-body);
  color: var(--color-on-surface);
  margin-bottom: var(--space-1);
}

.action-sub {
  font-size: var(--text-caption);
  color: var(--color-muted);
  text-align: center;
}

/* Scanning Viewfinder */
.scanning-view {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--space-6) 0 var(--space-4);
}

.scanner-viewfinder {
  position: relative;
  width: 140px;
  height: 140px;
  margin-bottom: var(--space-6);
}

.viewfinder-frame {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: var(--radius-lg);
  background: color-mix(in srgb, var(--color-primary) 6%, var(--color-surface-container));
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.viewfinder-icon {
  width: 52px;
  height: 52px;
  color: var(--color-primary);
  opacity: 0.35;
}

.corner {
  position: absolute;
  width: 16px;
  height: 16px;
  border: 2px solid var(--color-primary);
}

.corner.top-left {
  top: var(--space-1);
  left: var(--space-1);
  border-right: none;
  border-bottom: none;
  border-top-left-radius: var(--radius-xs);
}
.corner.top-right {
  top: var(--space-1);
  right: var(--space-1);
  border-left: none;
  border-bottom: none;
  border-top-right-radius: var(--radius-xs);
}
.corner.bottom-left {
  bottom: var(--space-1);
  left: var(--space-1);
  border-right: none;
  border-top: none;
  border-bottom-left-radius: var(--radius-xs);
}
.corner.bottom-right {
  bottom: var(--space-1);
  right: var(--space-1);
  border-left: none;
  border-top: none;
  border-bottom-right-radius: var(--radius-xs);
}

.laser-beam {
  position: absolute;
  top: 6px;
  left: var(--space-2);
  right: var(--space-2);
  height: 2px;
  background: var(--color-primary);
  opacity: 0.85;
  animation: scan-vertical 1.6s ease-in-out infinite alternate;
}

@keyframes scan-vertical {
  0% {
    transform: translateY(0);
  }
  100% {
    transform: translateY(126px);
  }
}

.scanning-status {
  width: 100%;
  max-width: 280px;
  text-align: center;
}

.status-title {
  font-size: var(--text-title);
  font-weight: 500;
  margin: 0 0 var(--space-1);
  color: var(--color-on-surface);
}

.status-sub {
  font-size: var(--text-label);
  color: var(--color-muted);
  margin: 0 0 var(--space-3);
}

.progress-track {
  width: 100%;
  height: 6px;
  background: var(--color-surface-container-high);
  border-radius: var(--radius-full);
  overflow: hidden;
  margin-bottom: var(--space-2);
}

.progress-fill {
  height: 100%;
  background: var(--color-primary);
  border-radius: var(--radius-full);
  transition: width var(--duration-normal) var(--ease-standard);
}

.progress-num {
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-primary);
}

/* Result View */
.result-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.success-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  background: color-mix(in srgb, var(--color-success) 12%, transparent);
  color: var(--color-success);
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-md);
  font-size: var(--text-label);
  font-weight: 500;
}

.badge-icon {
  width: 14px;
  height: 14px;
}

.retake-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  background: transparent;
  border: none;
  font-size: var(--text-label);
  color: var(--color-muted);
  cursor: pointer;
  padding: var(--space-1) var(--space-2);
}

.retake-icon {
  width: 14px;
  height: 14px;
}

.extracted-card {
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  border-radius: var(--radius-lg);
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.field-row {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.field-label {
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--color-muted);
}

.amount-input-box {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  border-radius: var(--radius-md);
  padding: var(--space-2) var(--space-3);
}

.curr-sign {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--color-primary);
}

.amount-val {
  font-size: 1.375rem;
  font-weight: 600;
  border: none;
  outline: none;
  width: 100%;
  color: var(--color-on-surface);
  background: transparent;
}

.input-with-icon {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  border-radius: var(--radius-md);
  padding: var(--space-2) var(--space-3);
}

.input-icon {
  width: 18px;
  height: 18px;
  color: var(--color-muted);
}

.field-input.text-val {
  border: none;
  outline: none;
  width: 100%;
  font-size: var(--text-body);
  color: var(--color-on-surface);
  background: transparent;
}

.field-select {
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  border-radius: var(--radius-md);
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-body);
  color: var(--color-on-surface);
  outline: none;
}

.apply-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  font-weight: 500;
  padding: var(--space-3);
  border-radius: var(--radius-md);
}

.btn-icon {
  width: 18px;
  height: 18px;
}

/* Error View */
.error-view {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: var(--space-8) 0;
}

.error-bubble {
  width: 56px;
  height: 56px;
  border-radius: var(--radius-lg);
  background: color-mix(in srgb, var(--color-error) 12%, transparent);
  color: var(--color-error);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: var(--space-4);
}

.error-icon {
  width: 28px;
  height: 28px;
}

.error-title {
  font-size: var(--text-body);
  color: var(--color-on-surface);
  max-width: 260px;
  margin: 0 0 var(--space-5);
  line-height: 1.4;
}
</style>
