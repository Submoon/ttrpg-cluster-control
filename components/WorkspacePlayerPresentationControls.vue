<template>
  <UDropdownMenu :items="items" :content="{ align: 'end' }">
    <UButton
      class="workspace-control workspace-map-icon-control"
      color="neutral"
      :variant="active ? 'soft' : 'outline'"
      size="sm"
      icon="i-lucide-monitor-up"
      aria-label="Player presentation"
      :aria-description="active ? 'Presentation active' : undefined"
    />
  </UDropdownMenu>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'

const props = defineProps<{
  active: boolean
  starting: boolean
  targetKind: 'zone' | 'route' | 'zone-object' | 'branch-object' | null
}>()
const emit = defineEmits<{ start: []; 'frame-view': []; 'frame-element': []; 'open-object': [] }>()
const items = computed<DropdownMenuItem[]>(() => [
  {
    label: props.starting ? 'Connecting presentation…' : props.active ? 'Presentation active' : 'Start presentation',
    icon: 'i-lucide-monitor-up',
    disabled: props.starting || props.active,
    onSelect: () => emit('start'),
  },
  {
    label: 'Frame on view',
    icon: 'i-lucide-scan',
    disabled: !props.active,
    onSelect: () => emit('frame-view'),
  },
  {
    label: 'Frame on element',
    icon: props.targetKind === 'route' ? 'i-lucide-route' : 'i-lucide-crosshair',
    disabled: !props.active || !props.targetKind,
    onSelect: () => emit('frame-element'),
  },
  {
    label: 'Frame on element and open details',
    icon: 'i-lucide-scan-eye',
    disabled: !props.active || (props.targetKind !== 'zone-object' && props.targetKind !== 'branch-object'),
    onSelect: () => emit('open-object'),
  },
])
</script>
