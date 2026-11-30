<template>
  <section ref="controls" class="workspace-dock-placement-controls" aria-label="Map annotation controls">
    <template v-if="draft">
      <p class="workspace-dock-placement-instruction" role="status">
        <template v-if="!draft.firstCorner">Place the first corner.</template>
        <template v-else>
          Jump Cluster · {{ ownerName }}
          <template v-if="!draft.oppositeCorner || draft.movingCorner === 1"> · Place the opposite corner.</template>
          <template v-else-if="draft.movingCorner === 0"> · Place the first corner.</template>
        </template>
      </p>
      <template v-if="draft.oppositeCorner">
        <template v-if="draft.editingId">
          <UButton
            ref="firstCornerButton"
            size="xs"
            color="neutral"
            :variant="draft.movingCorner === 0 ? 'soft' : 'outline'"
            :aria-pressed="draft.movingCorner === 0"
            :disabled="busy"
            @click="emit('move-corner', 0)"
          >
            Move first corner
          </UButton>
          <UButton
            size="xs"
            color="neutral"
            :variant="draft.movingCorner === 1 ? 'soft' : 'outline'"
            :aria-pressed="draft.movingCorner === 1"
            :disabled="busy"
            @click="emit('move-corner', 1)"
          >
            Move opposite corner
          </UButton>
        </template>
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
        <USelect
          :model-value="draft.color"
          :items="colors"
          aria-label="Annotation color"
          size="sm"
          class="w-28"
          :disabled="busy"
          @update:model-value="emit('color', $event)"
        >
          <template #leading>
            <span aria-hidden="true" class="annotation-color-swatch" :style="{ backgroundColor: draft.color }" />
          </template>
          <template #item-leading="{ item }">
            <span aria-hidden="true" class="annotation-color-swatch" :style="{ backgroundColor: item.value }" />
          </template>
        </USelect>
        <UButton
          size="xs"
          color="primary"
          :loading="busy"
          :disabled="draft.movingCorner !== null"
          @click="emit('save')"
        >
          {{ draft.editingId ? 'Apply changes' : 'Save annotation' }}
        </UButton>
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
          ref="editButton"
          size="xs"
          color="neutral"
          variant="outline"
          :disabled="!selectedId || busy"
          @click="emit('edit')"
        >
          Edit annotation
        </UButton>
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
import { ANNOTATION_COLOR_PALETTE, MAX_ANNOTATION_LABEL_LENGTH, type MapAnnotation } from '../domain/map-annotations'
import type { RectangleAnnotationDraft, RectangleCorner } from '../composables/editor-workflows/useMapAnnotations'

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
  edit: []
  'move-corner': [corner: RectangleCorner]
  label: [label: string]
  color: [color: string]
  save: []
  remove: []
  cancel: []
}>()

const choices = computed(() => props.annotations.map((annotation, index) => ({
  value: annotation.id,
  label: annotation.label || `Rectangle ${index + 1}`,
})))
const colors = computed(() => {
  const color = props.draft?.color
  if (!color || ANNOTATION_COLOR_PALETTE.some(choice => choice.value === color)) return ANNOTATION_COLOR_PALETTE
  return [...ANNOTATION_COLOR_PALETTE, { label: 'Saved color', value: color }]
})
const controls = ref<HTMLElement | null>(null)
const drawButton = ref<ComponentPublicInstance | null>(null)
const editButton = ref<ComponentPublicInstance | null>(null)
const firstCornerButton = ref<ComponentPublicInstance | null>(null)

watch(() => props.draft, async (current, previous) => {
  if (!controls.value?.contains(document.activeElement)) return
  if (current?.editingId && !previous) {
    await nextTick()
    firstCornerButton.value?.$el.focus()
  } else if (!current && previous) {
    await nextTick()
    const destination = previous.editingId && props.selectedId ? editButton : drawButton
    destination.value?.$el.focus()
  }
})
</script>

<style scoped>
.annotation-color-swatch {
  width: 0.75rem;
  height: 0.75rem;
  flex: none;
  border-radius: 50%;
}
</style>
