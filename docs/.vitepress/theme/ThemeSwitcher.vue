<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';

export type PadaiTheme = 'dark' | 'light' | 'abyss' | 'paper';

const props = withDefaults(
  defineProps<{
    variant?: 'desktop' | 'mobile';
  }>(),
  { variant: 'desktop' },
);

const STORAGE_KEY = 'padai-docs-theme';

const themes: Array<{ id: PadaiTheme; label: string }> = [
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'abyss', label: 'Abyss' },
  { id: 'paper', label: 'Paper' },
];

const currentTheme = ref<PadaiTheme>('dark');
const buttonRefs = ref<HTMLButtonElement[]>([]);

function isPadaiTheme(value: string | null): value is PadaiTheme {
  return value === 'dark' || value === 'light' || value === 'abyss' || value === 'paper';
}

function syncDomTheme(theme: PadaiTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-padai-theme', theme);
  root.classList.toggle('dark', theme === 'dark' || theme === 'abyss');
}

function applyTheme(theme: PadaiTheme) {
  currentTheme.value = theme;
  syncDomTheme(theme);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors in restricted browser modes
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('padai-theme-change', { detail: theme }));
  }
}

function onThemeSync(event: Event) {
  const custom = event as CustomEvent<PadaiTheme>;
  if (isPadaiTheme(custom.detail)) {
    currentTheme.value = custom.detail;
  }
}

function onStorageSync(event: StorageEvent) {
  if (event.key === STORAGE_KEY && isPadaiTheme(event.newValue)) {
    currentTheme.value = event.newValue;
    syncDomTheme(event.newValue);
  }
}

async function onKeydown(event: KeyboardEvent, index: number) {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  event.preventDefault();
  const delta = event.key === 'ArrowRight' ? 1 : -1;
  const nextIndex = (index + delta + themes.length) % themes.length;
  applyTheme(themes[nextIndex].id);
  await nextTick();
  buttonRefs.value[nextIndex]?.focus();
}

onMounted(() => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const attr = document.documentElement.getAttribute('data-padai-theme');
    const resolved = isPadaiTheme(saved) ? saved : isPadaiTheme(attr) ? attr : 'dark';
    currentTheme.value = resolved;
    syncDomTheme(resolved);
  } catch {
    currentTheme.value = 'dark';
  }
  window.addEventListener('padai-theme-change', onThemeSync);
  window.addEventListener('storage', onStorageSync);
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('padai-theme-change', onThemeSync);
    window.removeEventListener('storage', onStorageSync);
  }
});
</script>

<template>
  <div
    :class="['padai-theme-switcher', `is-${props.variant}`]"
    role="radiogroup"
    aria-label="Select documentation color theme"
  >
    <button
      v-for="(t, idx) in themes"
      :key="t.id"
      :ref="(el) => { if (el) buttonRefs[idx] = el as HTMLButtonElement }"
      type="button"
      role="radio"
      :aria-checked="currentTheme === t.id"
      :tabindex="currentTheme === t.id ? 0 : -1"
      :class="['theme-pill', { active: currentTheme === t.id }]"
      @click="applyTheme(t.id)"
      @keydown="onKeydown($event, idx)"
    >
      <span :class="['theme-swatch', `swatch-${t.id}`]" aria-hidden="true" />
      <span>{{ t.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.padai-theme-switcher {
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-border);
  background: var(--vp-c-bg-alt);
  flex-shrink: 0;
}

.padai-theme-switcher.is-desktop {
  display: none;
  margin-left: 10px;
}

@media (min-width: 768px) {
  .padai-theme-switcher.is-desktop {
    display: inline-flex;
  }
}

.padai-theme-switcher.is-mobile {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  width: 100%;
  margin-top: 16px;
  gap: 8px;
  padding: 8px;
}

@media (min-width: 768px) {
  .padai-theme-switcher.is-mobile {
    display: none;
  }
}

.theme-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 28px;
  padding: 4px 8px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--vp-c-text-2);
  cursor: pointer;
  touch-action: manipulation;
  transition: background-color 140ms ease, color 140ms ease;
}

@media (min-width: 768px) and (max-width: 1120px) {
  .padai-theme-switcher.is-desktop {
    margin-left: 6px;
    gap: 2px;
    padding: 2px;
  }

  .is-desktop .theme-pill {
    padding: 4px 6px;
    font-size: 11.5px;
    gap: 4px;
  }
}

.is-mobile .theme-pill {
  min-height: 44px;
  font-size: 13.5px;
}

.theme-pill:hover {
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
}

.theme-pill.active {
  background: var(--vp-c-brand-1);
  color: var(--padai-on-gold);
  font-weight: 600;
}

.theme-swatch {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  border: 1px solid rgba(128, 128, 128, 0.45);
  flex-shrink: 0;
}

.swatch-dark {
  background: linear-gradient(135deg, #0a0e17 55%, #f59e0b 55%);
}
.swatch-light {
  background: linear-gradient(135deg, #ffffff 55%, #d97706 55%);
}
.swatch-abyss {
  background: linear-gradient(135deg, #050816 55%, #38bdf8 55%);
}
.swatch-paper {
  background: linear-gradient(135deg, #f3ede2 55%, #b45309 55%);
}
</style>
