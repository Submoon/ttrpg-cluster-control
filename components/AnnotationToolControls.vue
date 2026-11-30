<template>
  <section ref="controls" class="workspace-dock-placement-controls" aria-label="Map annotation controls">
    <template v-if="draft">
      <p class="workspace-dock-placement-instruction" role="status">
        {{ instruction }}
      </p>
      <UButton
        v-if="draft.kind === 'polygon' && !draft.finished"
        size="sm"
        color="primary"
        :disabled="!canFinish || busy"
        @click="emit('finish')"
      >
        Finish polygon
      </UButton>
      <template v-if="draft.finished">
        <template v-if="draft.editingId">
          <USelect
            v-if="draft.kind === 'polygon'"
            ref="vertexSelect"
            :model-value="draft.movingPoint ?? undefined"
            :items="vertexChoices"
            aria-label="Move polygon vertex"
            placeholder="Move a vertex"
            size="sm"
            class="w-36"
            :disabled="busy"
            @update:model-value="emit('move-point', $event)"
          />
          <template v-else>
            <UButton
              v-for="(pointName, index) in pointNames[draft.kind]"
              :key="pointName"
              :data-annotation-point-index="index"
              size="xs"
              color="neutral"
              :variant="draft.movingPoint === index ? 'soft' : 'outline'"
              :aria-pressed="draft.movingPoint === index"
              :disabled="busy"
              @click="emit('move-point', index)"
            >
              Move {{ pointName }}
            </UButton>
          </template>
        </template>
        <UInput
          :model-value="draft.label"
          :aria-label="draft.kind === 'text' ? 'Annotation text' : 'Annotation label'"
          :placeholder="draft.kind === 'text' ? 'Text' : 'Label (optional)'"
          :required="draft.kind === 'text'"
          size="sm"
          class="max-w-44"
          :maxlength="MAX_ANNOTATION_LABEL_LENGTH"
          :disabled="busy"
          @update:model-value="emit('label', String($event))"
          @keydown.enter.prevent="canSave && emit('save')"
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
          ref="saveButton"
          size="xs"
          color="primary"
          :loading="busy"
          :disabled="!canSave"
          @click="emit('save')"
        >
          {{ draft.editingId ? 'Apply changes' : 'Save annotation' }}
        </UButton>
      </template>
      <UButton size="xs" color="neutral" variant="ghost" :disabled="busy" @click="emit('cancel')">Cancel</UButton>
    </template>
    <template v-else>
      <UButton
        v-for="tool in tools"
        :key="tool.kind"
        :data-annotation-tool="tool.kind"
        size="xs"
        color="primary"
        variant="outline"
        :icon="tool.icon"
        :disabled="busy"
        @click="emit('start', tool.kind)"
      >
        {{ tool.label }}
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
          v-if="selectedAnnotation"
          size="xs"
          color="neutral"
          variant="outline"
          :disabled="busy"
          @click="emit('set-publication', !selectedAnnotation.playerShared)"
        >
          {{ selectedAnnotation.playerShared ? 'Unpublish annotation' : 'Publish annotation' }}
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
import {
  ANNOTATION_COLOR_PALETTE,
  MAX_ANNOTATION_LABEL_LENGTH,
  annotationKindName,
  isAnnotationLabel,
  type AnnotationKind,
  type MapAnnotation,
} from '../domain/map-annotations'
import type { AnnotationDraft } from '../composables/editor-workflows/useMapAnnotations'

const props = defineProps<{
  annotations: readonly MapAnnotation[]
  draft: AnnotationDraft | null
  ownerName: string
  selectedId?: string
  busy: boolean
  error: string
  canFinish: boolean
}>()

const emit = defineEmits<{
  start: [kind: AnnotationKind]
  select: [id: string]
  edit: []
  'move-point': [index: number]
  finish: []
  label: [label: string]
  color: [color: string]
  save: []
  'set-publication': [shared: boolean]
  remove: []
  cancel: []
}>()

const tools = [
  { kind: 'rectangle', label: 'Draw rectangle', icon: 'i-lucide-square' },
  { kind: 'circle', label: 'Draw circle', icon: 'i-lucide-circle' },
  { kind: 'line', label: 'Draw line', icon: 'i-lucide-slash' },
  { kind: 'polygon', label: 'Draw polygon', icon: 'i-lucide-pentagon' },
  { kind: 'text', label: 'Place text', icon: 'i-lucide-type' },
] as const satisfies readonly { kind: AnnotationKind, label: string, icon: string }[]

const pointNames: Record<Exclude<AnnotationKind, 'polygon'>, readonly string[]> = {
  rectangle: ['first corner', 'opposite corner'],
  circle: ['center', 'radius point'],
  line: ['first endpoint', 'second endpoint'],
  text: ['anchor'],
}

const canSave = computed(() => {
  const draft = props.draft
  return draft?.finished && draft.movingPoint === null && isAnnotationLabel(draft.kind, draft.label)
})

const instruction = computed(() => {
  const draft = props.draft
  if (!draft) return ''
  const owner = draft.owner ? props.ownerName : ''
  if (draft.kind === 'polygon') {
    if (draft.movingPoint !== null) return `${owner} · Place vertex ${draft.movingPoint + 1}.`
    if (draft.finished) return owner
    if (!owner) return 'Place the first vertex.'
    if (draft.points.length >= 3 && !props.canFinish) return `${owner} · Place a vertex away from the current line.`
    const next = `Place vertex ${draft.points.length + 1}${props.canFinish ? ' or finish the polygon' : ''}.`
    return `${owner} · ${next}`
  }
  const index = draft.movingPoint ?? (draft.finished ? null : draft.points.length)
  const point = index === null ? undefined : pointNames[draft.kind][index]
  const placement = point && (draft.kind === 'text' ? 'Place the text anchor.' : `Place the ${point}.`)
  return [owner, placement].filter(Boolean).join(' · ')
})

const vertexChoices = computed(() => props.draft?.points.map((_, index) => ({
  label: `Vertex ${index + 1}`,
  value: index,
})) ?? [])

const choices = computed(() => props.annotations.map((annotation, index) => ({
  value: annotation.id,
  label: annotation.label || `${annotationKindName(annotation.geometry.kind)} ${index + 1}`,
})))
const selectedAnnotation = computed(() => props.annotations.find(annotation => annotation.id === props.selectedId))
const colors = computed(() => {
  const color = props.draft?.color
  if (!color || ANNOTATION_COLOR_PALETTE.some(choice => choice.value === color)) return ANNOTATION_COLOR_PALETTE
  return [...ANNOTATION_COLOR_PALETTE, { label: 'Saved color', value: color }]
})
const controls = ref<HTMLElement | null>(null)
const editButton = ref<ComponentPublicInstance | null>(null)
const vertexSelect = ref<{ triggerRef?: HTMLButtonElement } | null>(null)
const saveButton = ref<ComponentPublicInstance | null>(null)

watch(() => props.draft, async (current, previous) => {
  if (!controls.value?.contains(document.activeElement)) return
  if (current?.editingId && !previous) {
    await nextTick()
    if (current.kind === 'polygon') vertexSelect.value?.triggerRef?.focus()
    else controls.value?.querySelector<HTMLButtonElement>('[data-annotation-point-index="0"]')?.focus()
  } else if (current?.kind === 'polygon' && current.finished && previous && !previous.finished) {
    await nextTick()
    saveButton.value?.$el.focus()
  } else if (!current && previous) {
    await nextTick()
    if (previous.editingId && props.selectedId) editButton.value?.$el.focus()
    else controls.value?.querySelector<HTMLButtonElement>(`[data-annotation-tool="${previous.kind}"]`)?.focus()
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
