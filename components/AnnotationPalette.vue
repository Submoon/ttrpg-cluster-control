<template>
  <section class="annotation-palette" aria-labelledby="annotation-palette-title">
    <header class="px-3 pt-3 pb-2">
      <h2 id="annotation-palette-title" class="object-title m-0 text-lg">Add annotation</h2>
      <p class="mt-1 mb-0 text-sm text-[var(--text-secondary)]">Choose a tool, then mark the map.</p>
    </header>
    <section v-for="group in groups" :key="group.id" class="annotation-tool-group" :aria-labelledby="group.id">
      <h3 :id="group.id" class="section-kicker mx-2 mt-0 mb-1">{{ group.label }}</h3>
      <UButton
        v-for="tool in group.tools"
        :key="tool.kind"
        type="button"
        color="neutral"
        variant="ghost"
        class="annotation-tool"
        :icon="tool.icon"
        :ui="{ leadingIcon: 'text-[var(--accent)]' }"
        :aria-label="tool.action"
        :aria-describedby="`annotation-tool-${tool.kind}-hint`"
        :data-tutorial-add="`annotation-${tool.kind}`"
        :disabled="busy"
        @click="emit('choose', tool.kind)"
      >
        <span>{{ tool.name }}</span>
        <span :id="`annotation-tool-${tool.kind}-hint`" class="annotation-tool-hint">{{ tool.hint }}</span>
      </UButton>
    </section>
  </section>
</template>

<script setup lang="ts">
import type { AnnotationKind } from '../domain/map-annotations'

defineProps<{ busy: boolean }>()
const emit = defineEmits<{ choose: [kind: Exclude<AnnotationKind, 'polyline'>] }>()

const groups = [
  { id: 'annotation-text-lines', label: 'Text and lines', tools: [
    { kind: 'text', name: 'Text', action: 'Place text', icon: 'i-lucide-type', hint: 'Click to anchor a note' },
    { kind: 'line', name: 'Line', action: 'Draw line', icon: 'i-lucide-slash', hint: 'Start and end points' },
  ] },
  { id: 'annotation-areas', label: 'Areas', tools: [
    { kind: 'rectangle', name: 'Rectangle', action: 'Draw rectangle', icon: 'i-lucide-square', hint: 'Opposite corners' },
    { kind: 'circle', name: 'Circle', action: 'Draw circle', icon: 'i-lucide-circle', hint: 'Center and edge' },
    { kind: 'polygon', name: 'Polygon', action: 'Draw polygon', icon: 'i-lucide-pentagon', hint: 'Three or more vertices' },
  ] },
] as const
</script>

<style scoped>
.annotation-tool-group {
  border-top: 1px solid var(--line-soft);
  padding: .5rem .25rem;
}
.annotation-tool {
  width: 100%;
  min-height: 2.25rem;
  justify-content: flex-start;
  padding-inline: .5rem;
  text-align: start;
  white-space: normal;
}
.annotation-tool-hint {
  margin-inline-start: auto;
  color: var(--text-secondary);
  font-size: .75rem;
  font-weight: 400;
  text-align: end;
}
@media (pointer: coarse) {
  .annotation-tool { min-height: var(--control-size); }
}
</style>
