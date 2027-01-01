<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, Check, Plus } from '@lucide/vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import BottomSheet from '@/components/ui/BottomSheet.vue'
import ConfirmSheet from '@/components/ui/ConfirmSheet.vue'
import IconByName from '@/components/ui/IconByName.vue'
import MoneyText from '@/components/ui/MoneyText.vue'
import { CATEGORY_COLORS } from '@/lib/categoryColors'
import { parseMoneyToMinor, isAmountText } from '@/lib/money'
import { useAccountsStore } from '@/stores/accounts'
import { usePremiumStore } from '@/stores/premium'
import { useSettingsStore } from '@/stores/settings'
import type { Account, AccountType } from '@/types/finance'

const { t } = useI18n()
const router = useRouter()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const premium = usePremiumStore()

const sheetOpen = ref(false)
const editing = ref<Account | null>(null)
const name = ref('')
const type = ref('checking')
const balanceStr = ref('')
const color = ref('#0b6e6a')

const types: AccountType[] = ['cash', 'checking', 'savings', 'credit', 'other']

const typeOptions = computed(() =>
  types.map((value) => ({
    value,
    label: t(`accountTypes.${value}`),
  })),
)

const typeIcons: Record<AccountType, string> = {
  cash: 'banknote',
  checking: 'wallet',
  savings: 'piggy-bank',
  credit: 'credit-card',
  other: 'circle',
}

const saving = ref(false)
const formError = ref('')

function openNew() {
  if (!premium.canAddAccount()) {
    premium.openPaywall(t('premium.limitAccountsReached'))
    return
  }
  editing.value = null
  name.value = ''
  type.value = 'checking'
  balanceStr.value = '0'
  color.value = '#0b6e6a'
  saving.value = false
  formError.value = ''
  sheetOpen.value = true
}

function openEdit(acc: Account) {
  editing.value = acc
  name.value = acc.name
  type.value = acc.type
  balanceStr.value = (acc.balance / 100).toFixed(2)
  color.value = acc.color
  saving.value = false
  formError.value = ''
  sheetOpen.value = true
}

async function save() {
  const balance = parseMoneyToMinor(balanceStr.value)
  if (saving.value) return
  if (!name.value.trim()) {
    formError.value = t('common.enterName')
    return
  }
  // An emptied balance on an account that has one would silently reset it to zero.
  if (!isAmountText(balanceStr.value) || (editing.value && !balanceStr.value.trim())) {
    formError.value = t('common.enterAmount')
    return
  }
  formError.value = ''
  saving.value = true
  if (editing.value) {
    await accounts.updateAccount(editing.value.id, {
      name: name.value.trim(),
      type: type.value as AccountType,
      balance,
      color: color.value,
    })
  } else {
    await accounts.addAccount({
      name: name.value,
      type: type.value as AccountType,
      balance,
      color: color.value,
      currency: settings.currency,
    })
  }
  sheetOpen.value = false
}

const archiveTarget = ref<Account | null>(null)

function askArchive() {
  archiveTarget.value = editing.value
}

async function archive() {
  const target = archiveTarget.value
  archiveTarget.value = null
  if (!target) return
  await accounts.archiveAccount(target.id)
  sheetOpen.value = false
}
</script>

<template>
  <div class="accounts">
    <header>
      <button type="button" class="back" :aria-label="t('common.back')" @click="router.back()">
        <ArrowLeft :size="22" />
      </button>
      <h1>{{ t('accounts.title') }}</h1>
      <button type="button" class="add" :aria-label="t('accounts.addAccount')" @click="openNew">
        <Plus :size="22" />
      </button>
    </header>

    <p class="total">
      {{ t('common.net') }}
      <strong><MoneyText :amount="accounts.totalBalance" /></strong>
    </p>

    <div class="list">
      <button
        v-for="acc in accounts.active"
        :key="acc.id"
        type="button"
        class="card surface-glass"
        @click="openEdit(acc)"
      >
        <span class="icon" :style="{ background: `color-mix(in srgb, ${acc.color} 22%, transparent)` }">
          <IconByName :name="typeIcons[acc.type]" :size="20" />
        </span>
        <span class="meta">
          <strong>{{ acc.name }}</strong>
          <span>
            {{ t(`accountTypes.${acc.type}`) }}
            <template v-if="acc.type === 'credit'"> · {{ t('accounts.owed') }}</template>
          </span>
        </span>
        <span class="bal"><MoneyText :amount="acc.balance" /></span>
      </button>
    </div>

    <BottomSheet
      :open="sheetOpen"
      :title="editing ? t('accounts.editAccount') : t('accounts.newAccount')"
      @close="sheetOpen = false"
    >
      <div class="sheet">
        <label class="field">
          <span>{{ t('accounts.name') }}</span>
          <input v-model="name" type="text" maxlength="40" />
        </label>
        <label class="field">
          <span>{{ t('accounts.type') }}</span>
          <AppSelect v-model="type" :options="typeOptions" :aria-label="t('accounts.type')" />
        </label>
        <label class="field">
          <span>{{ type === 'credit' ? t('accounts.owed') : t('accounts.balance') }}</span>
          <input
            v-model="balanceStr"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            placeholder="0.00"
          />
        </label>
        <p v-if="type === 'credit'" class="hint">{{ t('accounts.creditOwedHint') }}</p>
        <div class="field">
          <div class="field-head">
            <span>{{ t('accounts.color') }}</span>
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
              @click="color = c.hex"
            >
              <Check v-if="color.toLowerCase() === c.hex.toLowerCase()" :size="14" class="swatch-check" />
            </button>
            <label class="custom-color-swatch" :title="t('accounts.color')">
              <input v-model="color" type="color" class="native-color-input" />
              <span class="custom-color-plus">+</span>
            </label>
          </div>
        </div>
        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
        <AppButton block size="lg" :disabled="saving" @click="save">{{ t('common.save') }}</AppButton>
        <AppButton v-if="editing" variant="danger" block @click="askArchive">
          {{ t('accounts.archive') }}
        </AppButton>
      </div>
    </BottomSheet>

    <ConfirmSheet
      :open="Boolean(archiveTarget)"
      :title="t('accounts.archive')"
      :message="t('accounts.archiveConfirm', { name: archiveTarget?.name ?? '' })"
      :confirm-label="t('accounts.archive')"
      destructive
      @confirm="archive"
      @close="archiveTarget = null"
    />
  </div>
</template>

<style scoped>
.accounts {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

header {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: var(--space-2);
}

.back,
.add {
  width: var(--touch-min);
  height: var(--touch-min);
  display: grid;
  place-items: center;
  border-radius: var(--radius-full);
  background: var(--color-surface);
}

h1 {
  font-size: var(--text-headline);
  text-align: center;
}

.total {
  padding: var(--space-4);
  border-radius: var(--radius-lg);
  background: var(--color-primary-container);
  color: var(--color-on-primary-container);
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-weight: 500;
  box-shadow: var(--shadow-sm);
}

.total strong {
  font-family: var(--font-display);
  font-size: var(--text-title);
  font-weight: 600;
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.card {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: var(--space-3);
  align-items: center;
  width: 100%;
  padding: var(--space-4);
  border-radius: var(--radius-lg);
  text-align: left;
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-standard), transform var(--duration-fast) var(--ease-standard);
}

.card:hover {
  background: var(--color-surface-container);
}

.card:active {
  transform: scale(0.99);
}

.icon {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-sm);
  display: grid;
  place-items: center;
}

.meta {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.meta span {
  font-size: var(--text-caption);
  color: var(--color-muted);
}

.bal {
  font-variant-numeric: tabular-nums;
  font-weight: 650;
}

.sheet {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.field span {
  font-size: var(--text-label);
  font-weight: 600;
  color: var(--color-muted);
}

.field input {
  min-height: var(--touch-min);
  padding: 0 var(--space-4);
  border-radius: var(--radius-md);
  border: 1.5px solid var(--color-outline-variant);
  background: var(--color-surface);
  transition: border-color var(--duration-fast), box-shadow var(--duration-fast);
}

.field input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent);
}

.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.color-hex-tag {
  font-variant-numeric: tabular-nums;
  font-size: var(--text-caption);
  color: var(--color-muted);
}

.color-swatches-grid {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
}

.swatch-item {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: none;
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-spring-snappy), box-shadow var(--duration-fast);
}

.swatch-item:hover {
  transform: scale(1.18);
}

.swatch-item:active {
  transform: scale(0.95);
}

.swatch-item--active {
  transform: scale(1.18);
  box-shadow: 0 0 0 2.5px var(--color-surface), 0 0 0 5px var(--color-primary), 0 4px 12px rgba(0, 0, 0, 0.25);
}

.swatch-check {
  color: #ffffff;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.8));
}

.custom-color-swatch {
  position: relative;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1.5px dashed var(--color-outline);
  display: grid;
  place-items: center;
  cursor: pointer;
  background: var(--color-surface-container);
  transition: border-color var(--duration-fast), transform var(--duration-fast) var(--ease-spring);
}

.custom-color-swatch:hover {
  border-color: var(--color-primary);
  transform: scale(1.1);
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
  font-weight: 700;
  color: var(--color-muted);
  pointer-events: none;
}

.hint {
  font-size: var(--text-caption);
  color: var(--color-muted);
}
</style>
