<template>
  <button
    type="button"
    class="grid size-[var(--control-size)] shrink-0 place-items-center rounded-sm text-[var(--text-muted)] hover:bg-[var(--control-hover)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--focus)] disabled:opacity-50"
    :aria-label="label"
    :title="label"
    aria-haspopup="menu"
    @keydown.enter.stop
    @keydown.space.stop
    @click.stop="openMenu"
  >
    <UIcon name="i-lucide-ellipsis" class="size-4" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Point } from '../domain/workspace'

const props = defineProps<{ itemLabel: string }>()
const emit = defineEmits<{ open: [event: MouseEvent, opener: HTMLElement, point: Point] }>()
const label = computed(() => `More actions for ${props.itemLabel}`)

function openMenu(event: MouseEvent): void {
  const opener = event.currentTarget
  if (!(opener instanceof HTMLElement)) return
  const bounds = opener.getBoundingClientRect()
  emit('open', event, opener, { x: bounds.left, y: bounds.bottom })
}
</script>
