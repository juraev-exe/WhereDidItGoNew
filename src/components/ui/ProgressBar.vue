<script setup lang="ts">
defineProps<{
  value: number
  max?: number
  color?: string
}>()
</script>

<template>
  <div
    class="progress"
    role="progressbar"
    :aria-valuenow="Math.round(value)"
    aria-valuemin="0"
    :aria-valuemax="max ?? 100"
  >
    <div
      class="progress-fill"
      :style="{
        width: `${Math.min(100, Math.max(0, value))}%`,
        '--progress-color': color || 'var(--color-primary)',
      }"
    />
  </div>
</template>

<style scoped>
.progress {
  height: 8px;
  border-radius: var(--radius-full);
  background: var(--color-surface-container-high);
  overflow: hidden;
}

.progress-fill {
  position: relative;
  height: 100%;
  border-radius: inherit;
  background: var(--progress-color);
  box-shadow: 0 0 8px color-mix(in srgb, var(--progress-color) 24%, transparent);
  transition: width var(--duration-slow) var(--ease-emphasized);
}

.progress-fill::after {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 12px;
  border-radius: inherit;
  background: linear-gradient(
    90deg,
    transparent,
    color-mix(in srgb, var(--progress-color) 42%, transparent)
  );
  content: '';
}
</style>
