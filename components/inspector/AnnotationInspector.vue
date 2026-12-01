<template>
  <section class="grid min-h-0 content-start gap-4 overflow-auto px-4 pb-4" aria-label="Annotation details">
    <div class="panel-heading">
      <h2 class="m-0 break-words text-xl">{{ title }}</h2>
      <p v-if="ownerName" class="empty-copy mt-1 mb-0">{{ ownerName }}</p>
    </div>

    <template v-if="draft">
      <template v-if="draft.finished">
        <UFormField :label="draft.kind === 'text' ? 'Annotation text' : 'Annotation label'" :required="draft.kind === 'text'">
          <UInput
            ref="labelInput"
            :model-value="draft.label"
            :placeholder="draft.kind === 'text' ? 'Text on the map' : 'Optional'"
            :maxlength="MAX_ANNOTATION_LABEL_LENGTH"
            :disabled="busy"
            class="w-full"
            @update:model-value="emit('label', String($event))"
            @keydown.enter.prevent="canSave && emit('save')"
          />
        </UFormField>
        <UFormField label="Annotation color">
          <MarkerColorField
            :model-value="draft.color === DEFAULT_ANNOTATION_COLOR ? null : draft.color"
            :default-color="DEFAULT_ANNOTATION_COLOR"
            trigger-id="annotation-color"
            hex-input-id="annotation-hex-color"
            label="Annotation color"
            :disabled="busy"
            @update:model-value="emit('color', $event ?? DEFAULT_ANNOTATION_COLOR)"
          />
        </UFormField>
        <div v-if="draft.editingId" class="grid gap-2 border-y border-[var(--line-soft)] py-3">
          <p class="empty-copy m-0">Select a point on the map or choose one below.</p>
          <USelect
            v-if="draft.kind === 'polygon'"
            :model-value="draft.movingPoint ?? undefined"
            :items="vertexChoices"
            aria-label="Move polygon vertex"
            placeholder="Move a vertex"
            size="sm"
            :disabled="busy"
            @update:model-value="emit('move-point', $event)"
          />
          <div v-else class="flex flex-wrap gap-2">
            <UButton
              v-for="(pointName, index) in annotationPointNames[draft.kind]"
              :key="pointName"
              size="sm"
              color="neutral"
              :variant="draft.movingPoint === index ? 'soft' : 'outline'"
              :aria-pressed="draft.movingPoint === index"
              :disabled="busy"
              @click="emit('move-point', index)"
            >
              Move {{ pointName }}
            </UButton>
          </div>
        </div>
      </template>
      <p v-else class="empty-copy m-0">Place the points on the map.</p>

      <div class="flex flex-wrap gap-2">
        <UButton
          v-if="draft.finished"
          size="sm"
          color="primary"
          :loading="busy"
          :disabled="!canSave"
          @click="emit('save')"
        >
          {{ draft.editingId ? 'Apply changes' : 'Save annotation' }}
        </UButton>
        <UButton size="sm" color="neutral" variant="ghost" :disabled="busy" @click="emit('cancel')">Cancel</UButton>
      </div>
    </template>
    <template v-else-if="annotation">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-[var(--line-soft)] py-3 text-sm">
        <span class="flex items-center gap-2">
          <span class="size-3 rounded-full border border-[var(--line-strong)]" :style="{ backgroundColor: annotation.color }" aria-hidden="true" />
          <span v-if="annotation.label">{{ annotationKindName(annotation.geometry.kind) }}</span>
        </span>
        <span class="flex items-center gap-2">
          <UIcon :name="annotation.playerShared ? 'i-lucide-eye' : 'i-lucide-eye-off'" aria-hidden="true" />
          {{ annotation.playerShared ? 'Shared with players' : 'Private' }}
        </span>
      </div>
      <div class="flex flex-wrap gap-2">
        <UButton ref="editButton" icon="i-lucide-pencil" color="primary" variant="soft" size="sm" :disabled="busy" @click="emit('edit')">
          Edit annotation
        </UButton>
        <UButton icon="i-lucide-move" color="neutral" variant="outline" size="sm" :disabled="busy" @click="emit('move')">
          Move annotation
        </UButton>
        <UButton color="neutral" variant="outline" size="sm" :disabled="busy" @click="emit('set-publication', !annotation.playerShared)">
          {{ annotation.playerShared ? 'Unpublish annotation' : 'Publish annotation' }}
        </UButton>
        <UButton icon="i-lucide-trash-2" color="error" variant="ghost" size="sm" :disabled="busy" @click="emit('remove')">
          Delete annotation
        </UButton>
      </div>
    </template>
    <p v-else class="empty-copy m-0">Select an annotation on the map or in Hierarchy.</p>

    <p v-if="error" class="m-0 text-sm error-text" role="alert">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch, type ComponentPublicInstance } from 'vue'
import MarkerColorField from './MarkerColorField.vue'
import { DEFAULT_ANNOTATION_COLOR, MAX_ANNOTATION_LABEL_LENGTH, annotationKindName, type MapAnnotation } from '../../domain/map-annotations'
import { annotationPointNames, type AnnotationDraft } from '../../composables/editor-workflows/useMapAnnotations'

const props = defineProps<{
  annotation?: MapAnnotation
  draft: AnnotationDraft | null
  ownerName: string
  busy: boolean
  error: string
  canSave: boolean
}>()
const emit = defineEmits<{
  edit: []
  move: []
  'move-point': [index: number]
  label: [label: string]
  color: [color: string]
  save: []
  'set-publication': [shared: boolean]
  remove: []
  cancel: []
}>()

const title = computed(() => {
  if (props.draft) {
    if (props.draft.editingId) return 'Edit annotation'
    return `New ${annotationKindName(props.draft.kind).toLowerCase()} annotation`
  }
  return props.annotation?.label || (props.annotation ? annotationKindName(props.annotation.geometry.kind) : 'Annotations')
})
const vertexChoices = computed(() => props.draft?.points.map((_, index) => ({ label: `Vertex ${index + 1}`, value: index })) ?? [])
const editButton = ref<ComponentPublicInstance | null>(null)
const labelInput = ref<{ inputRef?: HTMLInputElement } | null>(null)

watch(() => props.draft, async (current, previous) => {
  const focused = document.activeElement
  if (!focused?.closest('#workspace-inspector-panel')) return
  if (current?.editingId && !previous) {
    await nextTick()
    labelInput.value?.inputRef?.focus()
  } else if (!current && previous) {
    await nextTick()
    editButton.value?.$el.focus()
  }
})
</script>
