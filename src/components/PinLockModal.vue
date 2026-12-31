<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { Lock, Fingerprint, ScanFace, Delete, ShieldAlert } from '@lucide/vue'
import { useSettingsStore } from '@/stores/settings'
import { resetLocalData } from '@/db'
import { signOutUser } from '@/services/supabase'
import ConfirmSheet from '@/components/ui/ConfirmSheet.vue'
import { tickFeedback, errorFeedback, successFeedback } from '@/services/native/haptics'
import {
  authenticateWithBiometrics,
  checkBiometricsAvailable,
} from '@/services/native/biometrics'

const props = defineProps<{
  mode?: 'unlock' | 'setup' | 'verify'
}>()

const emit = defineEmits<{
  (e: 'success', pin?: string): void
  (e: 'cancel'): void
  (e: 'close'): void
}>()

const { t } = useI18n()
const settings = useSettingsStore()

const pin = ref('')
const confirmPin = ref('')
const isConfirming = ref(false)
const errorMessage = ref('')
const isShaking = ref(false)
const isFace = ref(false)
const isAuthenticating = ref(false)
const nowMs = ref(Date.now())
let lockoutTimer: ReturnType<typeof setInterval> | null = null

const lockoutSeconds = computed(() =>
  Math.max(0, Math.ceil((settings.pinLockoutUntil - nowMs.value) / 1000)),
)
const isLockedOut = computed(() => props.mode !== 'setup' && lockoutSeconds.value > 0)

watch(pin, (newVal) => {
  if (newVal.length === 4) {
    void handleComplete()
  }
})

async function handleComplete() {
  if (props.mode === 'setup') {
    if (!isConfirming.value) {
      confirmPin.value = pin.value
      pin.value = ''
      isConfirming.value = true
      errorMessage.value = ''
      void tickFeedback()
    } else {
      if (pin.value === confirmPin.value) {
        void successFeedback()
        emit('success', pin.value)
      } else {
        triggerError(t('security.pinMismatch'))
        pin.value = ''
        confirmPin.value = ''
        isConfirming.value = false
      }
    }
  } else {
    if (isLockedOut.value) {
      pin.value = ''
      triggerError(t('security.pinLockedOut', { seconds: lockoutSeconds.value }))
      return
    }
    const valid = await settings.verifyPin(pin.value, { unlock: props.mode !== 'verify' })
    if (valid) {
      void successFeedback()
      emit('success')
    } else {
      nowMs.value = Date.now()
      const msg = lockoutSeconds.value > 0
        ? t('security.pinLockedOut', { seconds: lockoutSeconds.value })
        : t('security.incorrectPin')
      triggerError(msg)
      pin.value = ''
    }
  }
}

function triggerError(msg: string) {
  void errorFeedback()
  errorMessage.value = msg
  isShaking.value = true
  setTimeout(() => {
    isShaking.value = false
  }, 500)
}

function pressKey(num: string) {
  if (isLockedOut.value) return
  if (pin.value.length < 4) {
    void tickFeedback()
    pin.value += num
  }
}

function backspace() {
  if (isLockedOut.value) return
  void tickFeedback()
  pin.value = pin.value.slice(0, -1)
}

function clear() {
  if (isLockedOut.value) return
  void tickFeedback()
  pin.value = ''
}

function handleCancel() {
  emit('cancel')
  emit('close')
}

async function handleBiometrics() {
  if (props.mode === 'setup' || !settings.biometricEnabled || isAuthenticating.value || isLockedOut.value) {
    return
  }

  isAuthenticating.value = true
  try {
    const res = await authenticateWithBiometrics({
      reason: t('security.biometricsReason'),
      title: t('security.biometrics'),
      subtitle: t('security.biometricsHint'),
    })

    if (res.success) {
      void successFeedback()
      if (props.mode !== 'verify') {
        settings.unlockApp()
      }
      emit('success')
    } else if (res.cancelled) {
      // User cancelled prompt or opted to use PIN — stay on keypad without intrusive error
    } else if (res.error) {
      triggerError(t('security.biometricsFailed'))
    }
  } finally {
    isAuthenticating.value = false
  }
}

onMounted(async () => {
  lockoutTimer = setInterval(() => {
    nowMs.value = Date.now()
  }, 1000)

  if (props.mode !== 'setup' && settings.biometricEnabled && !isLockedOut.value) {
    try {
      const bio = await checkBiometricsAvailable()
      isFace.value = bio.isFace
      if (bio.isAvailable) {
        // Small delay to allow transition/dom mount to settle before system dialog opens
        // The lock screen mounts as the app goes to the background; asking then would
        // put the system dialog over whatever the user switched to.
        const prompt = () => {
          if (unmounted || document.visibilityState !== 'visible') return
          document.removeEventListener('visibilitychange', prompt)
          setTimeout(() => void handleBiometrics(), 150)
        }
        document.addEventListener('visibilitychange', prompt)
        stopPrompt = () => document.removeEventListener('visibilitychange', prompt)
        prompt()
      }
    } catch {
      // Fallback silently to PIN entry
    }
  }
})

let stopPrompt: (() => void) | undefined
let unmounted = false

onUnmounted(() => {
  unmounted = true
  stopPrompt?.()
  if (lockoutTimer) {
    clearInterval(lockoutTimer)
    lockoutTimer = null
  }
})

const confirmResetOpen = ref(false)

async function handleResetLock() {
  confirmResetOpen.value = false
  try {
    await signOutUser()
  } catch {
    // Offline fallback: local wipe proceeds below
  }
  await resetLocalData()
  await settings.removePin()
  window.location.reload()
}
</script>

<template>
  <Teleport to="body">
    <div class="pin-modal-overlay" :data-app-lock="mode === 'unlock' ? '' : undefined">
      <div class="pin-card" :class="{ shake: isShaking }">
        <div class="pin-header">
          <div class="pin-icon">
            <Lock class="w-8 h-8 text-amber-500" />
          </div>
          <h2 class="pin-title">
            <template v-if="mode === 'setup'">
              {{ isConfirming ? t('security.confirmPin') : t('security.createPin') }}
            </template>
            <template v-else-if="mode === 'verify'">
              {{ t('security.verifyCurrentPin') }}
            </template>
            <template v-else>
              {{ t('security.enterPin') }}
            </template>
          </h2>
          <p v-if="isLockedOut" class="pin-error">
            {{ t('security.pinLockedOut', { seconds: lockoutSeconds }) }}
          </p>
          <p v-else-if="errorMessage" class="pin-error">{{ errorMessage }}</p>
        </div>

        <!-- PIN Dots -->
        <div class="pin-dots">
          <span
            v-for="i in 4"
            :key="i"
            class="pin-dot"
            :class="{ active: pin.length >= i }"
          ></span>
        </div>

        <!-- Keypad -->
        <div class="keypad-grid">
          <button
            v-for="num in ['1', '2', '3', '4', '5', '6', '7', '8', '9']"
            :key="num"
            type="button"
            class="key-btn"
            :disabled="isLockedOut"
            @click="pressKey(num)"
          >
            {{ num }}
          </button>

          <button
            v-if="mode !== 'setup' && settings.biometricEnabled"
            type="button"
            class="key-btn action-key"
            :aria-label="t('security.biometrics')"
            :disabled="isLockedOut"
            @click="handleBiometrics"
          >
            <component :is="isFace ? ScanFace : Fingerprint" class="w-6 h-6 text-primary" />
          </button>
          <button v-else type="button" class="key-btn action-key" :disabled="isLockedOut" @click="clear">
            C
          </button>

          <button type="button" class="key-btn" :disabled="isLockedOut" @click="pressKey('0')">0</button>

          <button type="button" class="key-btn action-key" :disabled="isLockedOut" @click="backspace">
            <Delete class="w-6 h-6" />
          </button>
        </div>

        <div v-if="mode === 'setup' || mode === 'verify'" class="pin-footer">
          <button type="button" class="cancel-btn" @click="handleCancel">
            {{ t('common.cancel') }}
          </button>
        </div>
        <div v-else class="pin-footer">
          <button type="button" class="reset-link" @click="confirmResetOpen = true">
            <ShieldAlert class="w-4 h-4 mr-1" />
            {{ t('security.forgotPin') }}
          </button>
        </div>
      </div>
    </div>

    <ConfirmSheet
      :open="confirmResetOpen"
      :title="t('security.resetSecurity')"
      :message="t('security.resetSecurityConfirm')"
      :confirm-label="t('security.resetSecurity')"
      destructive
      :lock-layer="mode === 'unlock'"
      @confirm="handleResetLock"
      @close="confirmResetOpen = false"
    />
  </Teleport>
</template>

<style scoped>
.pin-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background-color: var(--color-surface);
  color: var(--color-on-surface);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  transition: background-color var(--duration-normal) var(--ease-standard);
}

.pin-card {
  width: 100%;
  max-width: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.pin-header {
  text-align: center;
  margin-bottom: 2rem;
}

.pin-icon {
  width: 60px;
  height: 60px;
  border-radius: 50%;
  background: var(--color-primary-container);
  color: var(--color-on-primary-container);
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 1rem;
}

.pin-title {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--color-on-surface);
}

.pin-error {
  color: var(--color-error, #ef4444);
  font-size: 0.875rem;
  margin-top: 0.5rem;
  font-weight: 600;
}

.pin-dots {
  display: flex;
  gap: 1.25rem;
  margin-bottom: 2.5rem;
}

.pin-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid var(--color-outline);
  transition: transform var(--duration-fast) var(--ease-spring-snappy),
              background-color var(--duration-fast) var(--ease-standard),
              border-color var(--duration-fast) var(--ease-standard),
              box-shadow var(--duration-fast) var(--ease-standard);
}

.pin-dot.active {
  background-color: var(--color-primary);
  border-color: var(--color-primary);
  box-shadow: 0 0 12px color-mix(in srgb, var(--color-primary) 50%, transparent);
  transform: scale(1.15);
  animation: popIn 0.25s var(--ease-spring) both;
}

.keypad-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.25rem 1rem;
  width: 100%;
  place-items: center;
}

.key-btn {
  width: 68px;
  height: 68px;
  border-radius: 50%;
  border: 1px solid var(--color-outline-variant);
  background-color: var(--color-surface-container-high);
  color: var(--color-on-surface);
  font-size: 1.5rem;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: background-color var(--duration-fast) var(--ease-standard),
              transform var(--duration-fast) var(--ease-standard);
  touch-action: manipulation;
}

@media (hover: hover) and (pointer: fine) {
  .key-btn:hover {
    background-color: var(--color-surface-container-highest);
  }
}

.key-btn:active {
  transform: scale(0.95);
  background-color: var(--color-primary-container);
  color: var(--color-on-primary-container);
}

.action-key {
  background-color: transparent;
  border-color: transparent;
  box-shadow: none;
  color: var(--color-muted);
  font-size: 1.125rem;
}

.action-key:hover {
  background-color: var(--color-surface-container);
}

.action-key:active {
  background-color: var(--color-surface-container-high);
  transform: scale(0.95);
}

.pin-footer {
  margin-top: var(--space-8);
}

.reset-link {
  background: none;
  border: none;
  color: var(--color-muted);
  font-size: var(--text-label);
  display: flex;
  align-items: center;
  cursor: pointer;
}

.cancel-btn {
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  color: var(--color-on-surface);
  padding: var(--space-2) var(--space-6);
  border-radius: var(--radius-md);
  font-size: var(--text-label);
  font-weight: 500;
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-standard);
}

.cancel-btn:active {
  background: var(--color-surface-container-high);
}

.shake {
  animation: shakeKeypad 0.4s ease-in-out;
}

@keyframes shakeKeypad {
  0%, 100% { transform: translateX(0); }
  20%, 60% { transform: translateX(-10px); }
  40%, 80% { transform: translateX(10px); }
}
</style>
