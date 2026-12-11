<template>
  <section class="entity-inspector" aria-label="Annotation details">
    <header class="entity-inspector-header">
      <div class="min-w-0">
        <p v-if="annotationKind" class="section-kicker">{{ annotationKindName(annotationKind) }} annotation</p>
        <h2 class="object-title mt-2 mb-1 [overflow-wrap:anywhere] text-[1.45rem]">
          <span
            v-if="draft || annotation"
            class="mr-2 inline-block size-3 rounded-full border border-[var(--line-strong)] align-middle"
            :style="{ backgroundColor: draft?.color ?? annotation?.color }"
            aria-hidden="true"
          />
          <span>{{ title }}</span>
        </h2>
        <p v-if="ownerName" class="entity-inspector-subtitle m-0">{{ ownerName }}</p>
      </div>
      <UButton
        class="workspace-control panel-close-button shrink-0"
        color="neutral"
        variant="outline"
        size="sm"
        type="button"
        icon="i-lucide-x"
        aria-label="Hide inspector"
        @click="emit('hide')"
      />
    </header>

    <form id="annotation-inspector-form" class="entity-inspector-body" novalidate @submit.prevent="canSave && !busy && emit('save')">
      <p v-if="error" class="m-0 text-sm error-text" role="alert">{{ error }}</p>
      <section v-if="draft?.finished || annotation && !draft" class="entity-inspector-section" aria-labelledby="annotation-properties-heading">
        <div class="entity-inspector-section-heading">
          <h3 id="annotation-properties-heading">Details</h3>
        </div>
        <div v-if="annotation && !draft" class="grid gap-1">
          <span class="section-kicker">CONFIGURED VISIBILITY</span>
          <div class="flex flex-wrap gap-1" role="group" aria-label="Annotation visibility">
            <UButton
              v-for="shared in [false, true]"
              :key="String(shared)"
              :aria-label="`Set annotation visibility to ${shared ? 'Shared' : 'Private'}`"
              :aria-pressed="annotation.playerShared === shared"
              :color="annotation.playerShared === shared ? 'primary' : 'neutral'"
              :variant="annotation.playerShared === shared ? 'soft' : 'ghost'"
              :icon="shared ? 'i-lucide-eye' : 'i-lucide-eye-off'"
              :disabled="busy"
              class="min-h-9 min-w-[4.5rem] justify-center gap-1 px-2 text-xs"
              size="sm"
              type="button"
              @click="emit('set-publication', shared)"
            >{{ shared ? 'Shared' : 'Private' }}</UButton>
          </div>
        </div>
        <fieldset class="entity-inspector-fields" :disabled="busy || !draft">
          <UFormField :label="annotationKind === 'text' ? 'Annotation text' : 'Annotation label'" :required="annotationKind === 'text'">
            <UInput
              id="annotation-label"
              ref="labelInput"
              :model-value="draft?.label ?? annotation?.label"
              :placeholder="annotationKind === 'text' ? 'Text on the map' : 'Optional'"
              :maxlength="MAX_ANNOTATION_LABEL_LENGTH"
              class="w-full"
              @update:model-value="emit('label', String($event))"
            />
          </UFormField>
          <UFormField label="Annotation color">
            <MarkerColorField
              :model-value="annotationColor === DEFAULT_ANNOTATION_COLOR ? null : annotationColor"
              :default-color="DEFAULT_ANNOTATION_COLOR"
              trigger-id="annotation-color"
              hex-input-id="annotation-hex-color"
              label="Annotation color"
              :disabled="busy || !draft"
              @update:model-value="emit('color', $event ?? DEFAULT_ANNOTATION_COLOR)"
            />
          </UFormField>
        </fieldset>
      </section>
      <section v-if="draft?.editingId" class="entity-inspector-section" aria-labelledby="annotation-geometry-heading">
        <div class="entity-inspector-section-heading">
          <h3 id="annotation-geometry-heading">Geometry</h3>
        </div>
        <p class="empty-copy m-0">{{ vertexInstructions }}</p>
        <USelect
          :model-value="draft.selectedVertex ?? undefined"
          :items="vertexChoices"
          :aria-label="hasVertices ? 'Select vertex' : 'Select point'"
          :placeholder="hasVertices ? 'Select a vertex' : 'Select a point'"
          size="sm"
          :disabled="busy"
          @update:model-value="emit('select-vertex', $event)"
        />
        <UButton
          v-if="hasVertices"
          class="justify-self-start"
          size="sm"
          color="error"
          variant="ghost"
          :disabled="busy || !canRemoveVertex"
          type="button"
          @click="emit('remove-vertex')"
        >Remove vertex</UButton>
      </section>
      <p v-else-if="draft && !draft.finished" class="empty-copy m-0">Place the points on the map.</p>
      <section v-if="annotation && !draft" class="entity-inspector-delete flex flex-wrap gap-2" aria-label="Annotation actions">
        <UButton class="workspace-control" color="neutral" variant="outline" size="sm" type="button" :disabled="busy" @click="emit('move')">
          Move annotation
        </UButton>
        <UButton class="workspace-control" color="error" variant="outline" size="sm" type="button" :disabled="busy" @click="emit('remove')">
          Delete annotation
        </UButton>
      </section>
      <p v-else-if="!draft && selectionCount === 0" class="empty-copy m-0">Select an annotation on the map or in Hierarchy.</p>
    </form>

    <footer v-if="draft || selectionCount || $slots.feedback" class="entity-inspector-footer">
      <slot name="feedback" />
      <div class="entity-inspector-footer-actions" :class="{ 'entity-inspector-footer-actions--editing': draft?.finished }">
        <template v-if="draft">
          <UButton
            v-if="draft.finished"
            data-tutorial="annotation-save"
            class="workspace-control"
            color="primary"
            size="sm"
            type="submit"
            form="annotation-inspector-form"
            :loading="busy"
            :disabled="busy || !canSave"
          >{{ draft.editingId ? 'Apply changes' : 'Save annotation' }}</UButton>
          <UButton
            class="workspace-control"
            color="neutral"
            variant="outline"
            size="sm"
            type="button"
            :disabled="busy"
            @click="emit('cancel')"
          >{{ draft.editingId ? 'Discard changes' : 'Cancel' }}</UButton>
        </template>
        <UButton
          v-else-if="annotation"
          ref="editButton"
          class="workspace-control"
          color="primary"
          size="sm"
          type="button"
          aria-label="Edit annotation"
          :disabled="busy"
          @click="emit('edit')"
        >Edit</UButton>
        <UButton
          v-else-if="selectionCount > 1"
          class="workspace-control"
          color="primary"
          size="sm"
          type="button"
          :disabled="busy"
          @click="emit('move')"
        >Move selection</UButton>
      </div>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch, type ComponentPublicInstance } from 'vue'
import MarkerColorField from './MarkerColorField.vue'
import { DEFAULT_ANNOTATION_COLOR, MAX_ANNOTATION_LABEL_LENGTH, annotationKindName, type MapAnnotation } from '../../domain/map-annotations'
import { annotationVertexName, type AnnotationDraft } from '../../composables/editor-workflows/useMapAnnotations'

const props = defineProps<{
  annotation?: MapAnnotation
  selectionCount: number
  draft: AnnotationDraft | null
  ownerName: string
  busy: boolean
  error: string
  canSave: boolean
  canRemoveVertex: boolean
}>()
const emit = defineEmits<{
  hide: []
  edit: []
  move: []
  'select-vertex': [index: number]
  'remove-vertex': []
  label: [label: string]
  color: [color: string]
  save: []
  'set-publication': [shared: boolean]
  remove: []
  cancel: []
}>()

const annotationKind = computed(() => props.draft?.kind ?? props.annotation?.geometry.kind)
const annotationColor = computed(() => props.draft?.color ?? props.annotation?.color ?? DEFAULT_ANNOTATION_COLOR)
const title = computed(() => {
  if (props.draft && !props.draft.editingId) return `New ${annotationKindName(props.draft.kind).toLowerCase()} annotation`
  if (props.selectionCount > 1) return `${props.selectionCount} annotations selected`
  return props.annotation?.label || (props.annotation ? annotationKindName(props.annotation.geometry.kind) : 'Annotations')
})
const hasVertices = computed(() => props.draft?.kind !== 'circle' && props.draft?.kind !== 'text')
const vertexInstructions = computed(() => hasVertices.value
  ? 'Select a vertex, then drag it. Click an edge to add a vertex.'
  : 'Select a point, then drag it.')
const vertexChoices = computed(() => {
  const drawing = props.draft
  return drawing?.points.map((_, index) => ({ label: annotationVertexName(drawing.kind, index), value: index })) ?? []
})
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
