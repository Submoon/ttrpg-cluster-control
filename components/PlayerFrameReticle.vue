<template>
  <g class="player-frame-reticle" fill="none" aria-hidden="true" pointer-events="none">
    <g v-for="angle in [0, 90, 180, 270]" :key="angle" :transform="`rotate(${angle})`">
      <path class="reticle-corner" d="M0 8 V0 H8" vector-effect="non-scaling-stroke" />
    </g>
  </g>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'

const emit = defineEmits<{ finished: [] }>()
let timeout: number
onMounted(() => { timeout = window.setTimeout(() => emit('finished'), 1400) })
onBeforeUnmount(() => window.clearTimeout(timeout))
</script>

<style scoped>
.reticle-corner {
  stroke: var(--map-selected);
  stroke-width: 3;
  stroke-linejoin: round;
  transform: translate(-11px, -11px);
}

@media (prefers-reduced-motion: no-preference) {
  .player-frame-reticle { animation: reticle-visibility 1.4s linear both; }
  .reticle-corner { animation: reticle-close 520ms cubic-bezier(.25, .5, .5, 1) both; }
}

@keyframes reticle-close {
  from { transform: translate(-54px, -54px) scale(1.6); }
  to { transform: translate(-11px, -11px); }
}

@keyframes reticle-visibility {
  0%, 100% { opacity: 0; }
  6%, 80% { opacity: 1; }
}
</style>
