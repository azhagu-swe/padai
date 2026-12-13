<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { withBase } from 'vitepress';

const props = withDefaults(
  defineProps<{
    src: string;
    alt: string;
    caption?: string;
    aspectRatio?: string;
  }>(),
  {
    caption: undefined,
    aspectRatio: undefined,
  },
);

const resolvedSrc = computed(() => withBase(props.src));
const fileName = computed(() => {
  const parts = props.src.split('/');
  return parts[parts.length - 1] || 'diagram.svg';
});

const svgMarkup = ref<string>('');
const loading = ref<boolean>(true);
const loadError = ref<boolean>(false);

// Lightbox modal state
const isOpen = ref<boolean>(false);
const zoom = ref<number>(1);
const panX = ref<number>(0);
const panY = ref<number>(0);
const isDragging = ref<boolean>(false);
let dragStartX = 0;
let dragStartY = 0;
let startPanX = 0;
let startPanY = 0;

const expandBtnRef = ref<HTMLButtonElement | null>(null);
const closeBtnRef = ref<HTMLButtonElement | null>(null);

const zoomPercent = computed(() => `${Math.round(zoom.value * 100)}%`);

function sanitizeSvg(raw: string): string | null {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) {
    return null;
  }

  for (const el of root.querySelectorAll('script, foreignObject')) {
    el.remove();
  }
  for (const el of root.querySelectorAll('*')) {
    for (const attr of [...el.attributes]) {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
    }
  }

  root.removeAttribute('width');
  root.removeAttribute('height');
  if (!root.getAttribute('role')) {
    root.setAttribute('role', 'img');
  }
  if (!root.getAttribute('aria-label') && props.alt) {
    root.setAttribute('aria-label', props.alt);
  }
  return root.outerHTML;
}

async function loadSvg() {
  loading.value = true;
  loadError.value = false;
  try {
    const response = await fetch(resolvedSrc.value);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const text = await response.text();
    const cleaned = sanitizeSvg(text);
    if (!cleaned) {
      throw new Error('Invalid SVG document');
    }
    svgMarkup.value = cleaned;
  } catch {
    loadError.value = true;
    svgMarkup.value = '';
  } finally {
    loading.value = false;
  }
}

function downloadSvg() {
  if (typeof document === 'undefined') return;
  if (svgMarkup.value) {
    const blob = new Blob([svgMarkup.value], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName.value;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return;
  }
  window.open(resolvedSrc.value, '_blank', 'noopener,noreferrer');
}

function resetView() {
  zoom.value = 1;
  panX.value = 0;
  panY.value = 0;
}

function zoomIn() {
  zoom.value = Math.min(3, Math.round((zoom.value + 0.25) * 100) / 100);
}

function zoomOut() {
  zoom.value = Math.max(0.5, Math.round((zoom.value - 0.25) * 100) / 100);
}

async function openLightbox() {
  resetView();
  isOpen.value = true;
  if (typeof document !== 'undefined') {
    document.body.style.overflow = 'hidden';
  }
  await nextTick();
  closeBtnRef.value?.focus();
}

async function closeLightbox() {
  isOpen.value = false;
  isDragging.value = false;
  if (typeof document !== 'undefined') {
    document.body.style.overflow = '';
  }
  await nextTick();
  expandBtnRef.value?.focus();
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  isDragging.value = true;
  dragStartX = event.clientX;
  dragStartY = event.clientY;
  startPanX = panX.value;
  startPanY = panY.value;
  (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
}

function onPointerMove(event: PointerEvent) {
  if (!isDragging.value) return;
  panX.value = startPanX + (event.clientX - dragStartX);
  panY.value = startPanY + (event.clientY - dragStartY);
}

function onPointerUp(event: PointerEvent) {
  if (!isDragging.value) return;
  isDragging.value = false;
  (event.currentTarget as HTMLElement | null)?.releasePointerCapture?.(event.pointerId);
}

function onWheelZoom(event: WheelEvent) {
  event.preventDefault();
  if (event.deltaY < 0) zoomIn();
  else zoomOut();
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (!isOpen.value) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeLightbox();
  } else if (event.key === '+' || event.key === '=') {
    event.preventDefault();
    zoomIn();
  } else if (event.key === '-') {
    event.preventDefault();
    zoomOut();
  } else if (event.key === '0') {
    event.preventDefault();
    resetView();
  }
}

onMounted(() => {
  loadSvg();
  window.addEventListener('keydown', onGlobalKeydown);
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onGlobalKeydown);
  }
  if (typeof document !== 'undefined') {
    document.body.style.overflow = '';
  }
});

watch(resolvedSrc, loadSvg);
</script>

<template>
  <figure class="padai-diagram">
    <div class="padai-diagram-toolbar">
      <div class="padai-diagram-meta">
        <span class="padai-diagram-badge">SVG</span>
        <span class="padai-diagram-title">{{ props.alt }}</span>
      </div>
      <div class="padai-diagram-actions">
        <button
          ref="expandBtnRef"
          type="button"
          class="padai-diagram-btn"
          :aria-label="`Expand and inspect ${props.alt}`"
          @click="openLightbox"
        >
          Expand
        </button>
        <button
          type="button"
          class="padai-diagram-btn"
          :aria-label="`Download ${fileName}`"
          @click="downloadSvg"
        >
          Download SVG
        </button>
      </div>
    </div>

    <div
      class="padai-diagram-frame"
      :style="props.aspectRatio ? { aspectRatio: props.aspectRatio } : undefined"
    >
      <div
        v-if="svgMarkup"
        class="padai-diagram-canvas"
        v-html="svgMarkup"
      />
      <div v-else-if="loading" class="padai-diagram-fallback" aria-busy="true">
        <span>Loading diagram…</span>
      </div>
      <div v-else class="padai-diagram-fallback">
        <img :src="resolvedSrc" :alt="props.alt" loading="lazy" />
      </div>
    </div>

    <figcaption v-if="props.caption || props.alt" class="padai-diagram-caption">
      {{ props.caption ?? props.alt }}
    </figcaption>
  </figure>

  <Teleport to="body">
    <div
      v-if="isOpen"
      class="padai-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      :aria-label="props.alt"
      @click.self="closeLightbox"
    >
      <div class="padai-lightbox-panel">
        <header class="padai-lightbox-header">
          <div class="padai-lightbox-title">{{ props.alt }}</div>
          <div class="padai-lightbox-controls">
            <button type="button" class="padai-lb-btn" aria-label="Zoom out" @click="zoomOut">
              −
            </button>
            <button type="button" class="padai-lb-btn" aria-label="Reset zoom to 100%" @click="resetView">
              {{ zoomPercent }}
            </button>
            <button type="button" class="padai-lb-btn" aria-label="Zoom in" @click="zoomIn">
              +
            </button>
            <button type="button" class="padai-lb-btn" @click="downloadSvg">
              Download
            </button>
            <button
              ref="closeBtnRef"
              type="button"
              class="padai-lb-btn padai-lb-close"
              aria-label="Close diagram viewer"
              @click="closeLightbox"
            >
              Close
            </button>
          </div>
        </header>

        <div
          :class="['padai-lightbox-stage', { dragging: isDragging }]"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
          @wheel="onWheelZoom"
        >
          <div
            class="padai-lightbox-content"
            :style="{ transform: `translate(${panX}px, ${panY}px) scale(${zoom})` }"
          >
            <div v-if="svgMarkup" class="padai-diagram-canvas" v-html="svgMarkup" />
            <img v-else :src="resolvedSrc" :alt="props.alt" />
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.padai-diagram {
  margin: 1.5rem 0;
  border-radius: 12px;
  border: 1px solid var(--vp-c-border);
  background: var(--vp-c-bg-alt);
  overflow: hidden;
}

.padai-diagram-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-elv);
}

.padai-diagram-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1 1 200px;
}

.padai-diagram-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  flex-shrink: 0;
}

.padai-diagram-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.padai-diagram-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.padai-diagram-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 6px 11px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-border);
  background: var(--vp-c-bg-alt);
  color: var(--vp-c-text-1);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  touch-action: manipulation;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}

@media (max-width: 767px) {
  .padai-diagram-btn {
    min-height: 44px;
    padding: 8px 12px;
  }
}

.padai-diagram-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.padai-diagram-frame {
  width: 100%;
  background: var(--padai-svg-canvas);
  padding: 16px;
  overflow-x: auto;
}

.padai-diagram-canvas :deep(svg) {
  display: block;
  width: 100%;
  height: auto;
  max-width: 100%;
}

.padai-diagram-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  color: var(--vp-c-text-2);
  font-size: 13px;
}

.padai-diagram-fallback img {
  max-width: 100%;
  height: auto;
}

.padai-diagram-caption {
  padding: 10px 14px;
  border-top: 1px solid var(--vp-c-divider);
  text-align: center;
  font-size: 13px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

/* Lightbox Modal */
.padai-lightbox-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(3, 5, 15, 0.84);
  backdrop-filter: blur(4px);
}

.padai-lightbox-panel {
  display: flex;
  flex-direction: column;
  width: min(1240px, 100%);
  height: min(88vh, 860px);
  border-radius: 14px;
  border: 1px solid var(--vp-c-border);
  background: var(--padai-svg-canvas);
  overflow: hidden;
}

.padai-lightbox-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--vp-c-border);
  background: var(--vp-c-bg-elv);
}

.padai-lightbox-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.padai-lightbox-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.padai-lb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 40px;
  min-height: 40px;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-border);
  background: var(--vp-c-bg-alt);
  color: var(--vp-c-text-1);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;
}

.padai-lb-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.padai-lb-close {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: var(--padai-on-gold);
}

.padai-lb-close:hover {
  background: var(--vp-c-brand-2);
  color: var(--padai-on-gold);
}

.padai-lightbox-stage {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 20px;
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.padai-lightbox-stage.dragging {
  cursor: grabbing;
}

.padai-lightbox-content {
  width: min(1040px, 100%);
  transform-origin: center center;
  will-change: transform;
}
</style>
