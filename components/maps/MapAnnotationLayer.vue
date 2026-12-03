<template>
  <g class="map-annotations" pointer-events="none">
    <defs v-if="props.showPublication && savedMarks.length" class="gm-publication-admin">
      <WardenMapPublicationBadge :id="`${badgeId}-hidden`" :identity="`${badgeId}-hidden`" mode="hidden" />
      <WardenMapPublicationBadge
        :id="`${badgeId}-revealed`"
        :identity="`${badgeId}-revealed`"
        mode="revealed"
        :parent-publication="props.parentPublication"
      />
    </defs>
    <g
      v-for="mark in marks"
      :key="mark.id"
      v-memo="[mark, isSelected(mark.id), props.translations?.get(mark.id), props.interactive, props.dragAll, screenScale]"
      :data-annotation-id="mark.id"
      :transform="translationTransform(props.translations?.get(mark.id))"
      :role="props.interactive ? 'button' : undefined"
      :tabindex="props.interactive ? 0 : undefined"
      :aria-label="props.interactive ? `Select ${mark.label || annotationKindName(mark.kind)}` : undefined"
      :aria-description="props.interactive ? mark.publication?.description : undefined"
      :aria-pressed="props.interactive ? isSelected(mark.id) : undefined"
      :class="{
        'annotation-draft': mark.draft,
        'annotation-interactive-mark': props.interactive,
        'annotation-selected': isSelected(mark.id),
        'annotation-grabbable': props.interactive && (props.dragAll || isSelected(mark.id)),
        'annotation-dragging': props.translations?.has(mark.id),
      }"
    >
      <title v-if="props.interactive && mark.publication" class="gm-publication-admin">{{ mark.publication.description }}</title>
      <template v-if="mark.shape.tag !== null">
        <component
          :is="mark.shape.tag"
          v-if="isSelected(mark.id)"
          class="annotation-selection-ring"
          v-bind="mark.shape.attributes"
          vector-effect="non-scaling-stroke"
        />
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
        <component
          :is="mark.shape.tag"
          v-if="props.interactive"
          class="annotation-hit"
          v-bind="mark.shape.attributes"
          :fill="mark.shape.closed ? 'transparent' : 'none'"
          vector-effect="non-scaling-stroke"
        />
      </template>
      <text
        v-if="mark.label.trim()"
        class="annotation-label"
        :class="{ 'annotation-standalone-text': mark.shape.tag === null, 'annotation-interactive-label': props.interactive }"
        :style="{ fill: annotationLabelFill(mark.color, 'var(--map-text)', mark.shape.tag === null) }"
        :transform="`translate(${mark.shape.label.x} ${mark.shape.label.y}) scale(${1 / screenScale})`"
        :y="annotationLabelBaselinePixels"
        :text-anchor="mark.shape.tag === null ? 'start' : 'middle'"
      >{{ mark.label }}</text>
    </g>
    <use
      v-for="mark in publicationMarks"
      :key="mark.id"
      v-memo="[mark, props.translations?.get(mark.id), screenScale]"
      :href="`#${badgeId}-${mark.publication.mode}`"
      :transform="publicationBadgeTransform(mark.shape, mark.label, props.translations?.get(mark.id))"
      class="gm-publication-admin annotation-publication-badge"
      :class="{ 'has-parent-publication-gate': mark.publication.parentBlocked }"
      aria-hidden="true"
      pointer-events="none"
      data-gm-publication-admin
    />
    <line
      v-for="({ first, second }, index) in editEdges"
      :key="index"
      class="annotation-edit-edge"
      :data-annotation-edge-index="index"
      :x1="first.x"
      :y1="first.y"
      :x2="second.x"
      :y2="second.y"
      :aria-label="`Add vertex on edge ${index + 1}`"
      role="button"
      tabindex="0"
      vector-effect="non-scaling-stroke"
    />
    <g
      v-for="(point, index) in editPoints"
      :key="index"
      class="annotation-edit-handle"
      :class="{
        'annotation-selected-point': index === draft?.selectedVertex,
        'annotation-active-point': index === props.vertexMove?.index,
      }"
      :data-annotation-point-index="index"
      :transform="`translate(${point.x} ${point.y}) scale(${1 / screenScale})`"
      role="button"
      tabindex="0"
      :aria-label="draft ? annotationVertexName(draft.kind, index) : undefined"
      :aria-pressed="index === draft?.selectedVertex"
    >
      <circle r="12" fill="transparent" aria-hidden="true" />
      <circle r="8" :stroke="draft?.color" class="annotation-handle-mark" aria-hidden="true" />
      <text text-anchor="middle" dominant-baseline="central" aria-hidden="true">{{ index + 1 }}</text>
    </g>
    <circle
      v-for="(point, index) in placedPoints"
      :key="index"
      class="annotation-draft-point"
      :data-annotation-close-polygon="canClosePolygon(index) ? '' : undefined"
      :cx="point.x"
      :cy="point.y"
      :r="(canClosePolygon(index) ? 8 : 4) / screenScale"
      :fill="draft?.color"
      vector-effect="non-scaling-stroke"
    />
  </g>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { annotationEditablePath, annotationGeometryFromPoints, annotationGeometryPoints, annotationKindName, type MapAnnotation } from '../../domain/map-annotations'
import type { Point, PublicationMode } from '../../domain/workspace'
import { annotationVertexName, type AnnotationDraft, type AnnotationVertexMove } from '../../composables/editor-workflows/useMapAnnotations'
import { mapAnnotationShape, type MapAnnotationShape } from '../../utils/map-annotation-geometry'
import { annotationFillOpacity, annotationLabelBaselinePixels, annotationLabelFill, annotationLabelFontFamily, annotationLabelFontPixels, annotationLabelFontWeight, annotationOutlinePixels, annotationStrokePixels } from '../../utils/map-annotation-paint'
import { annotationPublicationStatus } from '../../utils/publication-presentation'
import WardenMapPublicationBadge from './WardenMapPublicationBadge.vue'

const strokeWidth = annotationStrokePixels + 'px'
const outlineWidth = annotationOutlinePixels + 'px'
const fontSize = annotationLabelFontPixels + 'px'

const props = defineProps<{
  annotations: readonly (Pick<MapAnnotation, 'id' | 'geometry' | 'label' | 'color'> & Partial<Pick<MapAnnotation, 'playerShared'>>)[]
  draft?: AnnotationDraft | null
  suppressedId?: string
  cursor?: Point | null
  selectedIds?: readonly string[]
  interactive?: boolean
  dragAll?: boolean
  translations?: ReadonlyMap<string, Point>
  vertexMove?: AnnotationVertexMove
  screenScale: number
  showPublication?: boolean
  parentPublication?: PublicationMode
}>()
// Reuse two badge glyphs per layer and keep the badges outside the marks measured for marquee selection.
const badgeId = `annotation-publication-${useId()}`
const publication = computed(() => ({
  private: annotationPublicationStatus(false),
  shared: annotationPublicationStatus(true, props.parentPublication),
}))
const selection = computed(() => new Set(props.translations?.keys() ?? props.selectedIds))
const isSelected = (id: string) => selection.value.has(id)

function translationTransform(offset?: Point): string | undefined {
  return offset ? `translate(${offset.x} ${offset.y})` : undefined
}

function publicationBadgeTransform(shape: MapAnnotationShape, label: string, translation?: Point): string {
  const { x, y } = shape.label
  const offset = shape.tag === null ? '-13 -12' : label.trim() ? '0 -29' : '0 -13'
  return `translate(${x + (translation?.x ?? 0)} ${y + (translation?.y ?? 0)}) scale(${1 / props.screenScale}) translate(${offset}) scale(1.5)`
}

function canClosePolygon(index: number): boolean {
  const drawing = props.draft
  return index === 0 && drawing?.kind === 'polygon' && !drawing.finished
    && annotationGeometryFromPoints('polygon', drawing.points) !== null
}

const previewPoints = computed(() => {
  const draft = props.draft
  const cursor = props.cursor
  if (!draft) return []
  const move = props.vertexMove
  if (move) {
    return draft.points.map((point, index) => index === move.index ? move.point : point)
  }
  return draft.finished || !draft.points.length || !cursor ? draft.points : [...draft.points, cursor]
})
const editPoints = computed(() => props.draft?.editingId ? previewPoints.value : [])
const editEdges = computed(() => {
  const drawing = props.draft
  const path = drawing?.editingId && !props.vertexMove ? annotationEditablePath(drawing.kind, drawing.points) : null
  if (!path) return []
  return path.vertices.flatMap((first, index) => {
    const second = path.vertices[index + 1] ?? (path.closed ? path.vertices[0] : undefined)
    return second ? [{ first, second }] : []
  })
})
const placedPoints = computed(() => {
  const draft = props.draft
  return draft && (!draft.finished || (draft.kind === 'text' && !draft.label.trim())) ? draft.points : []
})

// A drag preview translates the SVG group without rebuilding any stored shape.
const savedMarks = computed(() => props.annotations.flatMap(annotation => {
  if (annotation.id === props.suppressedId || annotation.id === props.draft?.editingId) return []
  const shape = mapAnnotationShape(annotation.geometry.kind, annotationGeometryPoints(annotation.geometry), true)
  if (!shape) return []
  return [{
    id: annotation.id, kind: annotation.geometry.kind, color: annotation.color, label: annotation.label, shape, draft: false,
    publication: props.showPublication && annotation.playerShared !== undefined
      ? publication.value[annotation.playerShared ? 'shared' : 'private']
      : undefined,
  }]
}))
type SavedMark = (typeof savedMarks.value)[number]
const publicationMarks = computed(() => savedMarks.value.filter(
  (mark): mark is SavedMark & { publication: NonNullable<SavedMark['publication']> } => mark.publication !== undefined,
))

const marks = computed(() => {
  const draft = props.draft
  const saved = savedMarks.value
  const shape = draft && mapAnnotationShape(draft.kind, previewPoints.value, draft.finished)
  if (!draft || !shape) return saved
  return [...saved, {
    id: draft.editingId ?? '',
    kind: draft.kind,
    color: draft.color,
    label: draft.label,
    shape,
    draft: true,
    publication: undefined,
  }]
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

.annotation-selection-ring {
  fill: none;
  stroke: var(--map-text);
  stroke-width: 8px;
  stroke-dasharray: 4 4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.annotation-hit {
  stroke: transparent;
  stroke-width: 14px;
  pointer-events: painted;
  cursor: pointer;
}

.annotation-interactive-label {
  pointer-events: all;
  cursor: pointer;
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

.annotation-grabbable :is(.annotation-hit, .annotation-interactive-label) {
  cursor: grab;
}

.annotation-dragging :is(.annotation-hit, .annotation-interactive-label) {
  cursor: grabbing;
}

.annotation-selected .annotation-label {
  font-weight: 700;
  text-decoration: underline;
  text-decoration-color: var(--map-text);
  text-underline-offset: 3px;
}

.annotation-handle-mark {
  fill: var(--map-bg);
  stroke-width: 2px;
}

.annotation-edit-edge {
  stroke: transparent;
  stroke-width: 14px;
  pointer-events: stroke;
  cursor: copy;
}

.annotation-edit-edge:is(:hover, :focus-visible) {
  stroke: color-mix(in srgb, var(--map-selected) 45%, transparent);
  outline: none;
}

.annotation-selected-point .annotation-handle-mark {
  stroke: var(--map-selected);
  stroke-width: 3px;
}

.annotation-edit-handle:focus-visible .annotation-handle-mark,
.annotation-interactive-mark:focus-visible .annotation-outline {
  stroke: var(--map-selected);
  stroke-width: 4px;
}

.annotation-interactive-mark:focus-visible .annotation-label {
  text-decoration: underline;
}

.annotation-edit-handle,
.annotation-draft-point[data-annotation-close-polygon] {
  pointer-events: all;
  cursor: pointer;
}

.annotation-active-point .annotation-handle-mark {
  fill: var(--map-bg);
  stroke-width: 4px;
}

.annotation-edit-handle.annotation-selected-point {
  cursor: grab;
}

.annotation-edit-handle.annotation-active-point {
  cursor: grabbing;
}

.annotation-edit-handle text {
  fill: var(--map-text);
  font-size: 10px;
  font-weight: 600;
  pointer-events: none;
}

.annotation-draft-point {
  stroke: var(--map-bg);
  stroke-width: 2px;
}
</style>
