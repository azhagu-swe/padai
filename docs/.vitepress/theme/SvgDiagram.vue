<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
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
const svgMarkup = ref<string>('');
const loading = ref<boolean>(true);
const loadError = ref<boolean>(false);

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

onMounted(loadSvg);
watch(resolvedSrc, loadSvg);
</script>

<template>
  <figure class="padai-diagram">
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
        <a :href="resolvedSrc" target="_blank" rel="noopener noreferrer" class="padai-diagram-link">
          Open SVG diagram
        </a>
      </div>
    </div>
    <figcaption v-if="props.caption || props.alt" class="padai-diagram-caption">
      {{ props.caption ?? props.alt }}
    </figcaption>
  </figure>
</template>

<style scoped>
.padai-diagram {
  margin: 1.5rem 0;
}

.padai-diagram-frame {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--vp-c-border);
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
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 180px;
  color: var(--vp-c-text-2);
  font-size: 13px;
}

.padai-diagram-fallback img {
  max-width: 100%;
  height: auto;
}

.padai-diagram-link {
  color: var(--vp-c-brand-1);
  font-weight: 500;
  text-decoration: underline;
}

.padai-diagram-caption {
  margin-top: 8px;
  text-align: center;
  font-size: 13px;
  color: var(--vp-c-text-2);
}
</style>
