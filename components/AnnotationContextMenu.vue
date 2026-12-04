<template>
  <UDropdownMenu
    :open="point !== null"
    :items="items"
    :modal="true"
    :content="{ reference, side: 'bottom', align: 'start', collisionPadding: 8, onCloseAutoFocus }"
    :ui="{ content: 'min-w-48' }"
    @update:open="open => { if (!open) emit('dismiss') }"
  >
    <span class="pointer-events-none sr-only">Annotation actions</span>
  </UDropdownMenu>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Point } from '../domain/workspace'

const props = defineProps<{ point: Point | null, shared?: boolean, selectionCount: number, pasteAvailable: boolean }>()
const emit = defineEmits<{
  edit: []
  copy: []
  paste: []
  move: []
  visibility: [shared: boolean]
  remove: []
  dismiss: []
  'return-focus': []
}>()
const reference = {
  getBoundingClientRect() {
    const point = props.point
    return new DOMRect(point?.x ?? 0, point?.y ?? 0, 0, 0)
  },
}
const items = computed(() => [
  ...(props.selectionCount === 1 ? [{ label: 'Edit', icon: 'i-lucide-pencil', onSelect: () => emit('edit') }] : []),
  { label: 'Copy', icon: 'i-lucide-copy', onSelect: () => emit('copy') },
  ...(props.pasteAvailable ? [{ label: 'Paste', icon: 'i-lucide-clipboard-paste', onSelect: () => emit('paste') }] : []),
  { label: props.selectionCount > 1 ? 'Move selection' : 'Move', icon: 'i-lucide-move', onSelect: () => emit('move') },
  {
    label: 'Change Visibility',
    icon: 'i-lucide-eye',
    children: [false, true].map(shared => ({
      type: 'checkbox' as const,
      checked: props.shared === shared,
      label: shared ? 'Shared' : 'Private',
      onUpdateChecked: () => undefined,
      onSelect: () => emit('visibility', shared),
    })),
  },
  ...(props.selectionCount ? [{
    label: props.selectionCount > 1 ? 'Delete selection' : 'Delete',
    icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => emit('remove'),
  }] : []),
])

function onCloseAutoFocus(event: Event): void {
  event.preventDefault()
  emit('return-focus')
}
</script>
