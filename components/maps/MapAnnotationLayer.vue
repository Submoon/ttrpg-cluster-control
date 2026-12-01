<template>
  <g class="map-annotations" pointer-events="none">
    <g
      v-for="mark in marks"
      :key="mark.id"
      :data-annotation-id="mark.id"
      :class="{ 'annotation-draft': mark.draft, 'annotation-selected': mark.id === selectedId }"
    >
      <template v-if="mark.shape.tag !== null">
        <component :is="mark.shape.tag" class="annotation-outline" v-bind="mark.shape.attributes" vector-effect="non-scaling-stroke" />
        <component
          :is="mark.shape.tag"
          class="annotation-stroke"
          :class="mark.shape.paintClass"
          v-bind="mark.shape.attributes"
          :stroke="mark.color"
          :fill="mark.shape.closed ? mark.color : 'none'"
          vector-effect="non-scaling-stroke"
        />
      </template>
      <text
        v-if="mark.label.trim()"
        class="annotation-label"
        :class="{ 'annotation-standalone-text': mark.shape.tag === null }"
        :style="{ fill: annotationLabelFill(mark.color, 'var(--map-text)', mark.shape.tag === null) }"
        :transform="`translate(${mark.shape.label.x} ${mark.shape.label.y}) scale(${1 / screenScale})`"
        :y="annotationLabelBaselinePixels"
        :text-anchor="mark.shape.tag === null ? 'start' : 'middle'"
      >{{ mark.label }}</text>
    </g>
    <g
      v-for="(point, index) in editPoints"
      :key="index"
      class="annotation-edit-handle"
      :transform="`translate(${point.x} ${point.y}) scale(${1 / screenScale})`"
      aria-hidden="true"
    >
      <circle r="8" :stroke="draft?.color" />
      <text text-anchor="middle" dominant-baseline="central">{{ index + 1 }}</text>
    </g>
    <circle
      v-for="(point, index) in placedPoints"
      :key="index"
      class="annotation-draft-point"
      :cx="point.x"
      :cy="point.y"
      :r="4 / screenScale"
      :fill="draft?.color"
      vector-effect="non-scaling-stroke"
    />
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { annotationGeometryPoints, type MapAnnotation } from '../../domain/map-annotations'
import type { Point } from '../../domain/workspace'
import type { AnnotationDraft } from '../../composables/editor-workflows/useMapAnnotations'
import { mapAnnotationShape } from '../../utils/map-annotation-geometry'
import { annotationFillOpacity, annotationLabelBaselinePixels, annotationLabelFill, annotationLabelFontFamily, annotationLabelFontPixels, annotationLabelFontWeight, annotationOutlinePixels, annotationStrokePixels } from '../../utils/map-annotation-paint'

const strokeWidth = annotationStrokePixels + 'px'
const outlineWidth = annotationOutlinePixels + 'px'
const fontSize = annotationLabelFontPixels + 'px'

const props = defineProps<{
  annotations: readonly Pick<MapAnnotation, 'id' | 'geometry' | 'label' | 'color'>[]
  draft?: AnnotationDraft | null
  suppressedId?: string
  cursor?: Point | null
  selectedId?: string
  screenScale: number
}>()

const previewPoints = computed(() => {
  const draft = props.draft
  const cursor = props.cursor
  if (!draft) return []
  if (!cursor) return draft.points
  if (draft.movingPoint !== null) {
    return draft.points.map((point, index) => index === draft.movingPoint ? cursor : point)
  }
  return draft.finished || !draft.points.length ? draft.points : [...draft.points, cursor]
})
const editPoints = computed(() => props.draft?.editingId ? previewPoints.value : [])
const placedPoints = computed(() => {
  const draft = props.draft
  return draft && (!draft.finished || (draft.kind === 'text' && !draft.label.trim())) ? draft.points : []
})

const marks = computed(() => {
  const draft = props.draft
  const saved = props.annotations.flatMap(annotation => {
    if (annotation.id === props.suppressedId || annotation.id === draft?.editingId) return []
    const shape = mapAnnotationShape(annotation.geometry.kind, annotationGeometryPoints(annotation.geometry), true)
    return shape ? [{ id: annotation.id, color: annotation.color, label: annotation.label, shape, draft: false }] : []
  })
  const shape = draft && mapAnnotationShape(draft.kind, previewPoints.value, draft.finished)
  if (draft && shape) {
    saved.push({
      id: draft.editingId ?? '',
      color: draft.color,
      label: draft.label,
      shape,
      draft: true,
    })
  }
  return saved
})

</script>

<style scoped>
.annotation-outline {
  fill: none;
  stroke: var(--map-bg);
  stroke-width: v-bind(outlineWidth);
}

.annotation-stroke {
  fill-opacity: v-bind(annotationFillOpacity);
  stroke-width: v-bind(strokeWidth);
}

.annotation-selected .annotation-stroke {
  stroke-width: 3px;
}

.annotation-draft .annotation-outline,
.annotation-draft .annotation-stroke {
  stroke-dasharray: 5 3;
}

.annotation-label {
  fill: var(--map-text);
  stroke: var(--map-bg);
  stroke-width: v-bind(outlineWidth);
  paint-order: stroke fill;
  font-family: v-bind(annotationLabelFontFamily);
  font-size: v-bind(fontSize);
  font-weight: v-bind(annotationLabelFontWeight);
}

.annotation-selected .annotation-standalone-text {
  font-weight: 700;
}

.annotation-edit-handle circle {
  fill: var(--map-bg);
  stroke-width: 2px;
}

.annotation-edit-handle text {
  fill: var(--map-text);
  font-size: 10px;
  font-weight: 600;
}

.annotation-draft-point {
  stroke: var(--map-bg);
  stroke-width: 2px;
}
</style>
