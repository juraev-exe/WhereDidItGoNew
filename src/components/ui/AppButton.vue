<script setup lang="ts">
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'

withDefaults(
  defineProps<{
    variant?: 'filled' | 'tonal' | 'outline' | 'ghost' | 'danger'
    size?: 'sm' | 'md' | 'lg'
    block?: boolean
    disabled?: boolean
    loading?: boolean
    type?: 'button' | 'submit'
  }>(),
  {
    variant: 'filled',
    size: 'md',
    block: false,
    disabled: false,
    loading: false,
    type: 'button',
  },
)

defineEmits<{ click: [MouseEvent] }>()
</script>

<template>
  <button
    :type="type"
    class="btn"
    :class="[`btn--${variant}`, `btn--${size}`, { 'btn--block': block, 'btn--loading': loading }]"
    :disabled="disabled || loading"
    :aria-busy="loading"
    @click="$emit('click', $event)"
  >
    <LoadingSpinner
      v-if="loading"
      class="btn-spinner"
      :size="size === 'sm' ? 14 : size === 'lg' ? 20 : 16"
      variant="ios"
    />
    <span class="btn-label" :class="{ 'btn-label--loading': loading }">
      <slot />
    </span>
  </button>
</template>

<style scoped>
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: var(--touch-min);
  border-radius: var(--radius-md);
  font-weight: 500;
  letter-spacing: var(--tracking-label, 0em);
  cursor: pointer;
  border: none;
  user-select: none;
  transition:
    transform var(--duration-fast) var(--ease-standard),
    background var(--duration-fast) var(--ease-standard),
    filter var(--duration-fast) var(--ease-standard),
    opacity var(--duration-fast) var(--ease-standard);
  -webkit-tap-highlight-color: transparent;
}

@media (hover: hover) and (pointer: fine) {
  .btn--filled:hover:not(:disabled) {
    filter: brightness(0.94);
  }

  .btn--tonal:hover:not(:disabled) {
    filter: brightness(0.96);
  }

  .btn--outline:hover:not(:disabled) {
    background: var(--color-surface-container);
  }

  .btn--ghost:hover:not(:disabled) {
    background: var(--color-surface-container);
  }

  .btn--danger:hover:not(:disabled) {
    filter: brightness(0.94);
  }
}

.btn:active:not(:disabled) {
  transform: scale(0.98);
}

.btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  transform: none !important;
}

.btn--loading {
  cursor: wait !important;
}

.btn-spinner {
  flex-shrink: 0;
}

.btn-label {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.btn--block {
  width: 100%;
}

.btn--sm {
  min-height: 36px;
  padding: 0 var(--space-3);
  font-size: var(--text-label);
}

.btn--md {
  padding: 0 var(--space-5);
  font-size: var(--text-body);
}

.btn--lg {
  min-height: 52px;
  padding: 0 var(--space-6);
  font-size: 1.0625rem;
}

.btn--filled {
  background: var(--color-primary);
  color: var(--color-on-primary);
}

.btn--tonal {
  background: var(--color-primary-container);
  color: var(--color-on-primary-container);
}

.btn--outline {
  background: transparent;
  color: var(--color-on-surface);
  box-shadow: inset 0 0 0 1px var(--color-outline);
}

.btn--ghost {
  background: transparent;
  color: var(--color-on-surface);
}

.btn--danger {
  background: var(--color-error);
  color: var(--color-on-error);
}
</style>
