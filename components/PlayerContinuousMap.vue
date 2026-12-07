<template>
  <section
    class="player-continuous-map"
    :class="{ 'player-continuous-map--workspace': props.workspacePresentation, 'player-continuous-map--inline': props.inlineControls }"
    aria-label="Player-visible continuous map"
    data-player-continuous-map
  >
    <div
      v-if="props.navigationEnabled || props.orbitalPlaybackEnabled"
      class="player-continuous-map-navigation"
      :class="{ 'player-continuous-map-navigation--inline': props.inlineControls }"
      data-player-map-obstruction
      :data-workspace-bottom-controls="props.workspacePresentation || undefined"
    >
      <div v-if="props.navigationEnabled" class="player-continuous-map-control-group" role="group" aria-label="Player map navigation">
        <UButton color="neutral" variant="outline" size="xs" icon="i-lucide-arrow-left" aria-label="Pan left" @click="panBy(40, 0)" />
        <UButton color="neutral" variant="outline" size="xs" icon="i-lucide-arrow-up" aria-label="Pan up" @click="panBy(0, 40)" />
        <UButton color="neutral" variant="outline" size="xs" icon="i-lucide-arrow-down" aria-label="Pan down" @click="panBy(0, -40)" />
        <UButton color="neutral" variant="outline" size="xs" icon="i-lucide-arrow-right" aria-label="Pan right" @click="panBy(-40, 0)" />
        <UButton color="neutral" variant="outline" size="xs" icon="i-lucide-minus" aria-label="Zoom out" :disabled="!canZoomOut" @click="zoomBy(1 / 1.2)" />
        <UButton color="neutral" variant="outline" size="xs" icon="i-lucide-plus" aria-label="Zoom in" :disabled="!canZoomIn" @click="zoomBy(1.2)" />
        <UButton
          v-if="props.inspectionEnabled"
          color="neutral"
          variant="outline"
          size="xs"
          icon="i-lucide-crosshair"
          aria-label="Center selection"
          :disabled="!hasSelection"
          @click="centerSelectionManually"
        />
        <UButton color="neutral" variant="outline" size="xs" icon="i-lucide-maximize" aria-label="Fit player map" @click="fitPlayerMapManually" />
      </div>
      <OrbitalPlaybackControls
        v-if="props.orbitalPlaybackEnabled"
        :playing="playing"
        :speed="speed"
        :has-motion="hasOrbitalMotion"
        :can-play="canPlay"
        :can-reset="canReset"
        :unavailable="playbackUnavailable"
        @toggle="playing ? pause() : play()"
        @reset="reset()"
        @update:speed="setSpeed"
      />
    </div>

    <svg
      ref="mapElement"
      class="player-continuous-map-scene"
      :class="{ 'player-continuous-map-scene--fixed': !props.navigationEnabled }"
      :data-camera-transform="sceneTransform"
      role="group"
      :aria-label="`${props.document.title} continuous player map`"
      :aria-keyshortcuts="props.navigationEnabled ? 'ArrowUp ArrowDown ArrowLeft ArrowRight + - 0' : undefined"
      viewBox="0 0 960 560"
      preserveAspectRatio="xMidYMid meet"
      :tabindex="props.navigationEnabled ? 0 : undefined"
      @click.capture="inspectMapFromClick"
      @keydown.capture="inspectRouteFromKeyboard"
      @keydown="handleMapKeydown"
      @contextmenu.prevent.stop
      @pointerdown.capture="emit('map-interaction')"
      @wheel.capture="emit('map-interaction')"
      @touchstart.capture="emit('map-interaction')"
    >
      <ContinuousMapRouteLayer
        ref="routeLayer"
        :routes="routeMarks"
        :geometries="routeGeometries"
        :detail-system-ids="detailSystemIds"
        :selected-route-id="displayedRouteId"
        :read-only="!props.inspectionEnabled"
        :viewport="camera"
        :viewport-rect="nameViewport"
        :svg-pixel-scale="svgPixelScale"
        :label-clearance="objectCaptionLayout.clearance"
        project-paths
        destinations-in-foreground
      />
      <g>
        <MapAnnotationLayer
          v-if="props.document.annotations.length"
          :annotations="props.document.annotations"
          :screen-scale="scenePixelScale"
          :transform="sceneTransform"
        />
        <g v-for="system in displayedSystems" :key="system.id" class="player-continuous-system" :data-player-system-id="system.id">
          <rect
            v-if="system.geometry && viewportFrames.has(system.id)"
            class="player-continuous-system-envelope"
            :class="{ 'is-detailed': detailSystemIds.has(system.id) }"
            v-bind="viewportFrames.get(system.id)"
            :rx="18 * camera.k"
            aria-hidden="true"
          />

            <g
              v-if="system.geometry && (detailSystemIds.has(system.id) || detailMotion.isLeaving(system.id))"
              class="player-continuous-system-detail"
              :class="{ 'is-transitioning': !detailIsInteractive(system.id) }"
              :aria-hidden="detailIsInteractive(system.id) ? undefined : 'true'"
              :inert="detailIsInteractive(system.id) ? undefined : ''"
              :fill-opacity="detailMotion.progressFor(system.id)"
              :stroke-opacity="detailMotion.progressFor(system.id)"
            >
            <MapAnnotationLayer
              v-if="system.annotations?.length"
              :annotations="system.annotations"
              :screen-scale="scenePixelScale * system.geometry.scale"
              :transform="annotationTransform(system.geometry)"
              :opacity="detailMotion.progressFor(system.id)"
            />
            <g class="player-continuous-system-orbits" aria-hidden="true">
              <ellipse
                v-for="orbit in system.geometry.orbits"
                :key="orbit.id"
                :class="{ 'player-continuous-orbit--selected': isOrbitSelected(system.id, orbit.id) }"
                v-bind="viewportOrbit(orbit)"
              />
            </g>
            <g class="player-continuous-orbit-interactions">
              <ellipse
                v-for="orbit in system.geometry.orbits"
                :key="`hit-${orbit.id}`"
                class="player-continuous-orbit-hit-target"
                v-bind="viewportOrbit(orbit)"
                :aria-label="entityLabel(orbitLabel(system, orbit.id))"
                :aria-pressed="props.inspectionEnabled ? isOrbitSelected(system.id, orbit.id) : undefined"
                :data-player-system-id="system.id"
                :data-player-orbit-id="orbit.id"
                :role="props.inspectionEnabled ? 'button' : 'img'"
                :tabindex="props.inspectionEnabled ? 0 : undefined"
                @click.stop="inspectOrbit(system.id, orbit.id)"
                @keydown="event => inspectOrbitFromKeyboard(event, system.id, orbit.id)"
              />
            </g>
            <g class="player-continuous-object-interactions">
              <g
                v-for="object in system.geometry.objects"
                :key="object.id"
                class="player-continuous-object"
                :class="[
                  objectClass(system, object.id),
                  { 'player-continuous-object--selected': isObjectSelected(system.id, object.id) },
                  { 'player-continuous-object--dimmed': isDimmed(system.id, object.id) },
                ]"
                :transform="viewportTranslation(object.scenePosition)"
                :aria-label="entityLabel(objectPresentation(system, object.id).label)"
                :aria-description="isReviewAddition(system.id, object.id) ? 'Newly visible or revealed in this comparison.' : undefined"
                :aria-pressed="props.inspectionEnabled ? isObjectSelected(system.id, object.id) : undefined"
                :data-player-system-id="system.id"
                :data-player-object-id="object.id"
                :role="props.inspectionEnabled ? 'button' : 'img'"
                :tabindex="props.inspectionEnabled ? 0 : undefined"
                @click.stop="inspectObject(system.id, object.id)"
                @keydown="event => inspectObjectFromKeyboard(event, system.id, object.id)"
              >
                <circle
                  class="player-continuous-object-hit-target"
                  :r="objectHitRadius"
                  fill="transparent"
                  stroke="none"
                  pointer-events="all"
                  aria-hidden="true"
                />
                <circle v-if="objectIsUnknown(system, object.id)" class="player-continuous-object-unknown" :r="4 * objectTextScale" aria-hidden="true" />
                <circle
                  v-if="objectMarkerColor(system, object.id)"
                  class="player-continuous-object-marker-outline"
                  :r="7 * objectTextScale"
                  aria-hidden="true"
                />
                <g class="player-continuous-object-text" :style="{ '--map-object-text-scale': objectTextScale }">
                  <text
                    v-if="!objectIsUnknown(system, object.id) && objectPresentation(system, object.id).glyph"
                    class="player-continuous-object-glyph"
                    :style="{ fill: objectMarkerColor(system, object.id) }"
                    :y="5 * objectTextScale"
                    text-anchor="middle"
                    aria-hidden="true"
                  >{{ objectPresentation(system, object.id).glyph }}</text>
                  <text
                    v-if="objectCaptionLayout.offsets.has(continuousMapObjectCaptionId(system.id, object.id))"
                    class="player-continuous-object-label"
                    :x="objectCaptionLayout.offsets.get(continuousMapObjectCaptionId(system.id, object.id))!.x"
                    :y="objectCaptionLayout.offsets.get(continuousMapObjectCaptionId(system.id, object.id))!.y"
                    text-anchor="middle"
                    aria-hidden="true"
                  >
                    {{ objectPresentation(system, object.id).label }}
                  </text>
                </g>
                <PlayerDiscoveryAdditionBadge
                  v-if="isReviewAddition(system.id, object.id)"
                  :transform="`scale(${1 / svgPixelScale}) translate(21 0)`"
                />
              </g>
            </g>
            <circle
              v-if="props.searchLocatorObjectId && isObjectSelected(system.id, props.searchLocatorObjectId)"
              class="map-search-locator player-continuous-search-locator"
              data-map-search-locator
              v-bind="searchLocatorCenter(system.geometry.objects)"
              :r="10 * camera.k"
              aria-hidden="true"
            />
            <circle
              v-for="orbit in unoccupiedOrbits(system)"
              :key="`center-${orbit.id}`"
              class="player-continuous-unoccupied-center"
              :cx="camera.x + orbit.sceneCenter.x * camera.k"
              :cy="camera.y + orbit.sceneCenter.y * camera.k"
              :r="2 * camera.k"
              aria-hidden="true"
            />
            </g>

          <g
            v-if="!props.hideRevealedZoneMarkers || system.disclosure !== 'revealed'"
            class="player-continuous-system-anchor"
            :class="[`player-continuous-system-anchor--${system.disclosure}`, { 'is-selected': props.selectedSystemId === system.id }]"
            :transform="screenMarkTransform(system.anchor)"
            :data-player-system-id="system.id"
            :data-player-disclosure="system.disclosure"
            :aria-label="entityLabel(system.label)"
            :aria-description="system.disclosure === 'unknown' && props.reviewHighlights?.zones.has(system.id) ? 'Newly visible or revealed in this comparison.' : undefined"
            :aria-pressed="props.inspectionEnabled ? props.selectedSystemId === system.id : undefined"
            :role="props.inspectionEnabled ? 'button' : 'img'"
            :tabindex="props.inspectionEnabled ? 0 : undefined"
            @click.stop="selectSystem(system.id)"
            @keydown="event => selectSystemFromKeyboard(event, system.id)"
          >
            <circle v-if="system.disclosure === 'unknown'" class="player-continuous-system-unknown" r="18" aria-hidden="true" />
            <template v-else-if="system.disclosure === 'known-type'">
              <circle class="player-continuous-system-known" r="12" aria-hidden="true" />
              <circle class="player-continuous-system-core" r="3" aria-hidden="true" />
            </template>
            <template v-else>
              <circle class="player-continuous-system-revealed" r="9" aria-hidden="true" />
              <circle class="player-continuous-system-core" r="3" aria-hidden="true" />
            </template>
            <PlayerDiscoveryAdditionBadge
              v-if="system.disclosure === 'unknown' && props.reviewHighlights?.zones.has(system.id)"
              transform="translate(21 0)"
            />
          </g>
        </g>

      <g class="player-continuous-name-layer">
        <g
          v-for="label in systemNameLabels"
          :key="label.systemId"
          class="player-continuous-name-target"
          :class="{ 'is-selected': props.selectedSystemId === label.systemId }"
          :transform="`translate(${label.x} ${label.y})`"
          :data-player-system-id="label.systemId"
          :aria-label="entityLabel(label.name)"
          :aria-description="reviewZoneDescription(label.systemId)"
          :aria-pressed="props.inspectionEnabled ? props.selectedSystemId === label.systemId : undefined"
          :role="props.inspectionEnabled ? 'button' : 'img'"
          :tabindex="props.inspectionEnabled ? 0 : undefined"
          @click.stop="selectSystem(label.systemId)"
          @keydown="event => selectSystemFromKeyboard(event, label.systemId)"
        >
          <line
            v-if="label.hasLeader"
            class="player-continuous-name-leader"
            :x1="label.anchorX - label.x"
            :y1="label.anchorY - label.y"
            :x2="0"
            :y2="label.height / 2"
            pointer-events="none"
            aria-hidden="true"
          />
          <rect class="player-continuous-name-background" :x="-label.width / 2" :width="label.width" :height="label.height" rx="5" aria-hidden="true" />
          <text
            class="player-continuous-name"
            :style="{ fontSize: `${SYSTEM_NAME_FONT_PIXELS / svgPixelScale}px` }"
            :y="label.height * .68"
            :textLength="label.textWidth"
            lengthAdjust="spacingAndGlyphs"
            text-anchor="middle"
            aria-hidden="true"
          >{{ label.displayName }}</text>
          <PlayerDiscoveryAdditionBadge
            v-if="reviewZoneDescription(label.systemId)"
            :transform="`translate(${label.width / 2} 0) scale(${1 / svgPixelScale})`"
          />
        </g>
      </g>
      <g class="player-continuous-route-destinations" aria-hidden="true">
        <g
          v-for="route in anonymousRoutes"
          :key="route.id"
          :data-player-destination-route-id="route.id"
          :class="{ 'is-selected': route.id === displayedRouteId }"
          :transform="screenMarkTransform(route.end)"
        >
          <text
            v-if="objectCaptionLayout.offsets.has(continuousMapDestinationCaptionId(route.id))"
            class="player-continuous-destination-caption"
            :x="objectCaptionLayout.offsets.get(continuousMapDestinationCaptionId(route.id))!.x * svgPixelScale"
            :y="objectCaptionLayout.offsets.get(continuousMapDestinationCaptionId(route.id))!.y * svgPixelScale"
            text-anchor="middle"
          >{{ route.destinationCaption }}</text>
          <circle class="player-continuous-destination-hit" r="12" fill="transparent" />
          <circle class="cluster-exit-mark" r="7" />
        </g>
      </g>
      </g>
      <PlayerRouteBranchLayer
        v-if="props.document.routeBranches.length"
        :layers="routeBranchLayers"
        :caption-offsets="objectCaptionLayout.offsets"
        :camera="camera"
        :svg-pixel-scale="svgPixelScale"
        :selected-branch-id="props.selectedBranchId"
        :selection="branchSelection"
        :dimmed-objects="props.dimmedBranchObjects"
        :review-added-objects="props.reviewHighlights?.objects"
        :read-only="!props.inspectionEnabled"
        @inspect="(branchId, target) => emit('inspect-branch', branchId, target)"
      />
      <g v-if="framedObjectPoint" class="player-frame-halo" :transform="screenMarkTransform(framedObjectPoint)" aria-hidden="true" pointer-events="none">
        <circle r="21" stroke="var(--map-bg)" stroke-width="6" />
        <circle r="21" stroke="var(--map-selected)" stroke-width="3" />
      </g>
    </svg>
    <div v-if="$slots.overlay" class="player-continuous-map-overlay">
      <slot name="overlay" />
    </div>
  </section>
</template>

<script setup lang="ts">
/** Renders one public Cluster canvas with a local camera and public-only semantic detail. */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { usePlayerContinuousMapViewport } from '../composables/usePlayerContinuousMapViewport'
import { useContinuousMapDetailMotion } from '../composables/useContinuousMapDetailMotion'
import { usePlayerOrbitalPlayback } from '../composables/usePlayerOrbitalPlayback'
import type { PlayerClusterDocument, PlayerObjectMarker, PlayerOrbit, PlayerSystemDocument } from '../domain/player-projection'
import type { PlayerUsableRectReader, PlayerInspectionTarget } from '../utils/player-inspection'
import type { Point } from '../domain/workspace'
import { continuousMapDestinationCaptionId, continuousMapObjectCaptionId, layoutContinuousMapObjectCaptions, type ContinuousMapObjectCaption } from '../utils/continuous-map-caption-layout'
import { getSvgViewportRect, projectMapEllipse, projectMapPoint, type SvgViewportRect } from '../utils/map-zoom'
import type { PlayerImageViewportSnapshot } from '../utils/continuous-player-image-export'
import type { ContinuousMapRouteGeometry } from '../utils/continuous-map-route-geometry'
import type { PlayerContinuousSystemProjection } from '../utils/player-continuous-map-projection'
import { continuousMapTextScale, displaySystemOrbitalFrame, type ContinuousWardenSystemProjection } from '../utils/continuous-map-projection'
import { CONTINUOUS_SYSTEM_NAME_FONT_PIXELS as SYSTEM_NAME_FONT_PIXELS, continuousMapNameLabelFramePosition } from '../utils/continuous-map-name-labels'
import { continuousSystemFrames } from '../utils/continuous-system-frames'
import { buildContinuousMapRouteGeometries } from '../utils/continuous-map-route-geometry'
import {
  playerContinuousDetailSystemIds,
  projectPlayerContinuousMap,
} from '../utils/player-continuous-map-projection'
import {
  layoutPlayerContinuousNameLabels,
  playerContinuousTargetBounds,
  playerContinuousTargetMinimumScale,
  type PlayerContinuousNameLabel,
} from '../utils/player-continuous-map-layout'
import { playerObjectPresentation } from '../utils/player-object-presentation'
import { PLAYER_CLUSTER_UNKNOWN_MARKER_RADIUS } from '../utils/cluster-system-presentation'
import { centerContinuousMapRouteViewport } from '../utils/continuous-map-route-viewport'
import { projectPlayerContinuousRouteEndpoints } from '../utils/player-continuous-route-projection'
import ContinuousMapRouteLayer from './maps/ContinuousMapRouteLayer.vue'
import MapAnnotationLayer from './maps/MapAnnotationLayer.vue'
import OrbitalPlaybackControls from './maps/OrbitalPlaybackControls.vue'
import PlayerRouteBranchLayer from './maps/PlayerRouteBranchLayer.vue'
import PlayerDiscoveryAdditionBadge from './maps/PlayerDiscoveryAdditionBadge.vue'
import type { PlayerReviewHighlights } from '../utils/player-review-highlights'
import type { PresentationCue } from '../utils/player-presentation-messages'
import { playerRouteBranchBounds, playerRouteBranchTargetBounds, projectPlayerRouteBranch } from '../utils/player-route-branch-geometry'
import { routeBranchDetailScale, routeBranchShowsDetail } from '../utils/route-object-geometry'

const props = withDefaults(defineProps<{
  document: PlayerClusterDocument
  active?: boolean
  navigationEnabled?: boolean
  inspectionEnabled?: boolean
  inlineControls?: boolean
  orbitalPlaybackEnabled?: boolean
  selectedSystemId: string | null
  selectedRouteId?: string | null
  highlightedRouteId?: string | null
  selectedBranchId?: string | null
  dimmedBranchObjects: ReadonlyMap<string, ReadonlySet<string>>
  selectedObjectId?: string | null
  selectedOrbitId?: string | null
  searchLocatorObjectId?: string | null
  dimmedObjectIds: ReadonlySet<string>
  getUsableClientRect?: PlayerUsableRectReader
  workspacePresentation?: boolean
  preserveViewportOnDocumentChange?: boolean
  hideRevealedZoneMarkers?: boolean
  reviewHighlights?: PlayerReviewHighlights
}>(), { active: true, navigationEnabled: true, inspectionEnabled: true, orbitalPlaybackEnabled: true, selectedObjectId: null, selectedOrbitId: null, searchLocatorObjectId: null, workspacePresentation: false })

const emit = defineEmits<{
  'select-system': [publicSystemId: string]
  'inspect-object': [publicSystemId: string, publicObjectId: string]
  'inspect-orbit': [publicSystemId: string, publicOrbitId: string]
  'inspect-route': [publicRouteId: string]
  'inspect-branch': [branchId: string, target: PlayerInspectionTarget]
  'map-interaction': []
}>()

const VIEWPORT = { x: 0, y: 0, width: 960, height: 560 }
const mapElement = ref<SVGSVGElement | null>(null)
const routeLayer = ref<InstanceType<typeof ContinuousMapRouteLayer> | null>(null)
const projection = computed(() => projectPlayerContinuousMap(props.document))
const displayFrames = computed(() => continuousSystemFrames(projection.value.systems.flatMap(system =>
  system.geometry ? [{ id: system.id, anchor: system.anchor, envelope: system.geometry.envelope }] : [],
)))
const nameSystems = computed(() => projection.value.systems.map(system => {
  if (!system.geometry) return system
  const frame = displayFrames.value.get(system.id)
  return {
    ...system,
    geometry: {
      ...system.geometry,
      envelope: hasPositiveFrame(frame) ? frame : system.geometry.envelope,
    },
  }
}))
const contentBounds = computed(() => projection.value.bounds)
const usableRectReader = computed(() => props.getUsableClientRect)
const mapViewport = usePlayerContinuousMapViewport({
  element: mapElement,
  contentBounds,
  active: computed(() => props.active !== false),
  navigationEnabled: computed(() => props.navigationEnabled),
  getUsableClientRect: usableRectReader,
  onCameraChange: updateDetailReveal,
  onManualCameraInteraction: () => emit('map-interaction'),
})
const {
  camera,
  canZoomIn,
  canZoomOut,
  cancelCameraFlight,
  fitPlayerMap,
  frameBounds,
  frameView,
  handleMapKeydown,
  panBy,
  sceneTransform,
  setViewport,
  getUsableViewportRect,
  measureSvg,
  resolveFrame,
  svgPixelScale,
  zoomBy,
} = mapViewport
const detailSystemIds = shallowRef<ReadonlySet<string>>(new Set())
const detailMotion = useContinuousMapDetailMotion(detailSystemIds)
const {
  hasMotion: hasOrbitalMotion, hasMotionFor, frameFor, elapsedMs, speed, setSpeed, playing, reducedMotion,
  canPlay, canReset, play, pause, reset,
} = usePlayerOrbitalPlayback(
  () => props.document, () => props.active && props.orbitalPlaybackEnabled,
)
const playbackUnavailable = computed(() => {
  if (!hasOrbitalMotion.value) return 'No movable objects on published Orbits.'
  if (reducedMotion.value) return 'Reduced motion is enabled.'
  return ''
})
const displayedSystems = computed(() => {
  const systems = projection.value.systems
  if (!elapsedMs.value || !systems.some(system => hasMotionFor(system.id) && detailMotion.progressFor(system.id) > 0)) {
    return systems
  }
  return systems.map(system => detailMotion.progressFor(system.id) > 0 ? displaySystem(system) : system)
})

function displaySystem(system: PlayerContinuousSystemProjection): PlayerContinuousSystemProjection {
  if (!system.geometry) return system
  const frame = frameFor(system.id)
  return frame ? { ...system, geometry: displaySystemOrbitalFrame(system.geometry, frame) } : system
}

const nameViewport = shallowRef<SvgViewportRect>(VIEWPORT)
const scenePixelScale = computed(() => camera.value.k * svgPixelScale.value)
function annotationTransform(geometry: ContinuousWardenSystemProjection): string {
  const origin = geometry.projectLocalPoint({ x: 0, y: 0 })
  return `${viewportTranslation(origin)} scale(${camera.value.k * geometry.scale})`
}

// Drawing in viewport coordinates keeps the visible SVG out of the camera's scaled layer.
const objectTextScale = computed(() => camera.value.k * continuousMapTextScale(scenePixelScale.value, 16, 28))
const objectHitRadius = computed(() => Math.max(12 / svgPixelScale.value, 8 * objectTextScale.value))
const viewportFrames = computed(() => new Map([...displayFrames.value].flatMap(([id, frame]) => hasPositiveFrame(frame)
  ? [[id, { ...projectMapPoint(frame, camera.value), width: frame.width * camera.value.k, height: frame.height * camera.value.k }] as const]
  : [])))
// Jump Routes retain their published anchors during orbital playback, including roots placed along them.
const routeDescriptors = computed(() => projectPlayerContinuousRouteEndpoints(
  props.document,
  projection.value.systems,
  detailSystemIds.value,
  scenePixelScale.value,
))
const anonymousRoutes = computed(() => routeDescriptors.value.filter(route => route.unresolved))
const routeMarks = computed(() => routeDescriptors.value.map(route => ({
  id: route.id,
  jumpLevel: route.jumpLevel,
  accessibleLabel: route.accessibleLabel,
  newlyVisible: props.reviewHighlights?.routes.has(route.id),
  unresolved: route.unresolved,
  ...(route.destinationCaption ? { destinationCaption: route.destinationCaption } : {}),
})))
const routeFanOutLimitPixels = computed(() => Math.min(
  96,
  Math.min(nameViewport.value.width, nameViewport.value.height) * svgPixelScale.value / 4,
))
const routeGeometries = computed(() => buildContinuousMapRouteGeometries(
  routeDescriptors.value,
  {
    pixelsPerSceneUnit: scenePixelScale.value,
    fanOutLimitPixels: routeFanOutLimitPixels.value,
  },
))
const displayedRouteCurves = computed(() => {
  const displayed = routeLayer.value?.displayedMarks
  return displayed ? new Map(displayed.map(({ id, geometry }) => [id, geometry])) : routeGeometries.value
})
const branchSelection = computed<PlayerInspectionTarget | null>(() => {
  if (props.selectedObjectId) return { kind: 'object', id: props.selectedObjectId }
  if (props.selectedOrbitId) return { kind: 'orbit', id: props.selectedOrbitId }
  return null
})
const showRouteBranchDetail = computed(() => routeBranchShowsDetail(camera.value.k, svgPixelScale.value))
const routeBranchLayers = computed(() => props.document.routeBranches.flatMap(branch => {
  const frame = showRouteBranchDetail.value || props.selectedBranchId === branch.id ? frameFor(branch.id) : undefined
  const geometry = projectPlayerRouteBranch(branch, displayedRouteCurves.value, frame)
  return geometry ? [{ branchId: branch.id, geometry }] : []
}))
const hasSelection = computed(() => props.selectedSystemId !== null || props.selectedRouteId != null || props.selectedBranchId != null)
const displayedRouteId = computed(() => props.highlightedRouteId === undefined ? props.selectedRouteId ?? null : props.highlightedRouteId)
const framedObject = shallowRef<Extract<PresentationCue, { objectId: string }> | null>(null)
let haloTimeout: number | undefined
const framedObjectPoint = computed(() => {
  const cue = framedObject.value
  if (!cue) return null
  if (cue.kind === 'zone-object') {
    return displayedSystems.value.find(system => system.id === cue.id)?.geometry?.objects
      .find(object => object.id === cue.objectId)?.scenePosition
  }
  return routeBranchLayers.value.find(layer => layer.branchId === cue.id)?.geometry.objects
    .find(({ object }) => object.id === cue.objectId)?.point
})
const overviewNameLabels = computed(() => layoutPlayerContinuousNameLabels(
  nameSystems.value,
  camera.value,
  svgPixelScale.value,
  nameViewport.value,
))
const systemNameLabels = computed<PlayerContinuousNameLabel[]>(() => overviewNameLabels.value.map(label => {
  const frame = displayFrames.value.get(label.systemId)
  if (!hasPositiveFrame(frame)) return label
  const progress = detailMotion.progressFor(label.systemId)
  const position = continuousMapNameLabelFramePosition(
    label, frame, camera.value, svgPixelScale.value, progress, nameViewport.value,
  )
  return {
    ...label,
    ...position,
    hasLeader: label.hasLeader && progress < .12,
  }
}))

const objectCaptionLayout = computed(() => {
  const obstacles = systemNameLabels.value.map(label => ({
    x: label.x - label.width / 2, y: label.y, width: label.width, height: label.height,
  }))
  const objects: ContinuousMapObjectCaption[] = []
  const toViewport = (point: Point) => projectMapPoint(point, camera.value)
  const systemUnit = objectTextScale.value
  const routeUnit = 1 / svgPixelScale.value
  for (const system of displayedSystems.value) {
    if (!system.geometry || !detailSystemIds.value.has(system.id)) continue
    for (const object of system.geometry.objects) {
      objects.push({
        id: continuousMapObjectCaptionId(system.id, object.id),
        point: toViewport(object.scenePosition), radius: isReviewAddition(system.id, object.id) ? 32 * routeUnit : objectHitRadius.value,
        unit: systemUnit, name: objectPresentation(system, object.id).label,
        selected: isObjectSelected(system.id, object.id), preferRight: true,
      })
    }
  }
  const showBranchDetail = showRouteBranchDetail.value
  for (const { branchId, geometry } of routeBranchLayers.value) {
    for (const { object, point } of geometry.objects) {
      const selected = props.selectedBranchId === branchId && props.selectedObjectId === object.id
      if (object.placement.kind !== 'branch-root' && !showBranchDetail && !selected) continue
      objects.push({
        id: continuousMapObjectCaptionId(branchId, object.id), point: toViewport(point),
        radius: (isReviewAddition(branchId, object.id) ? 32 : 13) * routeUnit, unit: routeUnit,
        name: showBranchDetail ? object.label : undefined, selected,
      })
    }
  }
  for (const route of anonymousRoutes.value) {
    objects.push({
      id: continuousMapDestinationCaptionId(route.id), point: toViewport(route.end), radius: 8 * routeUnit,
      unit: routeUnit, name: route.destinationCaption, selected: route.id === displayedRouteId.value, preferRight: true,
    })
  }
  return layoutContinuousMapObjectCaptions(objects, obstacles, nameViewport.value, svgPixelScale.value)
})

let resizeObserver: ResizeObserver | undefined
let suppressDetailFocusHandoff = false
let pendingDetailFocusHandoff: {
  document: PlayerClusterDocument
  element: SVGSVGElement
  systemId: string
  activeElement: Element
} | null = null

watch(() => props.document, () => {
  clearFrameHalo()
  suppressDetailFocusHandoff = true
  pendingDetailFocusHandoff = null
  detailSystemIds.value = new Set()
  if (props.preserveViewportOnDocumentChange) updateDetailReveal(camera.value)
  else fitPlayerMap()
  void nextTick().then(() => { suppressDetailFocusHandoff = false })
}, { flush: 'post' })

watch(detailSystemIds, (next, previous) => {
  pendingDetailFocusHandoff = null
  if (suppressDetailFocusHandoff) return
  const element = mapElement.value
  const activeElement = element?.ownerDocument.activeElement
  if (!element || !(activeElement instanceof Element) || !element.contains(activeElement)) return
  const detail = activeElement.closest<SVGGElement>('.player-continuous-system-detail')
  const owner = detail?.closest<SVGGElement>('.player-continuous-system')
  const systemId = owner?.getAttribute('data-player-system-id')
  if (!systemId || next.has(systemId) || !previous.has(systemId)) return
  pendingDetailFocusHandoff = { document: props.document, element, systemId, activeElement }
}, { flush: 'pre' })

watch(detailSystemIds, async () => {
  const handoff = pendingDetailFocusHandoff
  pendingDetailFocusHandoff = null
  if (!handoff) return
  await nextTick()
  if (props.document !== handoff.document || !props.active || mapElement.value !== handoff.element
    || !handoff.element.isConnected) return
  const activeElement = handoff.element.ownerDocument.activeElement
  if (activeElement !== handoff.element.ownerDocument.body && activeElement !== handoff.activeElement) return
  const name = [...handoff.element.querySelectorAll<SVGElement>('.player-continuous-name-target')]
    .find(candidate => candidate.getAttribute('data-player-system-id') === handoff.systemId
      && isVisibleFocusTarget(candidate, handoff.element))
  if (name) name.focus({ preventScroll: true })
  else handoff.element.focus({ preventScroll: true })
}, { flush: 'post' })

watch(usableRectReader, refreshNameViewport, { flush: 'post' })

onMounted(() => {
  const element = mapElement.value
  refreshNameViewport()
  if (!element || typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(() => {
    refreshNameViewport()
    updateDetailReveal(camera.value)
  })
  resizeObserver.observe(element)
})
onBeforeUnmount(() => resizeObserver?.disconnect())
onBeforeUnmount(clearFrameHalo)

function detailIsInteractive(systemId: string): boolean {
  return detailSystemIds.value.has(systemId) && detailMotion.progressFor(systemId) === 1
}

function hasPositiveFrame(frame: SvgViewportRect | undefined): frame is SvgViewportRect {
  return !!frame && Number.isFinite(frame.width) && Number.isFinite(frame.height)
    && frame.width > 0 && frame.height > 0
}

function updateDetailReveal(nextCamera: { x: number; y: number; k: number }): void {
  const current = detailSystemIds.value
  detailSystemIds.value = playerContinuousDetailSystemIds(
    projection.value.systems,
    nextCamera.k,
    svgPixelScale.value,
    current,
  )
}

function isObjectSelected(systemId: string, objectId: string): boolean {
  return props.selectedSystemId === systemId && props.selectedObjectId === objectId
}

function isReviewAddition(ownerId: string, objectId: string): boolean {
  return props.reviewHighlights?.objects.get(ownerId)?.has(objectId) ?? false
}

function reviewZoneDescription(systemId: string): string | undefined {
  if (props.reviewHighlights?.zones.has(systemId)) return 'Newly visible or revealed in this comparison.'
  if (!detailSystemIds.value.has(systemId) && props.reviewHighlights?.objects.has(systemId)) {
    return 'Contains newly visible or revealed objects in this comparison.'
  }
}

function isOrbitSelected(systemId: string, orbitId: string): boolean {
  return props.selectedSystemId === systemId && props.selectedOrbitId === orbitId
}

function isDimmed(systemId: string, objectId: string): boolean {
  return props.selectedSystemId === systemId && props.dimmedObjectIds.has(objectId)
}

const publicObjectsBySystem = computed(() => new Map(props.document.systems.flatMap(system =>
  system.disclosure === 'revealed'
    ? [[system.id, new Map(system.map.objects.map(object => [object.id, object] as const))] as const]
    : [],
)))

function objectFromProjection(system: PlayerContinuousSystemProjection, objectId: string): PlayerObjectMarker | undefined {
  return publicObjectsBySystem.value.get(system.id)?.get(objectId)
}

function objectPresentation(system: PlayerContinuousSystemProjection, objectId: string) {
  const object = objectFromProjection(system, objectId)
  if (!object) return { label: 'Unknown presence', glyph: null }
  const presentation = playerObjectPresentation(object)
  return { label: presentation.label, glyph: presentation.glyph }
}

function objectClass(system: PlayerContinuousSystemProjection, objectId: string): string | undefined {
  const object = objectFromProjection(system, objectId)
  return object?.disclosure === 'unknown' ? 'player-continuous-object--unknown' : undefined
}

function objectIsUnknown(system: PlayerContinuousSystemProjection, objectId: string): boolean {
  return objectFromProjection(system, objectId)?.disclosure === 'unknown'
}

function objectMarkerColor(system: PlayerContinuousSystemProjection, objectId: string): string | undefined {
  const object = objectFromProjection(system, objectId)
  return object?.disclosure === 'unknown' ? undefined : object?.markerColor
}

function orbitFromProjection(system: PlayerContinuousSystemProjection, orbitId: string): PlayerOrbit | undefined {
  if (system.disclosure !== 'revealed') return undefined
  const marker = props.document.systems.find(candidate => candidate.id === system.id)
  return marker?.disclosure === 'revealed' ? marker.map.orbits.find(orbit => orbit.id === orbitId) : undefined
}

function orbitLabel(system: PlayerContinuousSystemProjection, orbitId: string): string {
  const orbit = orbitFromProjection(system, orbitId)
  if (!orbit || orbit.hostId === null) return 'Orbit around unoccupied center'
  const host = objectFromProjection(system, orbit.hostId)
  return host ? `Orbit around ${playerObjectPresentation(host).label}` : 'Orbit'
}

function unoccupiedOrbits(system: PlayerContinuousSystemProjection) {
  if (system.disclosure !== 'revealed' || !system.geometry) return []
  const marker = props.document.systems.find(candidate => candidate.id === system.id)
  if (marker?.disclosure !== 'revealed') return []
  const unoccupiedIds = new Set(marker.map.orbits.filter(orbit => orbit.hostId === null).map(orbit => orbit.id))
  return system.geometry.orbits.filter(orbit => unoccupiedIds.has(orbit.id))
}

function selectSystemFromKeyboard(event: KeyboardEvent, systemId: string): void {
  if (!props.inspectionEnabled || (event.key !== 'Enter' && event.key !== ' ')) return
  event.preventDefault()
  event.stopPropagation()
  selectSystem(systemId)
}

function entityLabel(label: string): string {
  return props.inspectionEnabled ? `Inspect ${label}` : label
}

function selectSystem(systemId: string): void {
  if (props.inspectionEnabled) emit('select-system', systemId)
}

function inspectObjectFromKeyboard(event: KeyboardEvent, systemId: string, objectId: string): void {
  if (!props.inspectionEnabled || (event.key !== 'Enter' && event.key !== ' ')) return
  event.preventDefault()
  event.stopPropagation()
  inspectObject(systemId, objectId)
}

function inspectOrbitFromKeyboard(event: KeyboardEvent, systemId: string, orbitId: string): void {
  if (!props.inspectionEnabled || (event.key !== 'Enter' && event.key !== ' ')) return
  event.preventDefault()
  event.stopPropagation()
  inspectOrbit(systemId, orbitId)
}

function inspectMapFromClick(event: MouseEvent): void {
  if (!props.active || !props.inspectionEnabled) return
  if (event.detail > 0 && resolveOverlappingObjectHit(event)) return
  const destinationId = event.target instanceof Element
    ? event.target.closest('[data-player-destination-route-id]')?.getAttribute('data-player-destination-route-id')
    : null
  const routeId = destinationId ?? routeLayer.value?.routeIdAtStroke(event) ?? routeIdAtTarget(event.target)
  if (!routeId || !routeDescriptors.value.some(route => route.id === routeId)) return
  if (destinationId) routeLayer.value?.focusRoute(routeId)
  emit('inspect-route', routeId)
}

/** A transparent tolerance circle must not win over a neighbouring symbol or caption. */
function resolveOverlappingObjectHit(event: MouseEvent): boolean {
  const map = mapElement.value
  const target = event.target
  if (!map || !(target instanceof Element) || !target.closest('.player-continuous-object')
    || target.closest('.player-continuous-object-label, .player-discovery-addition')) return false
  let winner: SVGGElement | undefined
  let winnerIsSymbol = false
  let distance = Infinity
  for (const hit of map.ownerDocument.elementsFromPoint(event.clientX, event.clientY)) {
    if (!map.contains(hit)) continue
    const mark = hit.closest<SVGGElement>('.player-continuous-object')
    if (!mark) continue
    if (hit.matches('.player-continuous-object-label') || hit.closest('.player-discovery-addition')) {
      winner = mark
      break
    }
    const isSymbol = hit.matches('.player-continuous-object-glyph, .player-continuous-object-unknown')
    if (!isSymbol && (winnerIsSymbol || !hit.matches('.player-continuous-object-hit-target'))) continue
    const bounds = hit.getBoundingClientRect()
    const candidateDistance = Math.hypot(bounds.x + bounds.width / 2 - event.clientX, bounds.y + bounds.height / 2 - event.clientY)
    if ((isSymbol && !winnerIsSymbol) || candidateDistance < distance) {
      winner = mark
      winnerIsSymbol = isSymbol
      distance = candidateDistance
    }
  }
  const { playerSystemId, playerObjectId } = winner?.dataset ?? {}
  if (!winner || winner.contains(target) || !playerSystemId || !playerObjectId) return false
  event.stopPropagation()
  winner.focus({ preventScroll: true })
  inspectObject(playerSystemId, playerObjectId)
  return true
}

function inspectRouteFromKeyboard(event: KeyboardEvent): void {
  if (!props.inspectionEnabled || (event.key !== 'Enter' && event.key !== ' ')) return
  const routeId = routeIdAtTarget(event.target)
  if (!routeId || !routeDescriptors.value.some(route => route.id === routeId)) return
  event.preventDefault()
  event.stopPropagation()
  emit('inspect-route', routeId)
}

function routeIdAtTarget(target: EventTarget | null): string | null {
  return target instanceof Element
    ? target.closest('.cluster-route[data-route-id]')?.getAttribute('data-route-id') ?? null
    : null
}

function inspectObject(systemId: string, objectId: string): void {
  if (!props.active || !props.inspectionEnabled) return
  emit('inspect-object', systemId, objectId)
}

function inspectOrbit(systemId: string, orbitId: string): void {
  if (!props.active || !props.inspectionEnabled) return
  emit('inspect-orbit', systemId, orbitId)
}

function viewportTranslation(point: Point): string {
  const { x, y } = projectMapPoint(point, camera.value)
  return `translate(${x} ${y})`
}

function viewportOrbit(orbit: { sceneCenter: Point; sceneRadii: { horizontal: number; vertical: number }; rotation: number }) {
  return projectMapEllipse(orbit.sceneCenter, orbit.sceneRadii, orbit.rotation, camera.value)
}

function searchLocatorCenter(objects: readonly { id: string; scenePosition: Point }[]) {
  const object = objects.find(candidate => candidate.id === props.searchLocatorObjectId)
  if (!object) return
  const { x, y } = projectMapPoint(object.scenePosition, camera.value)
  return { cx: x, cy: y }
}

function screenMarkTransform(anchor: Point): string {
  return `${viewportTranslation(anchor)} scale(${1 / svgPixelScale.value})`
}

function centerSystem(systemId: string, animated = false): boolean {
  const system = projection.value.systems.find(candidate => candidate.id === systemId)
  if (!system) return false
  const markerMargin = PLAYER_CLUSTER_UNKNOWN_MARKER_RADIUS + 12
  const bounds = system.geometry?.envelope ?? {
    x: system.anchor.x - markerMargin,
    y: system.anchor.y - markerMargin,
    width: markerMargin * 2,
    height: markerMargin * 2,
  }
  measureSvg()
  const minimumScale = playerContinuousTargetMinimumScale(
    system,
    svgPixelScale.value,
    detailSystemIds.value.has(systemId),
  )
  return frameBounds(bounds, camera.value.k, minimumScale, animated)
}

function centerSelection(): boolean {
  if (props.selectedRouteId) return centerRoute(props.selectedRouteId)
  if (props.selectedBranchId) return centerBranch(props.selectedBranchId, props.document, branchSelection.value ?? undefined)
  const systemId = props.selectedSystemId
  if (!systemId) return false
  if (props.selectedObjectId) return centerTarget({ kind: 'object', id: props.selectedObjectId }, systemId)
  if (props.selectedOrbitId) return centerTarget({ kind: 'orbit', id: props.selectedOrbitId }, systemId)
  return centerSystem(systemId)
}

function centerBranch(
  branchId: string,
  expectedDocument: PlayerClusterDocument,
  target?: PlayerInspectionTarget,
  animated = false,
): boolean {
  if (!props.active || props.document !== expectedDocument) return false
  const branch = props.document.routeBranches.find(branch => branch.id === branchId)
  if (!branch) return false
  const orbitalFrame = frameFor(branchId)
  const geometry = projectPlayerRouteBranch(branch, displayedRouteCurves.value, orbitalFrame)
  if (!geometry) return false
  const bounds = target ? playerRouteBranchTargetBounds(geometry, target) : playerRouteBranchBounds(geometry)
  if (!bounds) return false
  const needsDetail = target && (target.kind === 'orbit' || geometry.objects.some(({ object }) =>
    object.id === target.id && object.placement.kind !== 'branch-root'))
  measureSvg()
  const detailScale = needsDetail ? routeBranchDetailScale(svgPixelScale.value) : undefined
  const initialFrame = resolveFrame(bounds, camera.value.k, detailScale)
  if (!initialFrame) return false
  if (branch.anchor.kind !== 'route') return setViewport(initialFrame, animated)

  // Use the resulting scale rather than the route layer's rendered or interpolated curve.
  const routeId = branch.anchor.routeId
  const curve = routeGeometryAt(routeId, initialFrame.k)
  const updatedGeometry = curve && projectPlayerRouteBranch(branch, new Map([[routeId, curve]]), orbitalFrame)
  if (!updatedGeometry) return false
  const updatedBounds = target ? playerRouteBranchTargetBounds(updatedGeometry, target) : playerRouteBranchBounds(updatedGeometry)
  return updatedBounds ? frameBounds(updatedBounds, initialFrame.k, detailScale, animated) : false
}

function routeGeometryAt(routeId: string, scale: number): ContinuousMapRouteGeometry | undefined {
  const details = playerContinuousDetailSystemIds(
    projection.value.systems,
    scale,
    svgPixelScale.value,
    detailSystemIds.value,
  )
  const endpoints = projectPlayerContinuousRouteEndpoints(
    props.document, projection.value.systems, details, scale * svgPixelScale.value,
  )
  return buildContinuousMapRouteGeometries(endpoints, {
    pixelsPerSceneUnit: scale * svgPixelScale.value,
    fanOutLimitPixels: routeFanOutLimitPixels.value,
  }).get(routeId)
}

function centerRoute(routeId: string, animated = false): boolean {
  if (!props.active || !routeDescriptors.value.some(route => route.id === routeId)) return false
  const usableRect = getUsableViewportRect()
  if (!usableRect) return false
  const fitted = centerContinuousMapRouteViewport({
    current: camera.value,
    usableRect,
    padding: 14 / Math.max(svgPixelScale.value, Number.MIN_VALUE),
    svgPixelScale: svgPixelScale.value,
    geometryAt: scale => routeGeometryAt(routeId, scale),
  })
  return fitted ? setViewport(fitted, animated) : false
}

function centerTarget(target: PlayerInspectionTarget, systemId: string, animated = false): boolean {
  const published = projection.value.systems.find(candidate => candidate.id === systemId)
  const system = published && displaySystem(published)
  if (!system?.geometry) return false
  const bounds = playerContinuousTargetBounds(system.geometry, target)
  if (!bounds) return false
  // A review can reveal the map and frame the target before the resize observer runs.
  measureSvg()
  const minimumScale = playerContinuousTargetMinimumScale(
    system,
    svgPixelScale.value,
    detailSystemIds.value.has(systemId),
  )
  return frameBounds(bounds, camera.value.k, minimumScale, animated)
}

function centerSelectionManually(): void {
  emit('map-interaction')
  centerSelection()
}

function fitPlayerMapManually(): void {
  emit('map-interaction')
  fitPlayerMap()
}

/** Search and explicit Center requests are fenced by their exact detached system document. */
function revealTarget(target: PlayerInspectionTarget, expectedDocument: PlayerSystemDocument): boolean {
  if (!props.active) return false
  const system = props.document.systems.find(candidate => candidate.id === props.selectedSystemId)
  if (system?.disclosure !== 'revealed' || system.map !== expectedDocument) return false
  return centerTarget(target, system.id)
}

function centerSystemForDocument(systemId: string, expectedClusterDocument: PlayerClusterDocument): boolean {
  if (props.document !== expectedClusterDocument) return false
  return centerSystem(systemId)
}

function centerRouteForDocument(routeId: string, expectedClusterDocument: PlayerClusterDocument): boolean {
  if (props.document !== expectedClusterDocument) return false
  return centerRoute(routeId)
}

function describeRoute(routeId: string) {
  return routeDescriptors.value.find(route => route.id === routeId)
}

function clearFrameHalo(): void {
  if (haloTimeout !== undefined) window.clearTimeout(haloTimeout)
  haloTimeout = undefined
  framedObject.value = null
}

function framePresentation(cue: PresentationCue, document: PlayerClusterDocument): boolean {
  if (!props.active || props.document !== document) return false
  clearFrameHalo()
  if (cue.kind === 'view') return frameView(cue.bounds)
  if (cue.kind === 'zone') return centerSystem(cue.id, true)
  if (cue.kind === 'route') return centerRoute(cue.id, true)
  if (!('objectId' in cue)) return false
  const target = { kind: 'object' as const, id: cue.objectId }
  const framed = cue.kind === 'zone-object' ? centerTarget(target, cue.id, true) : centerBranch(cue.id, document, target, true)
  if (framed) {
    framedObject.value = cue
    haloTimeout = window.setTimeout(clearFrameHalo, 2200)
  }
  return framed
}

function refreshNameViewport(): void {
  measureSvg()
  const next = getUsableViewportRect()
  if (next) nameViewport.value = next
}

function isVisibleFocusTarget(target: SVGElement, viewport: SVGSVGElement): boolean {
  if (!target.isConnected || target.getClientRects().length === 0) return false
  const targetBounds = target.getBoundingClientRect()
  const viewportBounds = viewport.getBoundingClientRect()
  return targetBounds.right > viewportBounds.left && targetBounds.left < viewportBounds.right
    && targetBounds.bottom > viewportBounds.top && targetBounds.top < viewportBounds.bottom
    && getComputedStyle(target).visibility !== 'hidden'
    && !target.closest('[inert], [aria-hidden="true"]')
}

/** Captures applied public display state without copying transient marks or animated route frames. */
function captureImageViewport(expectedDocument: PlayerClusterDocument): PlayerImageViewportSnapshot | null {
  const element = mapElement.value
  if (!props.active || props.document !== expectedDocument || !element?.isConnected
    || element.clientWidth <= 0 || element.clientHeight <= 0) return null
  const dimmedOwner = props.selectedSystemId && detailSystemIds.value.has(props.selectedSystemId)
    ? props.selectedSystemId
    : null
  return {
    camera: { ...camera.value },
    drawable: getSvgViewportRect(element),
    nameViewport: { ...nameViewport.value },
    svgPixelScale: svgPixelScale.value,
    detailSystemIds: [...detailSystemIds.value].sort(),
    dimmedObjects: dimmedOwner && props.dimmedObjectIds.size
      ? { systemId: dimmedOwner, ids: [...props.dimmedObjectIds].sort() }
      : null,
    selectedRouteId: props.selectedRouteId ?? null,
    selectedBranchTarget: props.selectedBranchId && branchSelection.value
      ? { branchId: props.selectedBranchId, target: branchSelection.value }
      : null,
    dimmedBranchObjects: [...props.dimmedBranchObjects].flatMap(([branchId, ids]) =>
      ids.size ? [{ branchId, ids: [...ids].sort() }] : []),
  }
}

defineExpose({ cancelCameraFlight, captureImageViewport, centerBranch, centerRoute: centerRouteForDocument, centerSystem: centerSystemForDocument, clearFrameHalo, describeRoute, fitPlayerMap, framePresentation, revealTarget })
</script>

<style scoped>
.player-frame-halo { fill: none; }
.player-continuous-map {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 14rem;
  flex-direction: column;
  gap: .25rem;
  overflow: hidden;
  border: 1px solid var(--line-soft);
  background: var(--map-bg);
}

.player-continuous-map-navigation {
  position: absolute;
  z-index: 2;
  bottom: 1rem;
  left: 50%;
  display: flex;
  width: max-content;
  max-width: calc(100% - 1rem);
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: .3rem .6rem;
  transform: translateX(-50%);
  border: 1px solid var(--line-soft);
  border-radius: .35rem;
  padding: .3rem;
  background: var(--panel-bg);
  box-shadow: 0 .35rem 1.2rem color-mix(in srgb, var(--map-bg) 45%, transparent);
}

.player-continuous-map-control-group {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: .25rem;
}

.player-continuous-map-navigation--inline {
  position: static;
  grid-area: 2 / 1;
  justify-self: center;
  transform: none;
  margin: .25rem;
}

.player-continuous-map-scene {
  display: block;
  width: 100%;
  min-height: 14rem;
  max-height: 56vh;
  overflow: hidden;
  border: 1px solid var(--line-soft);
  background: var(--map-bg);
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.player-continuous-map--workspace,
.player-continuous-map--workspace .player-continuous-map-scene {
  height: 100%;
  min-height: 0;
  max-height: none;
}

.player-continuous-map--inline {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
}

.player-continuous-map--inline .player-continuous-map-scene,
.player-continuous-map-overlay {
  grid-area: 1 / 1;
}

.player-continuous-map--inline .player-continuous-map-scene { height: 100%; }
.player-continuous-map-overlay { position: relative; min-height: 0; pointer-events: none; }

.player-continuous-map--workspace .player-continuous-map-scene {
  flex: 1;
  height: auto;
}

.player-continuous-map-scene:focus-visible {
  outline: 2px solid var(--focus, var(--accent-hover));
  outline-offset: 2px;
}

.player-continuous-map-scene--fixed { cursor: default; }
.player-continuous-map-scene [role='img'] { cursor: inherit; }

.player-continuous-system-envelope {
  fill: color-mix(in srgb, var(--map-orbit) 5%, transparent);
  stroke: color-mix(in srgb, var(--map-orbit) 48%, transparent);
  stroke-width: 1.25;
  stroke-dasharray: 5 5;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}

.player-continuous-system-envelope.is-detailed {
  fill: color-mix(in srgb, var(--map-selected) 5%, transparent);
  stroke: color-mix(in srgb, var(--map-selected) 70%, transparent);
  stroke-dasharray: none;
}
.player-continuous-system-detail { pointer-events: none; }
.player-continuous-system-detail.is-transitioning,
.player-continuous-system-detail.is-transitioning * { pointer-events: none !important; }

.player-continuous-system-orbits ellipse {
  fill: none;
  stroke: var(--map-orbit);
  stroke-width: 2;
  stroke-dasharray: 3 6;
  vector-effect: non-scaling-stroke;
}

.player-continuous-system-orbits ellipse.player-continuous-orbit--selected {
  stroke: var(--map-selected, var(--accent));
  stroke-width: 2.4;
}

.player-continuous-orbit-hit-target {
  fill: none;
  stroke: transparent;
  stroke-width: 16;
  pointer-events: stroke;
  cursor: pointer;
}

.player-continuous-orbit-hit-target:focus-visible {
  stroke: var(--focus, var(--accent-hover));
  stroke-opacity: .45;
}

.player-continuous-object { cursor: pointer; }
.player-continuous-object-hit-target { pointer-events: all; }
.player-continuous-object-unknown {
  fill: var(--map-bg);
  stroke: var(--text-muted);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
  pointer-events: all;
}
.player-continuous-object-glyph {
  fill: var(--text-secondary);
  font: calc(16px * var(--map-object-text-scale, 1)) Consolas, monospace;
  pointer-events: all;
}
.player-continuous-object-label {
  fill: var(--text-primary);
  font: calc(12px * var(--map-object-text-scale, 1)) Georgia, serif;
  pointer-events: all;
}
.player-continuous-object-text { pointer-events: none; }
.player-continuous-object--dimmed .player-continuous-object-glyph,
.player-continuous-object--dimmed .player-continuous-object-label,
.player-continuous-object--dimmed .player-continuous-object-unknown { opacity: .14; }
.player-continuous-object--selected .player-continuous-object-glyph,
.player-continuous-object--selected .player-continuous-object-label { fill: var(--map-selected); }

.player-continuous-object-marker-outline {
  fill: none;
  stroke: transparent;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}
.player-continuous-object--selected .player-continuous-object-marker-outline,
.player-continuous-object:focus-visible .player-continuous-object-marker-outline { stroke: var(--map-selected); }

.player-continuous-unoccupied-center { fill: var(--text-muted); }

.player-continuous-system-anchor { cursor: pointer; }
.player-continuous-system-unknown {
  fill: var(--map-bg);
  stroke: var(--text-muted);
  stroke-width: 3;
  vector-effect: non-scaling-stroke;
}
.player-continuous-system-known,
.player-continuous-system-revealed {
  fill: var(--map-card);
  stroke: var(--map-installation);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}
.player-continuous-system-known { stroke: var(--map-label-border); }
.player-continuous-system-core { fill: var(--map-installation); }
.player-continuous-system-anchor.is-selected .player-continuous-system-known,
.player-continuous-system-anchor.is-selected .player-continuous-system-revealed,
.player-continuous-system-anchor.is-selected .player-continuous-system-unknown {
  stroke: var(--map-selected);
  stroke-width: 3;
}

.player-continuous-name-target { cursor: pointer; }
.player-continuous-name-background {
  fill: var(--map-card);
  stroke: var(--map-label-border);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
}
.player-continuous-name { fill: var(--text-primary); font: 600 18px Georgia, serif; }
.player-continuous-name-leader { stroke: var(--map-label-border); stroke-width: 1; vector-effect: non-scaling-stroke; }
.player-continuous-name-target.is-selected .player-continuous-name-background,
.player-continuous-name-target:focus-visible .player-continuous-name-background { stroke: var(--map-selected); stroke-width: 2.5; }
.player-continuous-name-target:focus-visible { outline: none; }

.player-continuous-route-destinations { pointer-events: none; }
.player-continuous-destination-caption {
  fill: var(--text-secondary);
  font: 11px Georgia, serif;
  paint-order: stroke;
  stroke: var(--map-bg);
  stroke-width: 4px;
}
.player-continuous-destination-hit,
.player-continuous-route-destinations .cluster-exit-mark {
  pointer-events: all;
  cursor: pointer;
  vector-effect: non-scaling-stroke;
}
.player-continuous-route-destinations .is-selected .cluster-exit-mark {
  stroke: var(--map-selected);
  stroke-width: 3;
}

</style>
