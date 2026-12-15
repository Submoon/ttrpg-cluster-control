<template>
  <section
    id="workspace-tool-guide"
    class="workspace-tool-guide"
    aria-labelledby="workspace-tool-guide-title"
    data-testid="workspace-tool-guide"
    data-map-obstruction
  >
    <header class="workspace-tool-guide-header">
      <h2 id="workspace-tool-guide-title" class="workspace-tool-guide-title">{{ resolved.title }}</h2>
      <UTooltip text="Hide tool guide" :kbds="['?']">
        <UButton
          class="workspace-tool-guide-close"
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-x"
          aria-label="Hide tool guide"
          aria-keyshortcuts="Shift+?"
          @click="emit('close')"
        />
      </UTooltip>
    </header>

    <p v-if="tip" class="workspace-tool-guide-tip">{{ tip }}</p>
    <!-- The editor page moves its live placement status here while the guide is open. -->
    <div id="workspace-tool-guide-status" class="workspace-tool-guide-status" />

    <dl class="workspace-tool-guide-gestures" aria-labelledby="workspace-tool-guide-title">
      <div
        v-for="(gesture, index) in toolGestures"
        :key="`${resolved.guide.id}-${index}`"
        class="workspace-tool-guide-row"
        :class="stepState(gesture)"
        :aria-current="stepState(gesture) === 'is-current' ? 'step' : undefined"
      >
        <dt>
          <UIcon v-if="stepState(gesture) === 'is-done'" name="i-lucide-check" aria-hidden="true" />
          <span v-else-if="gesture.step !== undefined" class="workspace-tool-guide-step">{{ gesture.step + 1 }}</span>
          {{ gesture.input }}
        </dt>
        <dd>
          {{ gesture.effect }}<span v-if="stepState(gesture) === 'is-done'" class="sr-only"> (done)</span>
        </dd>
      </div>
    </dl>

    <h3 id="workspace-tool-guide-navigation" class="workspace-tool-guide-subtitle">Navigate</h3>
    <dl class="workspace-tool-guide-gestures" aria-labelledby="workspace-tool-guide-navigation">
      <div v-for="gesture in navigationGestures" :key="gesture.input" class="workspace-tool-guide-row">
        <dt>{{ gesture.input }}</dt>
        <dd>{{ gesture.effect }}</dd>
      </div>
    </dl>

    <UButton
      class="workspace-tool-guide-help"
      color="neutral"
      variant="link"
      size="sm"
      trailing-icon="i-lucide-arrow-right"
      :aria-label="`More about ${resolved.guide.title} in Help`"
      @click="emit('open-help', resolved.guide.help)"
    >More in Help</UButton>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  mapNavigationGestures,
  type MapGesture,
  type MapGuidePointer,
  type MapHelpSection,
  type ResolvedMapToolGuide,
} from '../utils/map-tool-guides'

const { resolved, tip = '' } = defineProps<{ resolved: ResolvedMapToolGuide; tip?: string }>()
const emit = defineEmits<{ 'close': []; 'open-help': [section: MapHelpSection] }>()

/** Rows follow the primary pointer; a hybrid device switches when its primary pointer changes. */
const pointer = ref<MapGuidePointer>('mouse')
let coarsePointer: MediaQueryList | undefined
function syncPointer(): void { pointer.value = coarsePointer?.matches ? 'touch' : 'mouse' }

onMounted(() => {
  coarsePointer = window.matchMedia('(pointer: coarse)')
  syncPointer()
  coarsePointer.addEventListener('change', syncPointer)
})
onUnmounted(() => coarsePointer?.removeEventListener('change', syncPointer))

const toolGestures = computed(() => resolved.guide.gestures[pointer.value])
const navigationGestures = computed(() => mapNavigationGestures[pointer.value])

function stepState(gesture: MapGesture): 'is-done' | 'is-current' | 'is-pending' | undefined {
  if (gesture.step === undefined || resolved.step === null) return undefined
  if (gesture.step < resolved.step) return 'is-done'
  return gesture.step === resolved.step ? 'is-current' : 'is-pending'
}
</script>

<style scoped>
.workspace-tool-guide {
  position: absolute;
  /* Above the zoom and playback controls that share the bottom controls' stacking context. */
  z-index: 1;
  bottom: calc(100% + 0.45rem);
  left: var(--workspace-tool-guide-inset, 0px);
  width: 17rem;
  max-width: calc(100vw - 1.6rem);
  max-height: calc(100dvh - var(--workspace-map-chrome-clearance, 4.8rem) - 6rem);
  overflow-y: auto;
  border: 1px solid var(--line-soft);
  border-radius: 0.35rem;
  padding: 0.45rem 0.75rem 0.3rem;
  background: var(--panel-bg);
  color: var(--text-primary);
  box-shadow: 0 0.2rem 0.6rem rgb(0 0 0 / 10%);
  pointer-events: auto;
}
.workspace-tool-guide-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.workspace-tool-guide-title {
  margin: 0;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.05rem;
  font-weight: 400;
  line-height: 1.25;
}
.workspace-tool-guide-status:empty { display: none; }
.workspace-tool-guide-tip { margin: 0.15rem 0 0.35rem; color: var(--accent); font-size: 0.8rem; line-height: 1.4; }
.workspace-tool-guide-status { margin: 0.15rem 0 0.35rem; }
/* A placement status moved here drops its floating treatment and reads as the guide's current instruction. */
.workspace-tool-guide-status :deep(.annotation-placement) {
  position: static;
  width: auto;
  max-width: none;
  padding: 0;
  transform: none;
  border: 0;
  background: none;
  box-shadow: none;
  color: var(--text-primary);
  text-align: start;
}
.workspace-tool-guide-subtitle {
  margin: 0.45rem 0 0;
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 500;
}
.workspace-tool-guide-gestures { margin: 0; }
.workspace-tool-guide-row {
  display: grid;
  grid-template-columns: minmax(0, 6.6rem) minmax(0, 1fr);
  gap: 0.6rem;
  padding: 0.28rem 0;
  border-top: 1px solid var(--line-soft);
  font-size: 0.8rem;
  line-height: 1.35;
}
.workspace-tool-guide-row dt {
  display: flex;
  align-items: baseline;
  gap: 0.3rem;
  color: var(--text-secondary);
  font-family: Consolas, monospace;
  font-size: 0.72rem;
}
.workspace-tool-guide-row dd { margin: 0; }
.workspace-tool-guide-step {
  display: inline-grid;
  flex: none;
  width: 1.05rem;
  height: 1.05rem;
  place-items: center;
  border: 1px solid currentcolor;
  border-radius: 50%;
  font-size: 0.65rem;
}
.workspace-tool-guide-row.is-current dt,
.workspace-tool-guide-row.is-current dd { color: var(--accent); }
.workspace-tool-guide-row.is-current dd { font-weight: 500; }
.workspace-tool-guide-row.is-done dd { color: var(--text-secondary); text-decoration: line-through; }
.workspace-tool-guide-row.is-pending { color: var(--text-secondary); }
.workspace-tool-guide-help { margin-top: 0.1rem; padding-inline: 0; }
@media (pointer: coarse) {
  .workspace-tool-guide-close,
  .workspace-tool-guide-help { min-width: var(--control-size); min-height: var(--control-size); }
}
</style>
