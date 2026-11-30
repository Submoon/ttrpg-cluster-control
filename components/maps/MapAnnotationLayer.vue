<template>
  <g class="map-annotations" pointer-events="none">
    <g
      v-for="mark in marks"
      :key="mark.id"
      :data-annotation-id="mark.id"
      :class="{ 'annotation-draft': mark.draft, 'annotation-selected': mark.id === selectedId }"
    >
      <rect class="annotation-outline" v-bind="mark.bounds" vector-effect="non-scaling-stroke" />
      <rect
        class="annotation-rectangle"
        v-bind="mark.bounds"
        :stroke="mark.color"
        :fill="mark.color"
        vector-effect="non-scaling-stroke"
      />
      <text
        v-if="mark.label"
        class="annotation-label"
        :transform="`translate(${mark.bounds.x + mark.bounds.width / 2} ${mark.bounds.y}) scale(${1 / screenScale})`"
        y="-6"
        text-anchor="middle"
      >{{ mark.label }}</text>
    </g>
    <circle
      v-if="draft?.firstCorner && !draft.oppositeCorner"
      class="annotation-first-corner"
      :cx="draft.firstCorner.x"
      :cy="draft.firstCorner.y"
      :r="4 / screenScale"
      :fill="DEFAULT_ANNOTATION_COLOR"
      vector-effect="non-scaling-stroke"
    />
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { annotationRectangleBounds, DEFAULT_ANNOTATION_COLOR, type MapAnnotation } from '../../domain/map-annotations'
import type { Point } from '../../domain/workspace'
import type { RectangleAnnotationDraft } from '../../composables/editor-workflows/useMapAnnotations'

const props = defineProps<{
  annotations: readonly MapAnnotation[]
  draft?: RectangleAnnotationDraft | null
  cursor?: Point | null
  selectedId?: string
  screenScale: number
}>()

const marks = computed(() => {
  const saved = props.annotations.map(annotation => ({
    id: annotation.id,
    color: annotation.color,
    label: annotation.label,
    bounds: annotationRectangleBounds(...annotation.geometry.corners),
    draft: false,
  }))
  const first = props.draft?.firstCorner
  const second = props.draft?.oppositeCorner ?? props.cursor
  if (first && second) {
    saved.push({
      id: '',
      color: DEFAULT_ANNOTATION_COLOR,
      label: props.draft?.label ?? '',
      bounds: annotationRectangleBounds(first, second),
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
  stroke-width: 4px;
}

.annotation-rectangle {
  fill-opacity: 0.08;
  stroke-width: 2px;
}

.annotation-selected .annotation-rectangle {
  stroke-width: 3px;
}

.annotation-draft .annotation-outline,
.annotation-draft .annotation-rectangle {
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

.annotation-first-corner {
  stroke: var(--map-bg);
  stroke-width: 2px;
}
</style>
