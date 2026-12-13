<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vitepress';

const route = useRoute();
const progress = ref(0);
let rafId: number | null = null;

function computeProgress() {
  rafId = null;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const docEl = document.documentElement;
  const maxScroll = docEl.scrollHeight - window.innerHeight;
  if (maxScroll <= 0) {
    progress.value = 0;
    return;
  }
  const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  progress.value = ratio;
}

function scheduleUpdate() {
  if (rafId !== null) return;
  rafId = window.requestAnimationFrame(computeProgress);
}

onMounted(() => {
  computeProgress();
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate, { passive: true });
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('scroll', scheduleUpdate);
    window.removeEventListener('resize', scheduleUpdate);
    if (rafId !== null) window.cancelAnimationFrame(rafId);
  }
});

watch(
  () => route.path,
  () => {
    progress.value = 0;
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(computeProgress);
    }
  },
);
</script>

<template>
  <div class="padai-reading-progress" aria-hidden="true">
    <div
      class="padai-reading-progress-fill"
      :style="{ transform: `scaleX(${progress})` }"
    />
  </div>
</template>

<style scoped>
.padai-reading-progress {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 3px;
  z-index: 60;
  pointer-events: none;
  background: transparent;
}

.padai-reading-progress-fill {
  width: 100%;
  height: 100%;
  transform-origin: left center;
  background: var(--vp-c-brand-1);
  will-change: transform;
  transition: transform 60ms linear;
}

@media (prefers-reduced-motion: reduce) {
  .padai-reading-progress-fill {
    transition: none;
  }
}
</style>
