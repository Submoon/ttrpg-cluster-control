<template>
  <g>
    <g v-for="{ branchId, geometry } in layers" :key="branchId" :data-player-branch-id="branchId">
      <ellipse
        v-for="orbit in geometry.orbits.filter(orbit => showDetail || isSelected(branchId, 'orbit', orbit.id))"
        :key="orbit.id"
        class="player-branch-orbit"
        v-bind="projectMapEllipse(orbit.center, orbit.radii, orbit.rotation, props.camera)"
        :aria-label="entityLabel(orbitLabel(geometry, orbit.hostId))"
        :aria-pressed="props.readOnly ? undefined : isSelected(branchId, 'orbit', orbit.id)"
        :role="props.readOnly ? 'img' : 'button'"
        :tabindex="props.readOnly ? undefined : 0"
        @click.stop="inspect(branchId, { kind: 'orbit', id: orbit.id })"
        @keydown.enter.stop.prevent="inspect(branchId, { kind: 'orbit', id: orbit.id })"
        @keydown.space.stop.prevent="inspect(branchId, { kind: 'orbit', id: orbit.id })"
      />
      <g
        v-for="{ object, point } in geometry.objects.filter(({ object }) =>
          object.placement.kind === 'branch-root' || showDetail || isSelected(branchId, 'object', object.id))"
        :key="object.id"
        class="player-branch-marker"
        :class="{ 'player-branch-marker--dimmed': props.dimmedObjects.get(branchId)?.has(object.id) }"
        :transform="markerTransform(point)"
        :aria-label="entityLabel(object.label)"
        :aria-description="isReviewAddition(branchId, object.id) ? 'Newly visible or revealed in this comparison.' : undefined"
        :aria-pressed="props.readOnly ? undefined : isSelected(branchId, 'object', object.id)"
        :role="props.readOnly ? 'img' : 'button'"
        :tabindex="props.readOnly ? undefined : 0"
        @click.stop="inspect(branchId, { kind: 'object', id: object.id })"
        @keydown.enter.stop.prevent="inspect(branchId, { kind: 'object', id: object.id })"
        @keydown.space.stop.prevent="inspect(branchId, { kind: 'object', id: object.id })"
      >
        <title>{{ object.label }}</title>
        <circle class="player-branch-core" r="12" aria-hidden="true" />
        <text
          v-if="object.disclosure !== 'unknown'"
          :fill="object.markerColor ?? 'var(--map-text)'"
          text-anchor="middle"
          y="4"
          aria-hidden="true"
        >{{ playerObjectPresentation(object).glyph }}</text>
        <text
          v-if="props.captionOffsets.has(continuousMapObjectCaptionId(branchId, object.id))"
          class="player-branch-caption"
          :x="props.captionOffsets.get(continuousMapObjectCaptionId(branchId, object.id))!.x * props.svgPixelScale"
          :y="props.captionOffsets.get(continuousMapObjectCaptionId(branchId, object.id))!.y * props.svgPixelScale"
          text-anchor="middle"
          aria-hidden="true"
        >{{ object.label }}</text>
        <PlayerDiscoveryAdditionBadge v-if="isReviewAddition(branchId, object.id)" transform="translate(21 0)" />
      </g>
    </g>
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Point } from '../../domain/workspace'
import { continuousMapObjectCaptionId } from '../../utils/continuous-map-caption-layout'
import type { PlayerInspectionTarget } from '../../utils/player-inspection'
import { playerObjectPresentation } from '../../utils/player-object-presentation'
import type { projectPlayerRouteBranch } from '../../utils/player-route-branch-geometry'
import { routeBranchShowsDetail } from '../../utils/route-object-geometry'
import { projectMapEllipse, projectMapPoint, type MapViewport } from '../../utils/map-zoom'
import PlayerDiscoveryAdditionBadge from './PlayerDiscoveryAdditionBadge.vue'

const props = defineProps<{
  layers: readonly { branchId: string; geometry: NonNullable<ReturnType<typeof projectPlayerRouteBranch>> }[]
  captionOffsets: ReadonlyMap<string, Point>
  camera: MapViewport
  svgPixelScale: number
  readOnly?: boolean
  selectedBranchId?: string | null
  selection?: PlayerInspectionTarget | null
  dimmedObjects: ReadonlyMap<string, ReadonlySet<string>>
  reviewAddedObjects?: ReadonlyMap<string, ReadonlySet<string>>
}>()
const emit = defineEmits<{ inspect: [branchId: string, target: PlayerInspectionTarget] }>()
const showDetail = computed(() => routeBranchShowsDetail(props.camera.k, props.svgPixelScale))

function entityLabel(label: string): string {
  return props.readOnly ? label : `Inspect ${label}`
}

function inspect(branchId: string, target: PlayerInspectionTarget): void {
  if (!props.readOnly) emit('inspect', branchId, target)
}

function markerTransform(point: Point): string {
  const { x, y } = projectMapPoint(point, props.camera)
  return `translate(${x} ${y}) scale(${1 / props.svgPixelScale})`
}

function isSelected(branchId: string, kind: PlayerInspectionTarget['kind'], entityId: string): boolean {
  return props.selectedBranchId === branchId && props.selection?.kind === kind && props.selection.id === entityId
}

function isReviewAddition(branchId: string, objectId: string): boolean {
  return props.reviewAddedObjects?.get(branchId)?.has(objectId) ?? false
}

function orbitLabel(geometry: NonNullable<ReturnType<typeof projectPlayerRouteBranch>>, hostId: string | null): string {
  return `Orbit around ${geometry.objects.find(({ object }) => object.id === hostId)?.object.label ?? 'public object'}`
}
</script>

<style scoped>
.player-branch-marker { cursor: pointer; }
.player-branch-core {
  fill: var(--map-bg, var(--surface));
  stroke: var(--map-text);
  stroke-width: 1.5;
}
.player-branch-marker text { font-size: 14px; pointer-events: all; }
.player-branch-marker .player-branch-caption { fill: var(--map-text); font: 12px Georgia, serif; }
.player-branch-marker--dimmed { opacity: .4; }
.player-branch-orbit {
  fill: none;
  stroke: var(--map-route-line, var(--map-text));
  stroke-dasharray: 4 4;
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
  cursor: pointer;
}
.player-branch-marker:focus-visible .player-branch-core,
.player-branch-marker[aria-pressed="true"] .player-branch-core,
.player-branch-orbit:focus-visible,
.player-branch-orbit[aria-pressed="true"] {
  stroke: var(--map-selected, var(--map-text));
  stroke-width: 3;
}
</style>
