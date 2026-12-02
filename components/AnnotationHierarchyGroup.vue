<template>
  <section :aria-label="name" class="grid gap-1">
    <h3 class="subsection-label m-0 border-b border-[var(--line-soft)] pb-1">{{ name }}</h3>
    <div
      v-for="annotation in annotations"
      :key="annotation.id"
      v-memo="[annotation, selection.has(annotation.id), selection.size === 1 && selection.has(annotation.id), disabled, zonePublication]"
      class="annotation-hierarchy-row flex min-w-0 items-center rounded-sm border border-transparent pr-1"
      :class="{ 'is-selected': selection.has(annotation.id) }"
    >
      <button
        type="button"
        :aria-current="selection.size === 1 && selection.has(annotation.id) ? 'true' : undefined"
        :aria-pressed="selection.has(annotation.id)"
        :aria-description="publication[annotation.playerShared ? 'shared' : 'private'].description"
        aria-keyshortcuts="Shift+F10"
        class="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-sm px-2 text-left text-sm text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--focus)] disabled:opacity-50"
        :disabled="disabled"
        @click="emit('select', annotation.id, $event.ctrlKey || $event.metaKey || $event.shiftKey)"
        @contextmenu.prevent="openMenu($event, annotation.id)"
        @keydown="openMenuFromKeyboard($event, annotation.id)"
      >
        <span class="size-2.5 shrink-0 rounded-full border border-[var(--line-strong)]" :style="{ backgroundColor: annotation.color }" aria-hidden="true" />
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ annotation.label || annotationKindName(annotation.geometry.kind) }}</span>
        <span
          class="inline-flex shrink-0 gap-1 text-[var(--text-muted)]"
          :title="publication[annotation.playerShared ? 'shared' : 'private'].description"
          aria-hidden="true"
        >
          <UIcon :name="annotation.playerShared ? sharedIcon : privateIcon" class="shrink-0" />
          <UIcon v-if="annotation.playerShared && publication.shared.parentBlocked" name="i-lucide-lock-keyhole" class="shrink-0" />
        </span>
        <span class="grid size-4 shrink-0 place-items-center text-[var(--accent)]" aria-hidden="true">
          <UIcon v-if="selection.has(annotation.id)" name="i-lucide-check" class="size-4" data-testid="annotation-selection-indicator" />
        </span>
      </button>
      <HierarchyActionsButton
        :item-label="annotation.label || annotationKindName(annotation.geometry.kind)"
        :disabled="disabled"
        @open="(_event, opener, point) => emit('context', annotation.id, point, opener)"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { annotationKindName, type MapAnnotation } from '../domain/map-annotations'
import type { Point, PublicationMode } from '../domain/workspace'
import { annotationPublicationStatus, publicationPresentation } from '../utils/publication-presentation'
import HierarchyActionsButton from './HierarchyActionsButton.vue'

const props = defineProps<{
  name: string
  annotations: readonly MapAnnotation[]
  zonePublication?: PublicationMode
  selection: ReadonlySet<string>
  disabled: boolean
}>()
const privateIcon = publicationPresentation('hidden').icon
const sharedIcon = publicationPresentation('revealed').icon
const publication = computed(() => ({
  private: annotationPublicationStatus(false),
  shared: annotationPublicationStatus(true, props.zonePublication),
}))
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
.annotation-hierarchy-row:not(.is-selected):hover {
  background: var(--panel-soft);
}

.annotation-hierarchy-row.is-selected {
  border-color: var(--accent);
  background: var(--accent-soft);
  font-weight: 600;
}
</style>
