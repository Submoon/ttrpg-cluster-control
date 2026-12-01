<template>
  <nav class="grid gap-3" aria-label="Saved annotations">
    <div class="panel-heading">
      <h2 class="m-0 text-xl">Annotations</h2>
    </div>
    <section v-for="group in groups" :key="group.id" :aria-label="group.name" class="grid gap-1">
      <h3 class="subsection-label m-0 border-b border-[var(--line-soft)] pb-1">{{ group.name }}</h3>
      <UButton
        v-for="annotation in group.annotations"
        :key="annotation.id"
        block
        color="neutral"
        :variant="annotation.id === selectedId ? 'soft' : 'ghost'"
        :aria-current="annotation.id === selectedId ? 'true' : undefined"
        :aria-description="annotation.playerShared ? 'Shared with players' : 'Private'"
        aria-keyshortcuts="Shift+F10"
        class="min-h-10 justify-start text-left"
        :disabled="disabled"
        @click="emit('select', annotation.id, group.id)"
        @contextmenu.prevent="openMenu($event, annotation.id)"
        @keydown="openMenuFromKeyboard($event, annotation.id)"
      >
        <span class="size-2.5 shrink-0 rounded-full border border-[var(--line-strong)]" :style="{ backgroundColor: annotation.color }" aria-hidden="true" />
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ annotation.label || annotationKindName(annotation.geometry.kind) }}</span>
        <UIcon :name="annotation.playerShared ? 'i-lucide-eye' : 'i-lucide-eye-off'" class="shrink-0" aria-hidden="true" />
      </UButton>
    </section>
    <p v-if="!groups.length" class="empty-copy m-0">No annotations yet. Use Add to draw a shape or place text.</p>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { annotationKindName } from '../domain/map-annotations'
import type { LocalWorkspace, Point } from '../domain/workspace'

const props = defineProps<{ cluster: LocalWorkspace['cluster'], selectedId?: string, disabled: boolean }>()
const emit = defineEmits<{
  select: [id: string, zoneId?: string]
  context: [id: string, point: Point, opener: HTMLElement]
}>()
const groups = computed(() => ([
  { id: undefined, name: `Jump Cluster · ${props.cluster.name}`, annotations: props.cluster.annotations },
  ...props.cluster.systems.map(zone => ({ id: zone.id, name: `Zone · ${zone.name}`, annotations: zone.annotations })),
].filter(group => group.annotations.length)))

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
