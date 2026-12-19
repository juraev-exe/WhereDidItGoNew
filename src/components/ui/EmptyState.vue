<script setup lang="ts">
import { useSlots } from 'vue'

defineProps<{
  title: string
  description?: string
  actionLabel?: string
}>()

defineEmits<{ action: [] }>()

// The art tile is a filled 72px square; painting it with an empty slot leaves a
// blank coloured blob, so only render it when a caller supplies an icon.
const slots = useSlots()
const hasIcon = () => Boolean(slots.icon)
</script>

<template>
  <div class="empty">
    <div v-if="hasIcon()" class="empty-art" aria-hidden="true">
      <slot name="icon" />
    </div>
    <h3>{{ title }}</h3>
    <p v-if="description">{{ description }}</p>
    <button v-if="actionLabel" type="button" class="empty-action" @click="$emit('action')">
      {{ actionLabel }}
    </button>
  </div>
</template>

<style scoped>
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-3);
  padding: var(--space-8) var(--space-6);
  color: var(--color-on-surface-variant);
  animation: empty-state-enter 220ms var(--ease-emphasized) both;
}

@keyframes empty-state-enter {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.empty-art {
  width: 64px;
  height: 64px;
  border-radius: var(--radius-lg);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  color: var(--color-on-surface-variant);
  display: grid;
  place-items: center;
  margin-bottom: var(--space-2);
}

h3 {
  font-size: var(--text-title);
  font-weight: 500;
  color: var(--color-on-surface);
}

p {
  max-width: 28ch;
  font-size: var(--text-body);
}

.empty-action {
  margin-top: var(--space-2);
  min-height: var(--touch-min);
  padding: 0 var(--space-5);
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: var(--color-on-primary);
  font-weight: 500;
  transition:
    transform var(--duration-fast) var(--ease-standard),
    filter var(--duration-fast) var(--ease-standard),
    background var(--duration-fast) var(--ease-standard);
}

.empty-action:hover {
  filter: brightness(0.94);
}

.empty-action:active {
  transform: scale(0.98);
}

.empty-action:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}
</style>
