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
        :style="mark.shape.tag === null ? { '--annotation-text-color': mark.color } : undefined"
        :transform="`translate(${mark.shape.label.x} ${mark.shape.label.y}) scale(${1 / screenScale})`"
        y="-6"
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
import {
  annotationCircleRadius,
  annotationGeometryPoints,
  annotationRectangleBounds,
  type AnnotationKind,
  type MapAnnotation,
} from '../../domain/map-annotations'
import type { Point } from '../../domain/workspace'
import type { AnnotationDraft } from '../../composables/editor-workflows/useMapAnnotations'

const props = defineProps<{
  annotations: readonly Pick<MapAnnotation, 'id' | 'geometry' | 'label' | 'color'>[]
  draft?: AnnotationDraft | null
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
    if (annotation.id === draft?.editingId) return []
    const shape = renderedShape(annotation.geometry.kind, annotationGeometryPoints(annotation.geometry), true)
    return shape ? [{ id: annotation.id, color: annotation.color, label: annotation.label, shape, draft: false }] : []
  })
  const shape = draft && renderedShape(draft.kind, previewPoints.value, draft.finished)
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

function renderedShape(kind: AnnotationKind, points: readonly Point[], finished: boolean) {
  const [first, second] = points
  if (!first) return null
  if (kind === 'text') return { tag: null, label: first }
  if (!second) return null
  switch (kind) {
    case 'rectangle': {
      const bounds = annotationRectangleBounds(first, second)
      return {
        tag: 'rect', paintClass: 'annotation-rectangle', attributes: bounds, closed: true,
        label: { x: bounds.x + bounds.width / 2, y: bounds.y },
      }
    }
    case 'circle': {
      const radius = annotationCircleRadius(first, second)
      return {
        tag: 'circle', paintClass: 'annotation-circle', attributes: { cx: first.x, cy: first.y, r: radius }, closed: true,
        label: { x: first.x, y: first.y - radius },
      }
    }
    case 'line':
      return {
        tag: 'line', paintClass: 'annotation-line', attributes: { x1: first.x, y1: first.y, x2: second.x, y2: second.y },
        closed: false, label: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
      }
    case 'polygon': {
      let left = first.x
      let right = first.x
      let top = first.y
      for (const point of points) {
        left = Math.min(left, point.x)
        right = Math.max(right, point.x)
        top = Math.min(top, point.y)
      }
      return {
        tag: finished ? 'polygon' : 'polyline',
        paintClass: finished ? 'annotation-polygon' : 'annotation-polyline',
        attributes: { points: points.map(point => `${point.x},${point.y}`).join(' ') },
        closed: finished,
        label: { x: (left + right) / 2, y: top },
      }
    }
  }
}
</script>

<style scoped>
.annotation-outline {
  fill: none;
  stroke: var(--map-bg);
  stroke-width: 4px;
}

.annotation-stroke {
  fill-opacity: 0.08;
  stroke-width: 2px;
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
  stroke-width: 4px;
  paint-order: stroke fill;
  font-size: 14px;
  font-weight: 600;
}

.annotation-standalone-text {
  fill: color-mix(in srgb, var(--annotation-text-color) 80%, var(--map-text));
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
