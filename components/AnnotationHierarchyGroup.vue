<template>
  <section :aria-label="name" class="grid gap-1">
    <h3 class="subsection-label m-0 border-b border-[var(--line-soft)] pb-1">{{ name }}</h3>
    <button
      v-for="annotation in annotations"
      :key="annotation.id"
      v-memo="[annotation, selection.has(annotation.id), selection.size === 1 && selection.has(annotation.id), disabled]"
      type="button"
      :aria-current="selection.size === 1 && selection.has(annotation.id) ? 'true' : undefined"
      :aria-pressed="selection.has(annotation.id)"
      :aria-description="annotation.playerShared ? 'Shared with players' : 'Private'"
      aria-keyshortcuts="Shift+F10"
      class="annotation-hierarchy-row flex min-h-10 min-w-0 items-center gap-2 rounded-sm border border-transparent px-2 text-left text-sm text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] disabled:opacity-50"
      :disabled="disabled"
      @click="emit('select', annotation.id, $event.ctrlKey || $event.metaKey || $event.shiftKey)"
      @contextmenu.prevent="openMenu($event, annotation.id)"
      @keydown="openMenuFromKeyboard($event, annotation.id)"
    >
      <span class="size-2.5 shrink-0 rounded-full border border-[var(--line-strong)]" :style="{ backgroundColor: annotation.color }" aria-hidden="true" />
      <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ annotation.label || annotationKindName(annotation.geometry.kind) }}</span>
      <UIcon :name="annotation.playerShared ? 'i-lucide-eye' : 'i-lucide-eye-off'" class="shrink-0" aria-hidden="true" />
      <span class="grid size-4 shrink-0 place-items-center text-[var(--accent)]" aria-hidden="true">
        <UIcon v-if="selection.has(annotation.id)" name="i-lucide-check" class="size-4" data-testid="annotation-selection-indicator" />
      </span>
    </button>
  </section>
</template>

<script setup lang="ts">
import { annotationKindName, type MapAnnotation } from '../domain/map-annotations'
import type { Point } from '../domain/workspace'

const props = defineProps<{ name: string, annotations: readonly MapAnnotation[], selection: ReadonlySet<string>, disabled: boolean }>()
const emit = defineEmits<{
  select: [id: string, toggle: boolean]
  context: [id: string, point: Point, opener: HTMLElement]
}>()

function openMenu(event: MouseEvent, id: string): void {
  if (!props.disabled && event.currentTarget instanceof HTMLElement) {
    emit('context', id, { x: event.clientX, y: event.clientY }, event.currentTarget)
  }
}

function openMenuFromKeyboard(event: KeyboardEvent, id: string): void {
  if (props.disabled || event.repeat || (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey))
    || !(event.currentTarget instanceof HTMLElement)) return
  event.preventDefault()
  event.stopPropagation()
  const bounds = event.currentTarget.getBoundingClientRect()
  emit('context', id, { x: bounds.left, y: bounds.bottom }, event.currentTarget)
}
</script>

<style scoped>
.annotation-hierarchy-row[aria-pressed='false']:hover {
  background: var(--panel-soft);
}

.annotation-hierarchy-row[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
  font-weight: 600;
}
</style>
