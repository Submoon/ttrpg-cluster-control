<template>
  <g
    :transform="`translate(${viewport.x + (offset?.x ?? 0) * viewport.k} ${viewport.y + (offset?.y ?? 0) * viewport.k}) scale(${viewport.k})`"
    :class="preview ? `warden-route-object-${preview}-preview` : undefined"
    :aria-hidden="preview ? true : undefined"
  >
    <ellipse
      v-for="orbit in visibleOrbits"
      :key="orbit.id"
      v-memo="[orbit]"
      class="warden-route-object-orbit"
      :cx="orbit.center.x"
      :cy="orbit.center.y"
      :rx="orbit.horizontal"
      :ry="orbit.vertical"
      :transform="`rotate(${orbit.rotation} ${orbit.center.x} ${orbit.center.y})`"
      aria-hidden="true"
    />
    <g
      v-for="mark in marks"
      :key="mark.id"
      class="warden-route-object"
      :class="{ 'is-dimmed': mark.dimmed }"
      :data-route-object-id="preview ? undefined : mark.id"
      :data-owner-route-id="preview ? undefined : routeId"
      :transform="`translate(${mark.point.x} ${mark.point.y}) scale(${markerScale})`"
      :role="preview ? undefined : 'button'"
      :tabindex="preview ? undefined : (interactionDisabled ? -1 : 0)"
      :aria-label="preview ? undefined : `Select ${mark.label}`"
      :aria-pressed="preview ? undefined : mark.selected"
      @focus="focusedObjectId = mark.id"
      @blur="focusedObjectId = undefined"
    >
      <title v-if="showDetail || preview">{{ mark.label }}</title>
      <circle
        v-if="mark.id === searchLocatorObjectId"
        class="warden-route-object-search-locator"
        data-map-search-locator
        r="20"
        aria-hidden="true"
      />
      <g :opacity="mark.dimmed ? 0.35 : 1">
        <circle :r="routeObjectMarkerRadiusPixels" class="warden-route-object-marker" aria-hidden="true" />
        <text
          class="warden-route-object-glyph"
          :fill="mark.markerColor ?? 'var(--map-text)'"
          text-anchor="middle"
          y="5"
          aria-hidden="true"
        >{{ mark.glyph }}</text>
        <template v-if="showDetail">
          <g v-if="props.captionOffsets ? props.captionOffsets.has(mark.captionId) : !props.compactLabels || mark.selected"
            :transform="captionTransform(mark.captionId)"
          >
            <text class="warden-route-object-key" text-anchor="middle" y="-14" aria-hidden="true">{{ mark.locationKey }}</text>
            <text class="warden-route-object-name" text-anchor="middle" aria-hidden="true">{{ mark.name }}</text>
          </g>
          <WardenMapPublicationBadge
            v-if="!preview"
            :identity="mark.publicationIdentity"
            :mode="mark.publication"
            transform="translate(24 -13) scale(1.5)"
          />
        </template>
      </g>
    </g>
  </g>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Point, RouteContents } from '../../domain/workspace'
import { catalogueObjectLabel } from '../../utils/catalogue-labels'
import { objectMark } from '../../utils/catalogue-marks'
import type { ContinuousMapRouteGeometry } from '../../utils/continuous-map-route-geometry'
import { continuousMapObjectCaptionId } from '../../utils/continuous-map-caption-layout'
import type { MapViewport, SvgViewportRect } from '../../utils/map-zoom'
import {
  projectRouteObjects,
  wardenRouteBranchShowsDetail,
  routeObjectIsVisible,
  routeObjectMarkerRadiusPixels,
} from '../../utils/route-object-geometry'
import type { SystemMapGeometry } from '../../utils/system-map-geometry'
import type { SystemObjectBranch } from '../../domain/workspace-object-branch'
import WardenMapPublicationBadge from './WardenMapPublicationBadge.vue'

const props = defineProps<{
  routeId: string
  contents: RouteContents
  geometry: ContinuousMapRouteGeometry
  layout: SystemMapGeometry
  viewport: MapViewport
  viewportRect?: SvgViewportRect
  svgPixelScale: number
  detailZoomPercent?: number
  compactLabels?: boolean
  interactionDisabled?: boolean
  selectedObjectId?: string
  selectedObjectIds?: ReadonlySet<string>
  dimmedObjectIds?: ReadonlySet<string>
  searchLocatorObjectId?: string
  preview?: 'landing' | 'pointer'
  hiddenBranch?: SystemObjectBranch
  visibleBranch?: SystemObjectBranch
  projected?: ReturnType<typeof projectRouteObjects>
  captionOffsets?: ReadonlyMap<string, Point>
  offset?: Point
}>()

const focusedObjectId = ref<string>()
const pixelsPerSceneUnit = computed(() => props.viewport.k * props.svgPixelScale)
const markerScale = computed(() => 1 / Math.max(pixelsPerSceneUnit.value, Number.EPSILON))
const sceneClip = computed(() => {
  const rect = props.viewportRect
  if (!rect || rect.width <= 0 || rect.height <= 0) return null
  const { x, y, k } = props.viewport
  const overscan = 64 * markerScale.value
  return {
    left: (rect.x - x) / k - overscan,
    top: (rect.y - y) / k - overscan,
    right: (rect.x + rect.width - x) / k + overscan,
    bottom: (rect.y + rect.height - y) / k + overscan,
  }
})

function intersectsSceneClip(point: Point, radius = 0): boolean {
  const clip = sceneClip.value
  return !clip || (point.x + radius >= clip.left && point.x - radius <= clip.right
    && point.y + radius >= clip.top && point.y - radius <= clip.bottom)
}

function captionTransform(captionId: string): string {
  const offset = props.captionOffsets?.get(captionId)
  return offset
    ? `translate(${offset.x * props.svgPixelScale} ${offset.y * props.svgPixelScale})`
    : 'translate(0 41)'
}
const showDetail = computed(() => wardenRouteBranchShowsDetail(props.viewport.k, props.svgPixelScale, props.detailZoomPercent))
const showOrbits = computed(() => props.preview === 'landing' || showDetail.value)
const rootContents = computed(() => ({
  objects: props.contents.objects.filter(object => object.placement.kind === 'route'),
  orbits: [],
}))
function isSelected(id: string): boolean {
  return props.selectedObjectIds?.has(id) === true || id === props.selectedObjectId
}
const needsOrbitalGeometry = computed(() => showOrbits.value
  || props.contents.objects.some(object => object.placement.kind === 'orbit'
    && (isSelected(object.id) || object.id === focusedObjectId.value)))
const renderedContents = computed(() => needsOrbitalGeometry.value ? props.contents : rootContents.value)
const projection = computed(() => props.projected ?? projectRouteObjects(renderedContents.value, props.geometry, props.layout))
const hiddenObjects = computed(() => new Set(props.hiddenBranch?.objectIds))
const hiddenOrbits = computed(() => new Set(props.hiddenBranch?.orbitIds))
const visibleObjects = computed(() => props.visibleBranch && new Set(props.visibleBranch.objectIds))
const branchOrbits = computed(() => props.visibleBranch && new Set(props.visibleBranch.orbitIds))
const visibleOrbits = computed(() => showOrbits.value
  ? projection.value.orbits.filter(orbit => !hiddenOrbits.value.has(orbit.id)
    && (!branchOrbits.value || branchOrbits.value.has(orbit.id))
    && intersectsSceneClip(orbit.center, Math.max(orbit.horizontal, orbit.vertical))) : [])
// Keep the screen-fixed camera updates from re-reading reactive catalogue records for every mark.
const positionedMarks = computed(() => renderedContents.value.objects.flatMap(object => {
  const point = projection.value.positions.get(object.id)
  const selected = isSelected(object.id)
  const showObject = selected || routeObjectIsVisible(object, showOrbits.value)
    || object.id === focusedObjectId.value
  return point && showObject && !hiddenObjects.value.has(object.id)
    && (!visibleObjects.value || visibleObjects.value.has(object.id))
    ? [{
        id: object.id,
        point,
        name: object.name,
        locationKey: object.locationKey,
        markerColor: object.markerColor,
        publication: object.publication,
        publicationIdentity: `route-object-${props.routeId}-${object.id}`,
        captionId: continuousMapObjectCaptionId(props.routeId, object.id),
        label: catalogueObjectLabel(object),
        glyph: objectMark(object),
        selected,
        dimmed: props.dimmedObjectIds?.has(object.id) ?? false,
      }]
    : []
}))
const marks = computed(() => positionedMarks.value.filter(mark =>
  intersectsSceneClip(mark.point) || mark.selected || mark.id === focusedObjectId.value,
))
</script>

<style scoped>
.warden-route-object { cursor: pointer; }
.warden-route-object-landing-preview { opacity: 0.52; pointer-events: none; }
.warden-route-object-pointer-preview { pointer-events: none; }
.warden-route-object:focus-visible .warden-route-object-marker,
.warden-route-object[aria-pressed="true"] .warden-route-object-marker {
  stroke: var(--map-selection, var(--map-text));
  stroke-width: 3;
}
.warden-route-object-search-locator {
  fill: none;
  pointer-events: none;
  stroke: var(--map-selection, var(--map-text));
  stroke-width: 2;
  stroke-dasharray: 4 3;
}
</style>

<style>
/* Shared with detached Warden SVG export. */
.continuous-warden-map-svg .warden-route-object-orbit {
  fill: none;
  pointer-events: none;
  stroke: var(--map-route-line, var(--map-text));
  stroke-width: 1;
  stroke-dasharray: 4 4;
  vector-effect: non-scaling-stroke;
}
.continuous-warden-map-svg .warden-route-object-marker {
  fill: var(--map-bg, var(--surface));
  stroke: var(--map-text);
  stroke-width: 1.5;
}
.continuous-warden-map-svg .warden-route-object-glyph {
  pointer-events: none;
  font-size: 16px;
}
.continuous-warden-map-svg .warden-route-object-key {
  fill: var(--map-unresolved);
  font: 9px Consolas, monospace;
  pointer-events: none;
}
.continuous-warden-map-svg .warden-route-object-name {
  fill: var(--map-text);
  font: 12px Georgia, serif;
  pointer-events: none;
}
</style>
