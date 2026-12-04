<template>
  <g ref="layerElement" class="continuous-map-route-layer continuous-warden-route-layer" :class="{ 'is-move-enabled': moveEnabled }">
    <g
      v-for="mark in paintedMarks"
      :key="mark.id"
      class="cluster-route"
      :class="{ 'is-unresolved': mark.unresolved, 'is-selected': mark.id === selectedRouteId, 'has-draggable-exit': moveSelectedExit && mark.id === selectedRouteId, 'is-review-addition': mark.newlyVisible }"
      :data-route-id="mark.id"
      :aria-label="mark.accessibleLabel"
      :aria-description="mark.newlyVisible ? 'Newly visible or revealed in this comparison.' : undefined"
      :aria-pressed="readOnly ? undefined : mark.id === selectedRouteId"
      :role="readOnly ? 'img' : 'button'"
      :tabindex="readOnly ? undefined : interactionDisabled ? -1 : 0"
    >
      <g :transform="routeTransform">
        <path class="cluster-route-line" :d="mark.path" aria-hidden="true" />
        <path class="cluster-route-hit-target" :d="mark.path" aria-hidden="true" />
      </g>
      <g
        v-if="mark.label"
        :transform="`translate(${mark.label.point.x} ${mark.label.point.y}) scale(${1 / svgPixelScale})`"
        aria-hidden="true"
      >
        <rect
          class="cluster-route-label-bg"
          :x="-mark.label.widthPixels / 2"
          :y="-CONTINUOUS_ROUTE_LABEL_HEIGHT_PIXELS / 2"
          :width="mark.label.widthPixels"
          :height="CONTINUOUS_ROUTE_LABEL_HEIGHT_PIXELS"
          rx="6"
        />
        <text class="cluster-route-label" dy="0.34em">{{ mark.label.text }}</text>
        <PlayerDiscoveryAdditionBadge
          v-if="mark.newlyVisible"
          :transform="`translate(${mark.label.widthPixels / 2} ${-CONTINUOUS_ROUTE_LABEL_HEIGHT_PIXELS / 2})`"
        />
      </g>
      <text
        v-if="mark.destinationCaption && !destinationsInForeground && destinationOffset(mark.id)"
        class="cluster-route-destination-caption"
        :transform="`translate(${mark.end.x} ${mark.end.y}) scale(${1 / svgPixelScale})`"
        :x="destinationOffset(mark.id)!.x * svgPixelScale"
        :y="destinationOffset(mark.id)!.y * svgPixelScale"
        text-anchor="middle"
        aria-hidden="true"
      >{{ mark.destinationCaption }}</text>
      <template v-if="mark.unresolved && !destinationsInForeground">
        <circle
          class="cluster-exit-hit-target"
          :cx="mark.end.x"
          :cy="mark.end.y"
          :r="12 / svgPixelScale"
          aria-hidden="true"
        />
        <circle
          class="cluster-exit-mark"
          :cx="mark.end.x"
          :cy="mark.end.y"
          :r="7 / svgPixelScale"
          aria-hidden="true"
        />
      </template>
    </g>
  </g>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue'
import type { Point } from '../../domain/workspace'
import { continuousMapRouteCurve, type ContinuousMapRouteGeometry } from '../../utils/continuous-map-route-geometry'
import { CONTINUOUS_ROUTE_LABEL_HEIGHT_PIXELS, placeContinuousMapRouteLabels } from '../../utils/continuous-map-route-labels'
import { continuousMapDestinationCaptionId, type ContinuousMapLabelClearance } from '../../utils/continuous-map-caption-layout'
import { nearestContinuousMapRouteHit } from '../../utils/continuous-map-route-hit'
import { CONTINUOUS_MAP_DETAIL_MOTION_MS, continuousMapDetailMotionEase } from '../../utils/continuous-map-projection'
import { projectMapPoint, type MapViewport, type SvgViewportRect } from '../../utils/map-zoom'
import PlayerDiscoveryAdditionBadge from './PlayerDiscoveryAdditionBadge.vue'

interface RouteMark {
  id: string
  jumpLevel: number
  accessibleLabel: string
  unresolved: boolean
  destinationCaption?: string
  newlyVisible?: boolean
}

const props = defineProps<{
  routes: readonly RouteMark[]
  geometries: ReadonlyMap<string, ContinuousMapRouteGeometry>
  detailSystemIds?: ReadonlySet<string>
  reduceMotion?: boolean
  selectedRouteId: string | null
  viewport: MapViewport
  viewportRect: SvgViewportRect
  svgPixelScale: number
  labelClearance?: ContinuousMapLabelClearance
  captionOffsets?: ReadonlyMap<string, Point>
  moveEnabled?: boolean
  interactionDisabled?: boolean
  readOnly?: boolean
  moveSelectedExit?: boolean
  destinationsInForeground?: boolean
  projectPaths?: boolean
}>()

const layerElement = useTemplateRef<SVGGElement>('layerElement')
const animated = shallowRef<ReadonlyMap<string, ContinuousMapRouteGeometry>>(new Map())
let frame: number | undefined

const marks = computed(() => props.routes.flatMap(route => {
  const geometry = animated.value.get(route.id) ?? props.geometries.get(route.id)
  return geometry ? [{ ...route, geometry }] : []
}))
const paintedMarks = computed(() => {
  const labels = placeContinuousMapRouteLabels({
    routes: marks.value,
    selectedRouteId: props.selectedRouteId,
    viewport: props.viewport,
    viewportRect: props.viewportRect,
    svgPixelScale: props.svgPixelScale,
    labelClearance: props.labelClearance,
  })
  return marks.value.map(mark => {
    const label = labels.get(mark.id)
    return {
      ...mark,
      path: props.projectPaths ? projectGeometry(mark.geometry).path : mark.geometry.path,
      end: toViewport(mark.geometry.end),
      label: label ? { ...label, point: toViewport(label.position) } : undefined,
    }
  })
})
const svgPixelScale = computed(() => props.svgPixelScale > 0 ? props.svgPixelScale : 1)
const routeTransform = computed(() => {
  if (props.projectPaths) return
  const { x, y, k } = props.viewport
  return `translate(${x} ${y}) scale(${k})`
})

function destinationOffset(routeId: string): Point | undefined {
  return props.captionOffsets?.get(continuousMapDestinationCaptionId(routeId))
}

function toViewport(point: Point): Point {
  return projectMapPoint(point, props.viewport)
}

function projectGeometry(geometry: ContinuousMapRouteGeometry): ContinuousMapRouteGeometry {
  return continuousMapRouteCurve(
    toViewport(geometry.start),
    toViewport(geometry.control1),
    toViewport(geometry.control2),
    toViewport(geometry.end),
  )
}

function interpolatePoint(from: Point, to: Point, progress: number): Point {
  return { x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress }
}

function stopAnimation(): void {
  if (frame !== undefined) window.cancelAnimationFrame(frame)
  frame = undefined
  if (animated.value.size) animated.value = new Map()
}

function routeIdAtStroke(event: MouseEvent): string | undefined {
  const stroke = event.target
  if (!(stroke instanceof SVGPathElement) || !stroke.matches('.cluster-route-hit-target')) return
  return routeIdAtClient(event)
}

function routeIdAtClient({ clientX, clientY }: { clientX: number; clientY: number }): string | undefined {
  const layer = layerElement.value
  if (!layer) return
  const hits = layer.ownerDocument.elementsFromPoint(clientX, clientY)
    .filter(element => element.matches('.cluster-route-hit-target') && element.closest('.continuous-map-route-layer') === layer)
  const matrix = layer.getScreenCTM()
  if (!matrix) return
  const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse())
  const candidates = hits.flatMap(path => {
    const id = path.closest('.cluster-route')?.getAttribute('data-route-id')
    if (!id) return []
    const geometry = animated.value.get(id) ?? props.geometries.get(id)
    return geometry ? [{ id, geometry: projectGeometry(geometry) }] : []
  })
  return nearestContinuousMapRouteHit(point, candidates, Math.hypot(matrix.a, matrix.b))
}

function focusRoute(id: string): void {
  layerElement.value?.querySelector<SVGGElement>(`.cluster-route[data-route-id="${CSS.escape(id)}"]`)
    ?.focus({ preventScroll: true })
}

watch(
  [() => props.geometries, () => props.detailSystemIds, () => props.reduceMotion],
  ([next, nextDetail], [previous, previousDetail]) => {
    if (props.reduceMotion) {
      stopAnimation()
      return
    }
    if (nextDetail === previousDetail) return
    const displayed = animated.value
    stopAnimation()
    if (!previousDetail || !nextDetail || typeof window === 'undefined') return
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motionPreference.matches) return

    const motions = [...next].flatMap(([id, to]) => {
      const from = displayed.get(id) ?? previous.get(id)
      return from && from.path !== to.path ? [{ id, from }] : []
    })
    if (!motions.length) return
    animated.value = new Map(motions.map(({ id, from }) => [id, from]))
    const started = window.performance.now()
    function step(now: number): void {
      if (now >= started + CONTINUOUS_MAP_DETAIL_MOTION_MS || props.reduceMotion || motionPreference.matches) {
        stopAnimation()
        return
      }
      const progress = continuousMapDetailMotionEase((now - started) / CONTINUOUS_MAP_DETAIL_MOTION_MS)
      // Camera zoom can expand route lanes during a tween. Use each current target
      // with the existing start and deadline so continued zoom never snaps the endpoint.
      const currentTargets = props.geometries
      const frameGeometries = new Map<string, ContinuousMapRouteGeometry>()
      for (const { id, from } of motions) {
        const to = currentTargets.get(id)
        if (!to) continue
        frameGeometries.set(id, continuousMapRouteCurve(
          interpolatePoint(from.start, to.start, progress),
          interpolatePoint(from.control1, to.control1, progress),
          interpolatePoint(from.control2, to.control2, progress),
          interpolatePoint(from.end, to.end, progress),
        ))
      }
      animated.value = frameGeometries
      frame = window.requestAnimationFrame(step)
    }
    frame = window.requestAnimationFrame(step)
  },
)

onBeforeUnmount(stopAnimation)
function getRenderedRouteEnd(id: string): Point | undefined {
  return (animated.value.get(id) ?? props.geometries.get(id))?.end
}

defineExpose({ routeIdAtStroke, routeIdAtClient, focusRoute, getRenderedRouteEnd, displayedMarks: marks })
</script>

<style scoped>
.cluster-route-line,
.cluster-route-hit-target,
.cluster-exit-mark {
  vector-effect: non-scaling-stroke;
}

.cluster-route-line {
  pointer-events: none;
}

.cluster-route.is-review-addition:not(.is-selected):not(:focus) .cluster-route-line {
  stroke: var(--ui-success);
}

.cluster-route-hit-target {
  fill: none;
  stroke: transparent;
  stroke-width: 14;
  pointer-events: stroke;
  cursor: pointer;
}

.cluster-route-label-bg,
.cluster-route-label {
  cursor: pointer;
}

.cluster-route-label {
  font-size: 11px;
}

.cluster-route-destination-caption {
  fill: var(--text-secondary);
  font: 11px Georgia, serif;
  paint-order: stroke;
  stroke: var(--map-bg);
  stroke-width: 4px;
  pointer-events: none;
}

.cluster-route:focus {
  outline: none;
}

.cluster-route.is-selected .cluster-route-line,
.cluster-route:focus .cluster-route-line,
.cluster-route.is-selected .cluster-exit-mark,
.cluster-route:focus .cluster-exit-mark {
  stroke: var(--map-selected);
  stroke-width: 3;
}

.cluster-route.is-selected .cluster-route-label-bg,
.cluster-route:focus .cluster-route-label-bg {
  stroke: var(--map-selected);
  stroke-width: 1.5;
}

.cluster-exit-hit-target,
.cluster-exit-mark {
  cursor: pointer;
  pointer-events: all;
}

.cluster-exit-hit-target {
  fill: transparent;
}

.is-move-enabled .cluster-exit-hit-target,
.is-move-enabled .cluster-exit-mark,
.has-draggable-exit .cluster-exit-hit-target,
.has-draggable-exit .cluster-exit-mark {
  cursor: grab;
}
</style>
