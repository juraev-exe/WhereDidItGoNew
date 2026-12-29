<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, Check } from '@lucide/vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { APP_LOCALES } from '@/i18n'
import { getThemeTransitionOrigin } from '@/lib/theme-transition'
import { tickFeedback, toggleOffFeedback, toggleOnFeedback } from '@/services/native/haptics'
import { useSettingsStore } from '@/stores/settings'
import type { AppFont, AppLocale, ColorScheme, ThemeMode } from '@/types/finance'

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'notify', msg: string): void
}>()

const { t } = useI18n()
const settings = useSettingsStore()

/** `swatch` lists a full palette's four colours; accent schemes show one. */
const COLOR_SCHEMES: { id: ColorScheme; label: string; color: string; swatch?: string[] }[] = [
  { id: 'teal', label: 'Emerald Teal', color: '#0b6e6a' },
  { id: 'blue', label: 'Ocean Blue', color: '#1d4ed8' },
  { id: 'amber', label: 'Sunset Amber', color: '#b45309' },
  { id: 'obsidian', label: 'Obsidian Slate', color: '#334155' },
  { id: 'luxury-navy', label: 'Midnight Coral', color: '#c2410c' },
  { id: 'navy-cyan', label: 'Navy Cyan', color: '#0e7490' },
  { id: 'rose', label: 'Rose Coral', color: '#be123c' },
  { id: 'riviera', label: 'Riviera', color: '#a9501c', swatch: ['#f3ecde', '#d4af83', '#a9501c', '#183451'] },
  { id: 'harbor', label: 'Harbor', color: '#407e8c', swatch: ['#e5e1dd', '#407e8c', '#a58d66', '#083a4f'] },
  { id: 'grove', label: 'Grove', color: '#2c5745', swatch: ['#ebe3a7', '#eb7d00', '#2c5745', '#2e2910'] },
  { id: 'signal', label: 'Signal', color: '#ff6e42', swatch: ['#f9f9f9', '#004e72', '#ff6e42', '#092634'] },
  { id: 'orchard', label: 'Orchard', color: '#eda335', swatch: ['#e8d1ba', '#eda335', '#2a5945', '#9dd0b6'] },
]

function swatchBackground(s: (typeof COLOR_SCHEMES)[number]) {
  if (!s.swatch) return s.color
  const [a, b, c, d] = s.swatch
  return `conic-gradient(${a} 0 25%, ${b} 0 50%, ${c} 0 75%, ${d} 0)`
}

const FONT_FAMILIES: { id: AppFont; label: string; fontStyle: string; sample: string }[] = [
  { id: 'system', label: 'SF Pro / System', fontStyle: '-apple-system, sans-serif', sample: 'Aa 123' },
  { id: 'inter', label: 'Inter (Crisp UI)', fontStyle: "'Inter', sans-serif", sample: 'Aa 123' },
  { id: 'outfit', label: 'Outfit (Modern)', fontStyle: "'Outfit', sans-serif", sample: 'Aa 123' },
  { id: 'jakarta', label: 'Plus Jakarta', fontStyle: "'Plus Jakarta Sans', sans-serif", sample: 'Aa 123' },
  { id: 'poppins', label: 'Poppins (Geometric)', fontStyle: "'Poppins', sans-serif", sample: 'Aa 123' },
  { id: 'manrope', label: 'Manrope (Fintech)', fontStyle: "'Manrope', sans-serif", sample: 'Aa 123' },
  { id: 'space-grotesk', label: 'Space Grotesk', fontStyle: "'Space Grotesk', sans-serif", sample: 'Aa 123' },
  { id: 'fraunces', label: 'Fraunces (Serif)', fontStyle: "'Fraunces', serif", sample: 'Aa 123' },
  { id: 'jetbrains-mono', label: 'JetBrains Mono', fontStyle: "'JetBrains Mono', monospace", sample: 'Aa 123' },
]

const languageOptions = computed(() =>
  APP_LOCALES.map((code) => ({
    value: code,
    label: t(`languages.${code}`),
  })),
)

async function onTheme(mode: ThemeMode, event: MouseEvent) {
  if (settings.theme === mode) return
  await settings.setTheme(mode, getThemeTransitionOrigin(event))
  if (mode === 'dark') void toggleOnFeedback()
  else void toggleOffFeedback()
}

async function onColorScheme(scheme: ColorScheme) {
  if (settings.colorScheme === scheme) return
  void tickFeedback()
  await settings.setColorScheme(scheme)
}

async function onFontFamily(font: AppFont) {
  if (settings.fontFamily === font) return
  void tickFeedback()
  await settings.setFontFamily(font)
}

async function onLocale(code: string) {
  await settings.setLocale(code as AppLocale)
}
</script>

<template>
  <div class="subpage">
    <div class="subpage-header">
      <button type="button" class="back-btn" :aria-label="t('common.back')" @click="emit('back')">
        <ArrowLeft :size="22" />
      </button>
      <h2>{{ t('settings.appearance', 'Styles & Appearance') }}</h2>
    </div>

    <section class="card" aria-labelledby="appearance-title">
      <div class="field">
        <span id="theme-label" class="label">{{ t('settings.themeMode', 'Theme mode') }}</span>
      <div class="segmented" role="radiogroup" aria-labelledby="theme-label">
        <button
          type="button"
          role="radio"
          class="seg-btn"
          :class="{ 'seg-btn--on': settings.theme === 'light' }"
          :aria-checked="settings.theme === 'light'"
          :disabled="settings.themeTransitioning"
          @click="onTheme('light', $event)"
        >
          {{ t('themes.light') }}
        </button>
        <button
          type="button"
          role="radio"
          class="seg-btn"
          :class="{ 'seg-btn--on': settings.theme === 'dark' }"
          :aria-checked="settings.theme === 'dark'"
          :disabled="settings.themeTransitioning"
          @click="onTheme('dark', $event)"
        >
          {{ t('themes.dark') }}
        </button>
        <button
          type="button"
          role="radio"
          class="seg-btn"
          :class="{ 'seg-btn--on': settings.theme === 'oled' }"
          :aria-checked="settings.theme === 'oled'"
          :disabled="settings.themeTransitioning"
          @click="onTheme('oled', $event)"
        >
          {{ t('themes.oled') }}
        </button>
      </div>
    </div>

    <!-- Color Scheme Selector -->
    <div class="field">
      <span class="label">{{ t('settings.colorScheme') }}</span>
      <div class="color-schemes-grid">
        <button
          v-for="s in COLOR_SCHEMES"
          :key="s.id"
          type="button"
          class="scheme-btn"
          :class="{ 'scheme-btn--active': settings.colorScheme === s.id }"
          :style="{ '--swatch-color': s.color }"
          :aria-label="s.label"
          :title="s.label"
          @click="onColorScheme(s.id)"
        >
          <span class="scheme-preview" :style="{ background: swatchBackground(s) }">
            <Check v-if="settings.colorScheme === s.id" :size="16" stroke-width="1.75" class="scheme-check" />
          </span>
          <span class="scheme-label">{{ s.label }}</span>
        </button>
      </div>
    </div>

    <!-- Font Family Selector -->
    <div class="field">
      <span class="label">{{ t('settings.fontFamily') }}</span>
      <div class="font-scroll" role="radiogroup" :aria-label="t('settings.fontFamily')">
        <button
          v-for="f in FONT_FAMILIES"
          :key="f.id"
          type="button"
          role="radio"
          class="font-btn"
          :class="{ 'font-btn--active': settings.fontFamily === f.id }"
          :aria-checked="settings.fontFamily === f.id"
          @click="onFontFamily(f.id)"
        >
          <span class="font-sample" :style="{ fontFamily: f.fontStyle }">{{ f.sample }}</span>
          <span class="font-label">{{ f.label }}</span>
          <Check v-if="settings.fontFamily === f.id" :size="14" class="font-check" />
        </button>
      </div>
    </div>

    <label class="field">
      <span class="label">{{ t('settings.language') }}</span>
      <AppSelect
        :model-value="settings.locale"
        :options="languageOptions"
        :aria-label="t('settings.language')"
        @update:model-value="onLocale"
      />
    </label>
    </section>
  </div>
</template>

<style scoped>
.subpage {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  animation: fadeSlideUp var(--duration-entrance) var(--ease-emphasized) both;
}

.subpage-header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) 0;
}

.back-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--color-surface-container);
  color: var(--color-on-surface);
  border: 1px solid var(--color-outline-variant);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-standard), background-color var(--duration-fast) var(--ease-standard);
}

.back-btn:active {
  transform: scale(0.96);
}

.subpage-header h2 {
  font-family: var(--font-display);
  font-size: var(--text-title);
  font-weight: 500;
  color: var(--color-on-surface);
}

.card {
  background: var(--color-surface);
  border: 1px solid var(--color-outline-variant);
  border-radius: var(--radius-lg);
  padding: var(--space-4);
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.section-title {
  font-size: var(--text-title);
  color: var(--color-on-surface);
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.label {
  font-size: var(--text-label);
  font-weight: 500;
  color: var(--color-muted);
}

.segmented {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-1);
  padding: var(--space-1);
  background: var(--color-surface-container);
  border-radius: var(--radius-md);
}

.seg-btn {
  min-height: 36px;
  border-radius: var(--radius-sm);
  font-size: var(--text-label);
  font-weight: 500;
  color: var(--color-muted);
  border: none;
  background: transparent;
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-standard),
              color var(--duration-fast) var(--ease-standard);
}

.seg-btn:active {
  transform: scale(0.98);
}

.seg-btn:disabled {
  cursor: wait;
  opacity: 0.72;
}

.seg-btn--on {
  background: var(--color-surface);
  color: var(--color-on-surface);
  border: 1px solid var(--color-outline-variant);
  box-shadow: var(--shadow-sm);
}

.color-schemes-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-2);
}

.scheme-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-2);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-outline-variant);
  background: var(--color-surface-container);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-standard),
              border-color var(--duration-fast) var(--ease-standard),
              transform var(--duration-fast) var(--ease-standard);
  position: relative;
}

@media (hover: hover) and (pointer: fine) {
  .scheme-btn:hover {
    background: var(--color-surface-container-high);
    border-color: var(--color-outline);
  }
}

.scheme-btn:active {
  transform: scale(0.98);
}

.scheme-btn--active {
  border-color: var(--swatch-color);
  background: color-mix(in srgb, var(--swatch-color) 10%, var(--color-surface-container));
}

.scheme-preview {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: 1px solid rgba(0, 0, 0, 0.08);
}

.scheme-check {
  color: #ffffff;
  filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.8));
}

.scheme-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--color-on-surface);
  text-align: center;
}

.font-scroll {
  display: grid;
  grid-template-rows: repeat(2, auto);
  grid-auto-flow: column;
  grid-auto-columns: 152px;
  gap: var(--space-3);
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
  padding: var(--space-1);
  margin: calc(var(--space-1) * -1);
  scrollbar-width: none;
}

.font-scroll::-webkit-scrollbar {
  display: none;
}

.font-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface-container);
  border: 1px solid var(--color-outline-variant);
  cursor: pointer;
  position: relative;
  scroll-snap-align: start;
  transition: border-color var(--duration-fast) var(--ease-standard),
              background-color var(--duration-fast) var(--ease-standard),
              transform var(--duration-fast) var(--ease-standard);
}

@media (hover: hover) and (pointer: fine) {
  .font-btn:hover {
    background: var(--color-surface-container-high);
  }
}

.font-btn:active {
  transform: scale(0.98);
}

.font-btn--active {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-surface-container));
}

.font-sample {
  font-size: 1.5rem;
  font-weight: 500;
  color: var(--color-on-surface);
  line-height: 1.1;
}

.font-label {
  font-size: var(--text-label);
  font-weight: 400;
  color: var(--color-muted);
  white-space: normal;
  line-height: 1.25;
}

.font-check {
  position: absolute;
  top: var(--space-2);
  right: var(--space-2);
  color: var(--color-primary);
}
</style>
