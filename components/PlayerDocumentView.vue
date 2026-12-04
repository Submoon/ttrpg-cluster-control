<template>
  <section
    ref="rootElement"
    class="player-document-view"
    :class="[
      props.workspacePresentation ? 'player-document-view--workspace' : 'player-document-view--embedded grid gap-3',
      { 'player-document-view--discovery-review': props.discoveryReview },
    ]"
    :aria-label="props.ariaLabel"
  >
    <MapEditorLayout
      v-if="props.workspacePresentation"
      :mode="selectedSystem ? 'system' : 'cluster'"
      hierarchy-label="Player hierarchy"
      inspector-label="Player details"
      :hierarchy-visible="hierarchyVisible"
      :inspector-visible="inspectorVisible"
      :entity-inspector-active="false"
      :compact-modal-open="compactModalOpen"
      :compact-panel="compactPanel"
      :overlay-open="searchOpen || filesOpen || typeFilterOpen"
      :is-compact-viewport="isCompactViewport"
      @close-panel="closePanel"
    >
      <template #header>
        <WorkspaceHeader :workspace="null" :public-title="props.document.title" public-eyebrow="PLAYER MAP">
          <template #player-actions><slot name="workspace-actions" /></template>
        </WorkspaceHeader>
      </template>
      <template #map>
        <section class="player-workspace-map-region" aria-label="Player map">
          <PlayerContinuousMap
            ref="systemMapHandle"
            :document="props.document"
            :selected-system-id="selectedSystemId"
            :selected-route-id="selectedRouteId"
            :selected-branch-id="selectedBranchId"
            :dimmed-branch-objects="dimmedBranchObjects"
            :selected-object-id="selectedObjectId"
            :selected-orbit-id="selectedOrbitId"
            :search-locator-object-id="searchLocatorObjectId"
            :dimmed-object-ids="dimmedObjectIds"
            :get-usable-client-rect="usableRectReader"
            :active="isActive"
            :orbital-playback-enabled="!props.discoveryReview"
            workspace-presentation
            @select-system="selectPublicSystem"
            @inspect-object="inspectContinuousObject"
            @inspect-orbit="inspectContinuousOrbit"
            @inspect-route="inspectContinuousRoute"
            @inspect-branch="inspectBranch"
            @map-interaction="handlePlayerMapInteraction"
          />
        </section>
      </template>
      <template #map-chrome>
        <UDashboardToolbar class="player-workspace-toolbar" role="toolbar" aria-label="Player map navigation" data-player-map-obstruction>
          <div class="player-workspace-map-context">
            <UButton
              v-if="selectedSystemMarker || selectedRoute || selectedBranch"
              class="player-workspace-clear-selection"
              color="neutral"
              variant="outline"
              size="sm"
              aria-label="Clear inspection"
              title="Clear inspection"
              @click="clearInspectionFromToolbar"
            >
              <UIcon name="i-lucide-x" aria-hidden="true" />
            </UButton>
            <div class="player-workspace-map-caption">
              <span class="section-kicker">{{ selectedSystemMarker ? 'ZONE INSPECTION' : 'PLAYER MAP' }}</span>
              <h2>{{ selectedSystemMarker?.label ?? 'Jump Cluster' }}</h2>
            </div>
          </div>
          <div class="player-workspace-actions">
            <PlayerMapTools
              ref="mapTools"
              v-model:search-open="searchOpen"
              v-model:search-query="searchQuery"
              v-model:files-open="filesOpen"
              v-model:type-filter-open="typeFilterOpen"
              v-model:selected-types="selectedTypeFilters"
              v-model:field-conditions="selectedFieldConditions"
              :search-results="searchResults"
              :reveal-search-target="revealSearchTarget"
              :can-open-search-shortcut="canOpenSearchShortcut"
              :get-shortcut-owning-dialog="getShortcutOwningDialog"
              :hide-image-exports="props.hideImageExports"
              file-scope="player map"
              scoped-images
              :can-export-system-image="selectedSystem !== null"
              :export-error="playerExportError"
              :show-type-filters="selectedSystem !== null"
              :type-filter-options="typeFilterOptions"
              :field-filter-options="fieldFilterOptions"
              :compact="isCompactViewport"
              @export-image="downloadPlayerImage"
            >
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                aria-controls="workspace-hierarchy-panel"
                :aria-expanded="isPanelOpen('hierarchy')"
                @click="togglePanel('hierarchy')"
              >Hierarchy</UButton>
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                aria-controls="workspace-inspector-panel"
                :aria-expanded="isPanelOpen('inspector')"
                @click="togglePanel('inspector')"
              >Inspect</UButton>
            </PlayerMapTools>
          </div>
        </UDashboardToolbar>
      </template>
      <template #compact-recovery>
        <div class="player-workspace-compact-recovery" aria-label="Player panel navigation">
          <UButton color="neutral" variant="outline" size="sm" :aria-expanded="isPanelOpen('hierarchy')" @click="showCompactPanel('hierarchy')">Hierarchy</UButton>
          <UButton color="neutral" variant="outline" size="sm" :aria-expanded="isPanelOpen('inspector')" @click="showCompactPanel('inspector')">Inspect</UButton>
          <UButton color="neutral" variant="outline" size="sm" @click="closeActivePanel">Return to map</UButton>
        </div>
      </template>
      <template #hierarchy>
        <PlayerSystemHierarchy
          v-if="selectedSystem"
          :document="selectedSystem.map"
          :selected-object-id="selectedObjectId"
          :selected-orbit-id="selectedOrbitId"
          :dimmed-object-ids="dimmedObjectIds"
          workspace-presentation
          @inspect-object="inspectObject"
          @inspect-orbit="inspectOrbit"
        />
        <PlayerClusterHierarchy
          v-else
          :document="props.document"
          :selected-system-id="selectedSystemId"
          :selected-branch-id="selectedBranchId"
          :branch-selection="selectedTarget"
          :dimmed-branch-objects="dimmedBranchObjects"
          @open-system="selectPublicSystem"
          @inspect-branch="inspectBranch"
          @inspect-route="inspectContinuousRoute"
        />
      </template>
      <template #inspector>
        <div class="player-workspace-inspector">
          <PlayerJumpRouteInspector
            v-if="selectedRoute"
            :route="selectedRoute"
            @center="centerSelectedRoute"
          />
          <template v-else-if="selectedCatalogue">
            <header v-if="selectedSystem" class="player-workspace-inspector-heading">
              <span class="section-kicker">PLAYER-VISIBLE SYSTEM</span>
              <h2>{{ selectedSystem.label }}</h2>
            </header>
            <PlayerObjectInspector
              v-if="selectedTarget?.kind === 'object' || !selectedTarget"
              :document="selectedCatalogue"
              :object="selectedObject"
              workspace-presentation
              show-empty-prompt
              @inspect-object="inspectObject"
              @inspect-orbit="inspectOrbit"
            />
            <PlayerOrbitInspector
              v-else
              :document="selectedCatalogue"
              :orbit="selectedOrbit"
              workspace-presentation
              show-empty-prompt
              @inspect-object="inspectObject"
            />
            <section v-if="selectedBranchAssociation" aria-label="Public Jump Route association">
              <h3>Jump Route</h3>
              <p>{{ (selectedBranchAssociation.progression * 100).toLocaleString('en', { maximumFractionDigits: 2 }) }}% from the public origin</p>
              <UButton
                color="neutral"
                variant="link"
                @click="inspectContinuousRoute(selectedBranchAssociation.routeId)"
              >Inspect Jump Route</UButton>
            </section>
          </template>
          <section v-else-if="selectedSystemMarker" class="player-workspace-inspector-empty" aria-label="Published Zone marker details">
            <span class="section-kicker">PLAYER-VISIBLE SYSTEM MARKER</span>
            <h2>{{ selectedSystemMarker.label }}</h2>
            <p v-if="selectedSystemMarker.disclosure === 'unknown'">No further Zone details are shared.</p>
            <p v-else>Only the presence and type of this Zone are shared.</p>
          </section>
          <section v-else class="player-workspace-inspector-empty" aria-label="Jump Cluster details">
            <p>Select a visible location to inspect its shared details.</p>
          </section>
        </div>
      </template>
    </MapEditorLayout>

    <template v-else>
      <header class="player-embedded-heading">
        <component :is="headingTag" class="mb-1 mt-2 break-words text-2xl">
          {{ props.document.title }}
        </component>
      </header>

      <UDashboardToolbar as="nav" class="player-embedded-toolbar" role="toolbar" aria-label="Player map navigation" data-player-map-obstruction>
        <div class="player-workspace-map-context">
          <UButton
            v-if="selectedSystemMarker || selectedRoute || selectedBranch"
            class="player-workspace-clear-selection"
            color="neutral"
            variant="outline"
            size="sm"
            aria-label="Clear inspection"
            title="Clear inspection"
            @click="clearInspectionFromToolbar"
          >
            <UIcon name="i-lucide-x" aria-hidden="true" />
          </UButton>
          <div class="player-workspace-map-caption">
            <span class="section-kicker">{{ !props.discoveryReview && selectedSystemMarker ? 'ZONE INSPECTION' : 'PLAYER MAP' }}</span>
            <h2>{{ props.discoveryReview ? 'Jump Cluster' : selectedSystemMarker?.label ?? 'Jump Cluster' }}</h2>
          </div>
        </div>
        <div class="player-workspace-actions">
          <PlayerMapTools
            ref="mapTools"
            v-model:search-open="searchOpen"
            v-model:search-query="searchQuery"
            v-model:files-open="filesOpen"
            v-model:type-filter-open="typeFilterOpen"
            v-model:selected-types="selectedTypeFilters"
            v-model:field-conditions="selectedFieldConditions"
            :search-results="searchResults"
            :reveal-search-target="revealSearchTarget"
            :can-open-search-shortcut="canOpenSearchShortcut"
            :get-shortcut-owning-dialog="getShortcutOwningDialog"
            :hide-image-exports="props.hideImageExports"
            file-scope="player map"
            scoped-images
            :can-export-system-image="selectedSystem !== null"
            :export-error="playerExportError"
            :show-type-filters="selectedSystem !== null"
            :type-filter-options="typeFilterOptions"
            :field-filter-options="fieldFilterOptions"
            :compact="isCompactViewport"
            embedded
            @export-image="downloadPlayerImage"
          >
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              :aria-expanded="isPanelOpen('hierarchy')"
              @click="togglePanel('hierarchy')"
            >Hierarchy</UButton>
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              :aria-expanded="isPanelOpen('inspector')"
              @click="togglePanel('inspector')"
            >Inspect</UButton>
          </PlayerMapTools>
        </div>
      </UDashboardToolbar>

      <div class="player-inline-map-layout" :class="{ 'player-inline-map-layout--wide': props.discoveryReview && !hierarchyVisible && !inspectorVisible }">
        <div class="player-inline-map-board">
          <PlayerContinuousMap
            ref="systemMapHandle"
            :document="props.document"
            :selected-system-id="selectedSystemId"
            :selected-route-id="selectedRouteId"
            :selected-branch-id="selectedBranchId"
            :dimmed-branch-objects="dimmedBranchObjects"
            :selected-object-id="selectedObjectId"
            :selected-orbit-id="selectedOrbitId"
            :search-locator-object-id="searchLocatorObjectId"
            :dimmed-object-ids="dimmedObjectIds"
            :get-usable-client-rect="usableRectReader"
            :active="isActive"
            :orbital-playback-enabled="!props.discoveryReview"
            :preserve-viewport-on-document-change="props.discoveryReview"
            :hide-revealed-zone-markers="props.discoveryReview"
            :review-highlights="props.reviewHighlights"
            :class="{ 'player-review-canvas': props.discoveryReview }"
            @select-system="selectPublicSystem"
            @inspect-object="inspectContinuousObject"
            @inspect-orbit="inspectContinuousOrbit"
            @inspect-route="inspectContinuousRoute"
            @inspect-branch="inspectBranch"
            @map-interaction="handlePlayerMapInteraction"
          />
        </div>
        <aside v-if="!props.discoveryReview || hierarchyVisible || inspectorVisible" class="player-inline-panels" aria-label="Player consultation panels">
          <section v-show="hierarchyVisible" class="player-inline-panel" aria-label="Player hierarchy">
            <PlayerSystemHierarchy
              v-if="selectedSystem"
              :document="selectedSystem.map"
              :selected-object-id="selectedObjectId"
              :selected-orbit-id="selectedOrbitId"
              :dimmed-object-ids="dimmedObjectIds"
              @inspect-object="inspectObject"
              @inspect-orbit="inspectOrbit"
            />
            <PlayerClusterHierarchy
              v-else
              :document="props.document"
              :selected-system-id="selectedSystemId"
              :selected-branch-id="selectedBranchId"
              :branch-selection="selectedTarget"
              :dimmed-branch-objects="dimmedBranchObjects"
              @open-system="selectPublicSystem"
              @inspect-branch="inspectBranch"
              @inspect-route="inspectContinuousRoute"
            />
          </section>
          <section v-show="inspectorVisible" class="player-inline-panel" aria-label="Player details">
            <PlayerJumpRouteInspector
              v-if="selectedRoute"
              :route="selectedRoute"
              @center="centerSelectedRoute"
            />
            <template v-else-if="selectedCatalogue">
              <header v-if="selectedSystem" class="player-workspace-inspector-heading">
                <span class="section-kicker">PLAYER-VISIBLE SYSTEM</span>
                <h2>{{ selectedSystem.label }}</h2>
              </header>
              <PlayerObjectInspector
                v-if="selectedTarget?.kind === 'object' || !selectedTarget"
                :document="selectedCatalogue"
                :object="selectedObject"
                workspace-presentation
                show-empty-prompt
                @inspect-object="inspectObject"
                @inspect-orbit="inspectOrbit"
              />
              <PlayerOrbitInspector
                v-else
                :document="selectedCatalogue"
                :orbit="selectedOrbit"
                workspace-presentation
                show-empty-prompt
                @inspect-object="inspectObject"
              />
              <section v-if="selectedBranchAssociation" aria-label="Public Jump Route association">
                <h3>Jump Route</h3>
                <p>{{ (selectedBranchAssociation.progression * 100).toLocaleString('en', { maximumFractionDigits: 2 }) }}% from the public origin</p>
                <UButton
                  color="neutral"
                  variant="link"
                  @click="inspectContinuousRoute(selectedBranchAssociation.routeId)"
                >Inspect Jump Route</UButton>
              </section>
            </template>
            <template v-else-if="selectedSystemMarker">
              <span class="section-kicker">PLAYER-VISIBLE SYSTEM MARKER</span>
              <h2>{{ selectedSystemMarker.label }}</h2>
              <p v-if="selectedSystemMarker.disclosure === 'unknown'">No further Zone details are shared.</p>
              <p v-else>Only the presence and type of this Zone are shared.</p>
            </template>
            <template v-else>
              <p>Select a visible location to inspect its shared details.</p>
            </template>
          </section>
        </aside>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/** Shared read-only player navigation over an allowlisted Cluster document. */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { usePlayerFileExports } from '../composables/usePlayerFileExports'
import type { PlayerClusterDocument, PlayerObjectMarker, PlayerOrbit, PlayerSystemDocument, PlayerSystemMarker } from '../domain/workspace'
import type { ClientRectBounds } from '../utils/map-usable-area'
import { largestUnobstructedClientRect } from '../utils/map-usable-area'
import type { PlayerInspectionTarget, PlayerUsableRectReader } from '../utils/player-inspection'
import type { FieldCondition } from '../utils/field-filter-matching'
import { searchPlayerDocument, type PlayerSearchTarget } from '../utils/player-search'
import { playerObjectMatchesTypeFilters, playerTypeFilterOptions } from '../utils/player-type-filters'
import { playerFieldFilterOptions, playerObjectMatchesFieldFilters } from '../utils/player-field-filters'
import PlayerContinuousMap from './PlayerContinuousMap.vue'
import PlayerClusterHierarchy from './PlayerClusterHierarchy.vue'
import PlayerSystemHierarchy from './PlayerSystemHierarchy.vue'
import PlayerObjectInspector from './PlayerObjectInspector.vue'
import PlayerOrbitInspector from './PlayerOrbitInspector.vue'
import MapEditorLayout from './MapEditorLayout.vue'
import PlayerMapTools from './PlayerMapTools.vue'
import type { PlayerReviewMapTarget } from '../domain/player-projection-comparison'
import type { PlayerReviewHighlights } from '../utils/player-review-highlights'
import PlayerJumpRouteInspector from './inspector/PlayerJumpRouteInspector.vue'
import WorkspaceHeader from './WorkspaceHeader.vue'
import { projectPlayerContinuousMap } from '../utils/player-continuous-map-projection'
import { projectPlayerContinuousRouteEndpoints, type PlayerContinuousRouteDescriptor } from '../utils/player-continuous-route-projection'
import type { ContinuousPlayerImageScope, PlayerImageViewportSnapshot } from '../utils/continuous-player-image-export'
import type { MapImageScope } from '../utils/map-image-scope'

const props = withDefaults(defineProps<{
  document: PlayerClusterDocument
  active?: boolean
  ariaLabel?: string
  headingLevel?: 'h1' | 'h2'
  hideImageExports?: boolean
  workspacePresentation?: boolean
  discoveryReview?: boolean
  reviewHighlights?: PlayerReviewHighlights
}>(), {
  active: true,
  ariaLabel: 'Player document view',
  headingLevel: 'h1',
  workspacePresentation: false,
})

type RevealedSystem = Extract<PlayerSystemMarker, { disclosure: 'revealed' }>
type FocusTarget = HTMLElement | SVGElement
const PUBLIC_LAYOUT_OBSTRUCTION_SELECTOR = '[data-map-obstruction], [data-player-map-obstruction]'
const PUBLIC_LAYOUT_VISIBILITY_ATTRIBUTES = new Set(['class', 'style', 'hidden', 'inert', 'aria-hidden'])
interface PlayerMapHandle {
  revealTarget(target: PlayerInspectionTarget, expectedDocument: PlayerSystemDocument): boolean
  captureImageViewport(expectedDocument: PlayerClusterDocument): PlayerImageViewportSnapshot | null
  fitPlayerMap(): boolean
  centerSystem(systemId: string, expectedClusterDocument: PlayerClusterDocument): boolean
  centerBranch(branchId: string, expectedClusterDocument: PlayerClusterDocument, target?: PlayerInspectionTarget): boolean
  centerRoute(routeId: string, expectedClusterDocument: PlayerClusterDocument): boolean
}
interface PendingReveal {
  clusterDocument: PlayerClusterDocument
  system: RevealedSystem
  systemDocument: PlayerSystemDocument
  map: PlayerMapHandle | null
  target: PlayerInspectionTarget
  request: number
  fromSearch: boolean
}
interface SearchLocator {
  clusterDocument: PlayerClusterDocument
  system: RevealedSystem
  systemDocument: PlayerSystemDocument
  map: PlayerMapHandle
  objectId: string
  request: number
}

const rootElement = ref<HTMLElement | null>(null)
const mapTools = ref<InstanceType<typeof PlayerMapTools> | null>(null)
const searchOpen = ref(false)
const searchQuery = ref('')
const filesOpen = ref(false)
const typeFilterOpen = ref(false)
const selectedTypeFilters = ref<string[]>([])
const selectedFieldConditions = ref<FieldCondition[]>([])
const selectedSystemId = ref<string | null>(null)
const selectedTarget = shallowRef<PlayerInspectionTarget | null>(null)
const selectedRouteId = ref<string | null>(null)
const selectedBranchId = ref<string | null>(null)
const selectedRouteDocument = shallowRef<PlayerClusterDocument | null>(null)
const systemMapHandle = ref<PlayerMapHandle | null>(null)
const isCompactViewport = ref(false)
const compactPanel = ref<'hierarchy' | 'inspector' | null>(null)
const desktopHierarchyVisible = ref(!props.discoveryReview)
const desktopInspectorVisible = ref(!props.discoveryReview)
const mapReaderEpoch = ref(0)
const pendingReveal = shallowRef<PendingReveal | null>(null)
const searchLocator = shallowRef<SearchLocator | null>(null)
const headingTag = computed(() => props.headingLevel)
const isActive = computed(() => props.active)
const selectedSystem = computed<RevealedSystem | null>(() =>
  props.document.systems.find(isSelectedRevealedSystem) ?? null,
)
const selectedBranch = computed(() => props.document.routeBranches.find(branch => branch.id === selectedBranchId.value) ?? null)
const selectedBranchAssociation = computed(() => {
  const anchor = selectedBranch.value?.anchor
  return anchor?.kind === 'route' ? anchor : null
})
const selectedCatalogue = computed(() => selectedBranch.value?.map ?? selectedSystem.value?.map ?? null)
const selectedSystemMarker = computed(() => props.document.systems.find(system => system.id === selectedSystemId.value) ?? null)
const selectedRoute = computed<PlayerContinuousRouteDescriptor | null>(() => {
  const routeId = selectedRouteId.value
  if (!routeId || selectedRouteDocument.value !== props.document || selectedSystemId.value !== null) return null
  const projection = projectPlayerContinuousMap(props.document)
  return projectPlayerContinuousRouteEndpoints(props.document, projection.systems, new Set())
    .find(route => route.id === routeId) ?? null
})
const searchResults = computed(() => searchPlayerDocument(props.document, searchQuery.value))
const typeFilterOptions = computed(() => playerTypeFilterOptions(props.document))
const fieldFilterOptions = computed(() => playerFieldFilterOptions(props.document))
function matchesMapFilters(object: PlayerObjectMarker): boolean {
  return playerObjectMatchesTypeFilters(object, selectedTypeFilters.value)
    && playerObjectMatchesFieldFilters(object, selectedFieldConditions.value)
}
const dimmedObjectIds = computed<ReadonlySet<string>>(() => new Set((selectedSystem.value?.map.objects ?? [])
  .filter(object => !matchesMapFilters(object))
  .map(object => object.id)))
const dimmedBranchObjects = computed(() => new Map(props.document.routeBranches.map(branch => [
  branch.id,
  new Set(branch.map.objects.filter(object => !matchesMapFilters(object)).map(object => object.id)),
])))
const { playerExportError, downloadPlayerImage } = usePlayerFileExports({
  prepare: async () => null,
  prepareImage: prepareScopedPlayerImage,
})
const selectedObjectId = computed(() => selectedTarget.value?.kind === 'object' ? selectedTarget.value.id : null)
const selectedOrbitId = computed(() => selectedTarget.value?.kind === 'orbit' ? selectedTarget.value.id : null)
const searchLocatorObjectId = computed(() => {
  const locator = searchLocator.value
  const system = selectedSystem.value
  const target = selectedTarget.value
  if (!locator || locator.request !== requestNonce || locator.clusterDocument !== props.document || locator.system !== system
    || locator.systemDocument !== system?.map || target?.kind !== 'object'
    || locator.map !== systemMapHandle.value || target.id !== locator.objectId) return null
  const object = system.map.objects.find(candidate => candidate.id === locator.objectId)
  return object && dimmedObjectIds.value.has(object.id)
    ? object.id
    : null
})
const selectedObject = computed<PlayerObjectMarker | null>(() => selectedObjectId.value
  ? selectedCatalogue.value?.objects.find(object => object.id === selectedObjectId.value) ?? null
  : null)
const selectedOrbit = computed<PlayerOrbit | null>(() => selectedOrbitId.value
  ? selectedCatalogue.value?.orbits.find(orbit => orbit.id === selectedOrbitId.value) ?? null
  : null)
const compactModalOpen = computed(() => props.workspacePresentation
  && isCompactViewport.value && compactPanel.value !== null)
const hierarchyVisible = computed(() => isPanelOpen('hierarchy'))
const inspectorVisible = computed(() => isPanelOpen('inspector'))
const usableRectReader = computed<PlayerUsableRectReader>(() => {
  const epoch = mapReaderEpoch.value
  const document = props.document
  const active = isActive.value
  const compactMapBlocked = props.workspacePresentation && isCompactViewport.value && compactPanel.value !== null
  return (mapClientRect) => {
    if (epoch !== mapReaderEpoch.value || document !== props.document || !active || compactMapBlocked) return null
    const root = rootElement.value
    if (!root || !root.isConnected || root.getClientRects().length === 0) return null
    const obstructions = Array.from(root.querySelectorAll<HTMLElement>(
      '[data-map-obstruction], [data-player-map-obstruction]',
    ))
      .filter(isVisibleObstruction)
      .map(toClientRectBounds)
    return largestUnobstructedClientRect(mapClientRect, obstructions) ?? null
  }
})

let compactMedia: MediaQueryList | null = null
let layoutResizeObserver: ResizeObserver | null = null
let layoutMutationObserver: MutationObserver | null = null
const observedLayoutObstructions = new Set<HTMLElement>()
let requestNonce = 0
let searchOpening = 0
let mapVisit = 0
let lastRevealAttempt = ''
let isDisposed = false

onMounted(() => {
  compactMedia = window.matchMedia('(max-width: 760px), (max-height: 600px)')
  updateCompactViewport()
  compactMedia.addEventListener('change', updateCompactViewport)
  observePublicLayout()
})

onBeforeUnmount(() => {
  isDisposed = true
  invalidatePendingReveal()
  compactMedia?.removeEventListener('change', updateCompactViewport)
  layoutResizeObserver?.disconnect()
  observedLayoutObstructions.clear()
  layoutMutationObserver?.disconnect()
})

watch(() => props.active, (active) => {
  mapReaderEpoch.value += 1
  if (!active) resetDocumentView()
}, { flush: 'sync' })
watch(() => props.document, () => {
  mapReaderEpoch.value += 1
  resetDocumentView()
}, { flush: 'sync' })
watch([() => props.document, () => props.active, selectedSystemId], () => {
  mapVisit += 1
  filesOpen.value = false
  typeFilterOpen.value = false
  playerExportError.value = ''
}, { flush: 'sync' })
watch(searchOpen, open => {
  if (!open) return
  searchOpening += 1
  filesOpen.value = false
  typeFilterOpen.value = false
}, { flush: 'sync' })
watch(() => compactModalOpen.value, () => {
  mapReaderEpoch.value += 1
  if (compactModalOpen.value) filesOpen.value = false
  else void retryPendingReveal()
}, { flush: 'post' })
watch(() => [hierarchyVisible.value, inspectorVisible.value] as const, () => {
  mapReaderEpoch.value += 1
  void retryPendingReveal()
}, { flush: 'post' })
watch(selectedSystem, system => {
  if (!system) return
  if (selectedObjectId.value && !system.map.objects.some(object => object.id === selectedObjectId.value)) {
    searchLocator.value = null
    selectedTarget.value = null
  } else if (selectedOrbitId.value && !system.map.orbits.some(orbit => orbit.id === selectedOrbitId.value)) {
    searchLocator.value = null
    selectedTarget.value = null
  }
})
watch([selectedTypeFilters, selectedFieldConditions], () => {
  if (searchLocator.value && searchLocatorObjectId.value === null) searchLocator.value = null
}, { deep: true, flush: 'sync' })

function updateCompactViewport(): void {
  isCompactViewport.value = compactMedia?.matches ?? false
  if (!isCompactViewport.value) compactPanel.value = null
  mapReaderEpoch.value += 1
  if (!compactModalOpen.value) void retryPendingReveal()
}

function observePublicLayout(): void {
  const root = rootElement.value
  if (!root || typeof ResizeObserver === 'undefined' || typeof MutationObserver === 'undefined') return
  layoutResizeObserver = new ResizeObserver(publicLayoutChanged)
  layoutResizeObserver.observe(root)
  refreshObservedLayoutObstructions(root)
  layoutMutationObserver = new MutationObserver((records) => {
    // The map owns its SVG paint. Panel and wrapper changes still invalidate the usable area.
    const map = root.querySelector<SVGSVGElement>('svg.player-continuous-map-scene')
    if (!records.some(record => affectsPublicLayout(record, root, map))) return
    refreshObservedLayoutObstructions(root)
    publicLayoutChanged()
  })
  layoutMutationObserver.observe(root, {
    attributes: true,
    attributeFilter: [
      ...PUBLIC_LAYOUT_VISIBILITY_ATTRIBUTES,
      'data-map-obstruction',
      'data-player-map-obstruction',
    ],
    childList: true,
    subtree: true,
  })
}

function refreshObservedLayoutObstructions(root: HTMLElement): void {
  const current = new Set(root.querySelectorAll<HTMLElement>(PUBLIC_LAYOUT_OBSTRUCTION_SELECTOR))
  if (root.matches(PUBLIC_LAYOUT_OBSTRUCTION_SELECTOR)) current.add(root)
  for (const obstruction of observedLayoutObstructions) {
    if (current.has(obstruction)) continue
    layoutResizeObserver?.unobserve(obstruction)
    observedLayoutObstructions.delete(obstruction)
  }
  for (const obstruction of current) {
    if (observedLayoutObstructions.has(obstruction)) continue
    layoutResizeObserver?.observe(obstruction)
    observedLayoutObstructions.add(obstruction)
  }
}

function affectsPublicLayout(record: MutationRecord, root: HTMLElement, map: SVGSVGElement | null): boolean {
  if (map?.contains(record.target)) return false
  const target = record.target instanceof Element ? record.target : record.target.parentElement
  if (record.type === 'attributes') {
    if (record.attributeName === 'data-map-obstruction' || record.attributeName === 'data-player-map-obstruction') {
      return true
    }
    return !!target && PUBLIC_LAYOUT_VISIBILITY_ATTRIBUTES.has(record.attributeName ?? '')
      && isLayoutObstructionOrAncestor(target, root)
  }
  if (record.type !== 'childList') return false
  if ([...record.addedNodes, ...record.removedNodes].some(containsLayoutObstruction)) return true
  return !!target && isLayoutObstructionOrAncestor(target, root)
}

function isLayoutObstructionOrAncestor(target: Element, root: HTMLElement): boolean {
  if (target.matches(PUBLIC_LAYOUT_OBSTRUCTION_SELECTOR)) return true
  for (const obstruction of observedLayoutObstructions) {
    if (root.contains(obstruction) && target.contains(obstruction)) return true
  }
  return false
}

function containsLayoutObstruction(node: Node): boolean {
  if (!(node instanceof Element)) return false
  return node.matches(PUBLIC_LAYOUT_OBSTRUCTION_SELECTOR)
    || node.querySelector(PUBLIC_LAYOUT_OBSTRUCTION_SELECTOR) !== null
}

function publicLayoutChanged(): void {
  mapReaderEpoch.value += 1
  void retryPendingReveal()
}

function isSelectedRevealedSystem(system: PlayerSystemMarker): system is RevealedSystem {
  return system.disclosure === 'revealed' && system.id === selectedSystemId.value
}

function isVisible(element: FocusTarget): boolean {
  return element.isConnected
    && !element.matches(':disabled')
    && element.getClientRects().length > 0
    && getComputedStyle(element).visibility !== 'hidden'
    && !element.closest('[inert], [aria-hidden="true"]')
}

function isVisibleObstruction(element: HTMLElement): boolean {
  return element.isConnected
    && element.getClientRects().length > 0
    && getComputedStyle(element).visibility !== 'hidden'
    && !element.closest('[inert], [aria-hidden="true"]')
}

function toClientRectBounds(element: HTMLElement): ClientRectBounds {
  const bounds = element.getBoundingClientRect()
  return { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom }
}

function resetDocumentView(): void {
  searchOpen.value = false
  searchQuery.value = ''
  typeFilterOpen.value = false
  selectedTypeFilters.value = []
  selectedFieldConditions.value = []
  invalidatePendingReveal()
  searchLocator.value = null
  selectedSystemId.value = null
  selectedTarget.value = null
  clearSelectedRoute()
  selectedBranchId.value = null
}

function getShortcutOwningDialog(): HTMLElement | null {
  return rootElement.value?.closest<HTMLElement>('.player-view-preview-content[role="dialog"]') ?? null
}

function canOpenSearchShortcut(): boolean {
  const root = rootElement.value
  return isActive.value && !compactModalOpen.value
    && (searchOpen.value || (root !== null && isVisible(root)))
}

async function revealSearchTarget(target: PlayerSearchTarget): Promise<
  { status: 'revealed' } | { status: 'rejected'; reason: 'stale' | 'unavailable' }
> {
  const source = props.document
  const opening = searchOpening
  const tools = mapTools.value
  let navigationRequest = requestNonce
  const ownsSearch = () => !isDisposed && isActive.value && props.document === source
    && searchOpening === opening && mapTools.value === tools && navigationRequest === requestNonce
  const stale = { status: 'rejected', reason: 'stale' } as const
  const unavailable = { status: 'rejected', reason: 'unavailable' } as const
  if (!tools || !searchOpen.value || target.document !== source || !ownsSearch()) return stale

  const destination = 'systemId' in target ? source.systems.find(system => system.id === target.systemId) : null
  if ('systemId' in target && destination?.disclosure !== 'revealed') return unavailable
  if (target.kind === 'branch-object' && !source.routeBranches.find(branch => branch.id === target.branchId)
    ?.map.objects.some(object => object.id === target.objectId)) return unavailable
  if (target.kind === 'object' && destination?.disclosure === 'revealed'
    && !destination.map.objects.some(object => object.id === target.objectId)) return unavailable

  searchOpen.value = false
  await nextTick()
  await tools.whenSearchClosingFocusSettled()
  if (!ownsSearch() || searchOpen.value) return stale

  if (target.kind === 'cluster') {
    clearInspection()
    navigationRequest = requestNonce
    await nextTick()
    if (!ownsSearch() || searchOpen.value) return stale
    systemMapHandle.value?.fitPlayerMap()
  } else if (target.kind === 'branch-object') {
    inspectBranch(target.branchId, { kind: 'object', id: target.objectId })
    navigationRequest = requestNonce
    if (!compactPanel.value) {
      await nextTick()
      if (!ownsSearch()) return stale
      systemMapHandle.value?.centerBranch(target.branchId, source)
    }
  } else {
    if (selectedSystemId.value !== target.systemId) {
      selectPublicSystem(target.systemId)
      navigationRequest = requestNonce
      await nextTick()
      if (!ownsSearch() || searchOpen.value || selectedSystem.value !== destination) return stale
    }
    if (target.kind === 'object') {
      const inspectionRequest = await inspectObjectFromSearch(target.objectId)
      if (inspectionRequest === null) return stale
      navigationRequest = inspectionRequest
      if (!ownsSearch() || searchOpen.value || selectedSystem.value !== destination) return stale
    } else {
      systemMapHandle.value?.centerSystem(target.systemId, source)
    }
  }
  focusCurrentMap()
  return { status: 'revealed' }
}

function focusCurrentMap(): void {
  const root = rootElement.value
  const map = root?.querySelector<SVGElement>('.player-continuous-map-scene')
  const target = map && isVisible(map) ? map : root?.querySelector<HTMLElement>('.workspace-map-search')
  if (target && isVisible(target)) target.focus({ preventScroll: true })
}

function prepareScopedPlayerImage(scope: MapImageScope) {
  const map = systemMapHandle.value
  if (isDisposed || !isActive.value || !map) return null
  const document = props.document
  const ownsMap = () => !isDisposed && isActive.value
    && props.document === document && systemMapHandle.value === map
  let image: ContinuousPlayerImageScope = { scope: 'cluster' }
  let isCurrent = ownsMap
  if (scope === 'system') {
    const selected = selectedSystem.value
    if (!selected) return null
    const visit = mapVisit
    image = { scope, systemId: selected.id }
    isCurrent = () => ownsMap() && mapVisit === visit
  } else if (scope === 'viewport') {
    const snapshot = map.captureImageViewport(document)
    if (!snapshot) return null
    const key = JSON.stringify(snapshot)
    image = { scope, snapshot }
    isCurrent = () => ownsMap() && JSON.stringify(map.captureImageViewport(document)) === key
  }
  return { document, image, isCurrent }
}

function selectPublicSystem(publicSystemId: string): void {
  const system = props.document.systems.find(candidate => candidate.id === publicSystemId)
  if (!system) return
  requestNonce += 1
  pendingReveal.value = null
  searchLocator.value = null
  clearSelectedRoute()
  selectedBranchId.value = null
  selectedSystemId.value = system.id
  selectedTarget.value = null
  if (props.workspacePresentation && isCompactViewport.value) compactPanel.value = null
}

/** Reveals a document-local target without handing source identifiers to the player map. */
async function locateReviewTarget(target: PlayerReviewMapTarget, document: PlayerClusterDocument): Promise<void> {
  if (!props.discoveryReview || !isActive.value || props.document !== document) return
  if (target.kind === 'zone') selectPublicSystem(target.id)
  else if (target.kind === 'route') inspectContinuousRoute(target.id)
  else {
    const branch = document.routeBranches.find(candidate => candidate.id === target.id)
    const firstObject = branch?.map.objects[0]
    const detail = target.detail ?? (firstObject ? { kind: 'object' as const, id: firstObject.id } : undefined)
    if (detail) inspectBranch(target.id, detail)
  }
  const request = requestNonce
  await nextTick()
  if (!isActive.value || props.document !== document || requestNonce !== request) return
  if (target.kind === 'zone' && target.detail) await inspectTarget(target.detail, true)
  else if (target.kind === 'zone') systemMapHandle.value?.centerSystem(target.id, document)
  else if (target.kind === 'route') systemMapHandle.value?.centerRoute(target.id, document)
  else systemMapHandle.value?.centerBranch(target.id, document, target.detail)
}

defineExpose({ locateReviewTarget })

function inspectContinuousObject(publicSystemId: string, publicObjectId: string): void {
  if (selectedSystemId.value !== publicSystemId) selectPublicSystem(publicSystemId)
  inspectObject(publicObjectId)
}

function inspectContinuousOrbit(publicSystemId: string, publicOrbitId: string): void {
  if (selectedSystemId.value !== publicSystemId) selectPublicSystem(publicSystemId)
  inspectOrbit(publicOrbitId)
}

function inspectContinuousRoute(publicRouteId: string): void {
  if (!isActive.value || !props.document.routes.some(route => route.id === publicRouteId)) return
  requestNonce += 1
  pendingReveal.value = null
  lastRevealAttempt = ''
  searchLocator.value = null
  selectedSystemId.value = null
  selectedTarget.value = null
  selectedBranchId.value = null
  selectedRouteDocument.value = props.document
  selectedRouteId.value = publicRouteId
  if (props.workspacePresentation && isCompactViewport.value) compactPanel.value = 'inspector'
  else if (!props.discoveryReview) desktopInspectorVisible.value = true
}

async function centerSelectedRoute(): Promise<void> {
  const source = props.document
  const routeId = selectedRouteId.value
  const map = systemMapHandle.value
  const request = requestNonce
  const isCurrent = () => !isDisposed && isActive.value
    && props.document === source && selectedRouteDocument.value === source
    && selectedRouteId.value === routeId && requestNonce === request
    && systemMapHandle.value === map && !!selectedRoute.value
  if (!routeId || !map || !isCurrent()) return

  if (props.workspacePresentation && isCompactViewport.value && compactPanel.value === 'inspector') {
    compactPanel.value = null
    await nextTick()
    await nextTick()
    await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()))
  }

  if (!isCurrent()) return
  if (map.centerRoute(routeId, source)) focusCurrentMap()
}

function clearSelectedRoute(): void {
  selectedRouteId.value = null
  selectedRouteDocument.value = null
}

function clearInspection(): void {
  invalidatePendingReveal()
  searchLocator.value = null
  clearSelectedRoute()
  selectedBranchId.value = null
  selectedSystemId.value = null
  selectedTarget.value = null
  if (props.workspacePresentation && isCompactViewport.value) compactPanel.value = null
}

async function clearInspectionFromToolbar(): Promise<void> {
  const document = props.document
  clearInspection()
  const request = requestNonce
  await nextTick()
  if (!isDisposed && isActive.value && props.document === document && request === requestNonce) focusCurrentMap()
}

function inspectBranch(branchId: string, target: PlayerInspectionTarget): void {
  const branch = props.document.routeBranches.find(branch => branch.id === branchId)
  if (!isActive.value || !branch || !targetExists(target, branch.map)) return
  invalidatePendingReveal()
  searchLocator.value = null
  clearSelectedRoute()
  selectedSystemId.value = null
  selectedBranchId.value = branchId
  selectedTarget.value = target
  if (props.workspacePresentation && isCompactViewport.value) compactPanel.value = 'inspector'
  else if (!props.discoveryReview) desktopInspectorVisible.value = true
}

function inspectObject(publicObjectId: string): void {
  const target = { kind: 'object', id: publicObjectId } as const
  if (selectedBranchId.value) inspectBranch(selectedBranchId.value, target)
  else void inspectTarget(target)
}

function inspectObjectFromSearch(publicObjectId: string): Promise<number | null> {
  return inspectTarget({ kind: 'object', id: publicObjectId }, true)
}

function inspectOrbit(publicOrbitId: string): void {
  const target = { kind: 'orbit', id: publicOrbitId } as const
  if (selectedBranchId.value) inspectBranch(selectedBranchId.value, target)
  else void inspectTarget(target)
}

async function inspectTarget(target: PlayerInspectionTarget, fromSearch = false): Promise<number | null> {
  const clusterDocument = props.document
  const system = selectedSystem.value
  if (!system || !targetExists(target, system.map)) return null
  const map = systemMapHandle.value
  const copiedTarget: PlayerInspectionTarget = target.kind === 'object'
    ? { kind: 'object', id: target.id }
    : { kind: 'orbit', id: target.id }
  const request = ++requestNonce
  searchLocator.value = null
  clearSelectedRoute()
  selectedBranchId.value = null
  const nextPending: PendingReveal = {
    clusterDocument,
    system,
    systemDocument: system.map,
    map,
    target: copiedTarget,
    request,
    fromSearch,
  }
  pendingReveal.value = nextPending
  lastRevealAttempt = ''
  selectedTarget.value = copiedTarget
  if (props.workspacePresentation && isCompactViewport.value) {
    compactPanel.value = 'inspector'
  } else if (!props.discoveryReview) {
    desktopInspectorVisible.value = true
  }
  if (!fromSearch) {
    pendingReveal.value = null
    lastRevealAttempt = ''
    return request
  }
  await attemptPendingReveal(nextPending)
  return request
}

function targetExists(target: PlayerInspectionTarget, systemDocument: PlayerSystemDocument): boolean {
  return target.kind === 'object'
    ? systemDocument.objects.some(object => object.id === target.id)
    : systemDocument.orbits.some(orbit => orbit.id === target.id)
}

function isCurrentNavigation(
  request: number,
  clusterDocument: PlayerClusterDocument,
  system: RevealedSystem,
): boolean {
  return !isDisposed
    && request === requestNonce
    && props.document === clusterDocument
    && selectedSystem.value === system
    && selectedSystem.value.map === system.map
}

function ownsPendingReveal(pending: PendingReveal): boolean {
  return isCurrentNavigation(pending.request, pending.clusterDocument, pending.system)
    && pendingReveal.value?.request === pending.request
    && systemMapHandle.value === pending.map
    && selectedTarget.value?.kind === pending.target.kind
    && selectedTarget.value.id === pending.target.id
    && targetExists(pending.target, pending.systemDocument)
}

async function attemptPendingReveal(pending: PendingReveal): Promise<void> {
  await nextTick()
  if (!ownsPendingReveal(pending)) return
  const attemptKey = `${pending.request}:${mapReaderEpoch.value}`
  if (lastRevealAttempt === attemptKey) return
  lastRevealAttempt = attemptKey
  const map = pending.map
  if (!map) return
  if (map.revealTarget(pending.target, pending.systemDocument) && ownsPendingReveal(pending)) {
    if (pending.fromSearch && pending.target.kind === 'object') {
      const object = pending.systemDocument.objects.find(candidate => candidate.id === pending.target.id)
      if (object && dimmedObjectIds.value.has(object.id)) {
        searchLocator.value = {
          clusterDocument: pending.clusterDocument,
          system: pending.system,
          systemDocument: pending.systemDocument,
          map,
          objectId: object.id,
          request: pending.request,
        }
      }
    }
    pendingReveal.value = null
    lastRevealAttempt = ''
  }
}

function handlePlayerMapInteraction(): void {
  searchLocator.value = null
  const pending = pendingReveal.value
  if (!pending?.fromSearch) return
  requestNonce += 1
  pendingReveal.value = null
  lastRevealAttempt = ''
}

function retryPendingReveal(): Promise<void> {
  const pending = pendingReveal.value
  return pending ? attemptPendingReveal(pending) : Promise.resolve()
}

function invalidatePendingReveal(): void {
  requestNonce += 1
  pendingReveal.value = null
  lastRevealAttempt = ''
}

function isPanelOpen(panel: 'hierarchy' | 'inspector'): boolean {
  return props.workspacePresentation && isCompactViewport.value
    ? compactPanel.value === panel
    : panel === 'hierarchy' ? desktopHierarchyVisible.value : desktopInspectorVisible.value
}

function togglePanel(panel: 'hierarchy' | 'inspector'): void {
  if (props.workspacePresentation && isCompactViewport.value) {
    compactPanel.value = compactPanel.value === panel ? null : panel
  } else if (panel === 'hierarchy') {
    desktopHierarchyVisible.value = !desktopHierarchyVisible.value
  } else {
    desktopInspectorVisible.value = !desktopInspectorVisible.value
  }
}

function showCompactPanel(panel: 'hierarchy' | 'inspector'): void {
  compactPanel.value = panel
}

function closePanel(panel: 'hierarchy' | 'inspector'): void {
  if (props.workspacePresentation && isCompactViewport.value) {
    if (compactPanel.value === panel) compactPanel.value = null
  } else if (panel === 'hierarchy') {
    desktopHierarchyVisible.value = false
  } else {
    desktopInspectorVisible.value = false
  }
}

async function closeActivePanel(): Promise<void> {
  const document = props.document
  const map = systemMapHandle.value
  const request = requestNonce
  const shouldFocusMap = props.workspacePresentation && isCompactViewport.value
    && compactPanel.value !== null && isActive.value
  compactPanel.value = null

  if (!shouldFocusMap || !map) return

  await nextTick()
  await nextTick()
  await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()))

  if (isDisposed || !isActive.value || props.document !== document || requestNonce !== request
    || systemMapHandle.value !== map || !props.workspacePresentation || !isCompactViewport.value
    || compactPanel.value !== null || searchOpen.value || filesOpen.value || typeFilterOpen.value) return

  focusCurrentMap()
}
</script>

<style scoped>
.player-document-view--workspace {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
}

.player-document-view--workspace > :deep(.map-editor-layout) {
  width: 100%;
  height: 100%;
}

.player-workspace-map-region,
.player-workspace-map-region > :deep(*) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

.player-workspace-toolbar,
.player-embedded-toolbar {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: .55rem;
  border: 1px solid var(--line-soft);
  border-radius: .35rem;
  padding: .45rem .6rem;
  background: color-mix(in srgb, var(--panel-bg) 96%, transparent);
  box-shadow: 0 .35rem 1.2rem color-mix(in srgb, var(--map-bg) 45%, transparent);
  backdrop-filter: blur(12px);
}

.player-workspace-map-context,
.player-workspace-map-caption,
.player-workspace-actions,
.player-workspace-compact-recovery {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: .4rem;
}

.player-workspace-map-caption { gap: .15rem .5rem; }
.player-workspace-map-caption h2,
.player-workspace-inspector-heading h2,
.player-workspace-inspector-empty h2,
.player-public-panel-heading h2,
.player-object-inspector h2,
.player-orbit-inspector h2 {
  margin: 0;
  color: var(--text-primary);
  font-family: Georgia, serif;
  font-size: 1rem;
  font-weight: 500;
}
.player-workspace-map-caption .section-kicker { flex: 1 0 100%; font-size: .55rem; }
.player-workspace-actions { justify-content: flex-end; }
.player-workspace-inspector { display: grid; min-width: 0; gap: .8rem; padding: .85rem; overflow: auto; }
.player-workspace-inspector-heading { display: grid; gap: .2rem; }
.player-workspace-inspector-empty { display: grid; align-content: start; gap: .5rem; padding: .85rem; }
.player-workspace-inspector-empty p,
.player-inline-panel > p { margin: 0; color: var(--text-secondary); font-size: .78rem; line-height: 1.5; }
.player-workspace-compact-recovery { justify-content: space-between; }

.player-document-view--embedded { min-width: 0; }
.player-embedded-heading { display: grid; min-width: 0; gap: .1rem; }
.player-inline-map-layout { display: grid; min-width: 0; align-items: start; gap: .75rem; grid-template-columns: minmax(0, 1fr) 17rem; }
.player-inline-map-layout--wide { grid-template-columns: minmax(0, 1fr); }
.player-inline-map-board { min-width: 0; }
.player-document-view--discovery-review { display: flex; min-height: 0; flex: 1; flex-direction: column; }
.player-document-view--discovery-review .player-embedded-heading,
.player-document-view--discovery-review .player-embedded-toolbar { flex-shrink: 0; }
.player-document-view--discovery-review .player-embedded-toolbar {
  background: var(--panel-bg);
  backdrop-filter: none;
}
.player-document-view--discovery-review .player-inline-map-layout { min-height: 0; flex: 1; align-items: stretch; grid-template-rows: minmax(0, 1fr); }
.player-document-view--discovery-review .player-inline-map-board { min-height: 0; }
.player-document-view--discovery-review .player-inline-panels { overflow: auto; align-content: start; }
.player-review-canvas { height: 100%; }
.player-review-canvas :deep(.player-continuous-map-scene) { height: 100%; min-height: 0; max-height: none; }
.player-inline-panels { display: grid; min-width: 0; gap: .75rem; }
.player-inline-panel { display: grid; min-width: 0; align-content: start; gap: .6rem; border: 1px solid var(--line-soft); border-radius: .35rem; padding: .75rem; background: var(--panel-bg); }

@media (max-width: 760px), (max-height: 600px) {
  .player-workspace-toolbar,
  .player-embedded-toolbar { gap: .35rem; padding: .35rem; }
  .player-workspace-actions { flex: 1 1 100%; justify-content: flex-start; }
  .player-inline-map-layout { grid-template-columns: minmax(0, 1fr); }
  .player-document-view--discovery-review .player-inline-map-layout:not(.player-inline-map-layout--wide) { flex: 0 0 auto; grid-template-rows: auto; }
  .player-inline-map-layout:not(.player-inline-map-layout--wide) .player-review-canvas { height: auto; }
  .player-inline-map-layout:not(.player-inline-map-layout--wide) .player-review-canvas :deep(.player-continuous-map-scene) {
    height: clamp(17rem, 55dvh, 31rem);
  }
}
</style>
