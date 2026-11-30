<template>
  <section ref="controls" class="workspace-dock-placement-controls" aria-label="Map annotation controls">
    <template v-if="draft">
      <p class="workspace-dock-placement-instruction" role="status">
        <template v-if="!draft.firstCorner">Place the first corner.</template>
        <template v-else>
          Jump Cluster · {{ ownerName }}
          <template v-if="!draft.oppositeCorner"> · Place the opposite corner.</template>
        </template>
      </p>
      <template v-if="draft.oppositeCorner">
        <UInput
          :model-value="draft.label"
          aria-label="Annotation label"
          placeholder="Label (optional)"
          size="sm"
          class="max-w-44"
          :maxlength="MAX_ANNOTATION_LABEL_LENGTH"
          :disabled="busy"
          @update:model-value="emit('label', String($event))"
          @keydown.enter.prevent="emit('save')"
        />
        <UButton size="xs" color="primary" :loading="busy" @click="emit('save')">Save annotation</UButton>
      </template>
      <UButton size="xs" color="neutral" variant="ghost" :disabled="busy" @click="emit('cancel')">Cancel</UButton>
    </template>
    <template v-else>
      <UButton
        ref="drawButton"
        size="xs"
        color="primary"
        variant="outline"
        icon="i-lucide-square"
        :disabled="busy"
        @click="emit('start-rectangle')"
      >
        Draw rectangle
      </UButton>
      <template v-if="annotations.length">
        <USelect
          :model-value="selectedId"
          :items="choices"
          placeholder="Saved annotations"
          aria-label="Saved annotations"
          size="sm"
          class="w-40"
          :disabled="busy"
          @update:model-value="emit('select', $event)"
        />
        <UButton
          size="xs"
          color="error"
          variant="ghost"
          :disabled="!selectedId || busy"
          @click="emit('remove')"
        >
          Delete annotation
        </UButton>
      </template>
    </template>
    <p v-if="error" class="m-0 text-xs error-text" role="alert">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch, type ComponentPublicInstance } from 'vue'
import { MAX_ANNOTATION_LABEL_LENGTH, type MapAnnotation } from '../domain/map-annotations'
import type { RectangleAnnotationDraft } from '../composables/editor-workflows/useMapAnnotations'

const props = defineProps<{
  annotations: readonly MapAnnotation[]
  draft: RectangleAnnotationDraft | null
  ownerName: string
  selectedId?: string
  busy: boolean
  error: string
}>()

const emit = defineEmits<{
  'start-rectangle': []
  select: [id: string]
  label: [label: string]
  save: []
  remove: []
  cancel: []
}>()

const choices = computed(() => props.annotations.map((annotation, index) => ({
  value: annotation.id,
  label: annotation.label || `Rectangle ${index + 1}`,
})))
const controls = ref<HTMLElement | null>(null)
const drawButton = ref<ComponentPublicInstance | null>(null)

watch(() => props.draft, async (current, previous) => {
  if (current || !previous || !controls.value?.contains(document.activeElement)) return
  await nextTick()
  drawButton.value?.$el.focus()
})
</script>
