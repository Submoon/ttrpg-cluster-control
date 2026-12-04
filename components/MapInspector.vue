<template>
  <div class="map-inspector-layout">
    <SystemObjectTransferReviewDialog
      :session="props.systemTransferSession ?? null"
      @intent="emit('system-transfer-intent', $event)"
    />
    <slot v-if="props.chartEditing" name="chart-editor" />
    <template v-else>
    <div v-if="hasResumableEntitySession" class="map-inspector-resume-draft" role="status">
      <div>
        <p class="section-kicker">UNAPPLIED INSPECTOR DRAFT</p>
        <p class="m-0">Your {{ props.entitySession?.kind === 'orbit' ? 'Orbit' : 'object' }} changes are still available.</p>
      </div>
      <UButton color="primary" variant="soft" @click="resumeEntitySession">Resume Inspector draft</UButton>
    </div>
    <div
      v-if="props.mode === 'cluster' && !props.routeObjectContext"
      class="map-inspector-route-content"
      :class="{
        'map-inspector-route-content--session': props.routeSession !== null,
        'map-inspector-route-content--consultation': props.routeSession === null,
      }"
    >
      <JumpRouteInspector
        :workspace="props.workspace"
        :publication-busy="props.publicationBusy"
        :selected-system="props.selectedSystem"
        :selected-object="zoneObject"
        :selected-orbit="props.selectedOrbit"
        :selected-route="props.selectedRoute"
        :inspected-system="props.inspectedClusterSystem"
        :chart-edit-system-id="props.inspectedClusterSystem?.id ?? props.selectedSystem?.id ?? props.workspace.cluster.systems[0]?.id"
        :selected-route-summary="props.selectedRouteSummary"
        :has-chart-name-draft="props.hasChartNameDraft"
        :saving="props.saving"
        :editor-error="props.editorError"
        :session="props.routeSession"
        @request-route-edit="emit('request-route-edit', $event)"
        @set-route-sharing="(routeId, playerShared) => emit('set-route-sharing', routeId, playerShared)"
        @update-route-input="(sessionId, field, value) => emit('update-route-input', sessionId, field, value)"
        @reverse-route-endpoints="sessionId => emit('reverse-route-endpoints', sessionId)"
        @choose-route-system="(sessionId, systemId) => emit('choose-route-system', sessionId, systemId)"
        @choose-route-point="(sessionId, pointId) => emit('choose-route-point', sessionId, pointId)"
        @apply-route-session="emit('apply-route-session', $event)"
        @discard-route-session="emit('discard-route-session', $event)"
        @delete-route="emit('delete-route')"
        @clear-error="emit('clear-error')"
      >
        <template v-if="encounterTarget" #before-edit>
          <EncounterTableAction @open="openEncounterTable" />
        </template>
      </JumpRouteInspector>
    </div>
    <div v-else-if="props.selectedSystem || props.routeObjectContext" class="map-inspector-system-content">
      <div
        v-if="props.selectedObjectCount > 1"
        class="map-inspector-details-content map-inspector-selection-count"
        role="status"
        aria-live="polite"
      >
        {{ props.selectedObjectCount }} objects selected
      </div>
      <div v-else-if="props.selectedObject" class="map-inspector-entity-content">
        <MapObjectInspector
          :key="props.selectedObject?.id ?? 'current'"
          :workspace="props.workspace"
          :publication-busy="props.publicationBusy"
          :transfer-busy="props.systemTransferSession !== null && props.systemTransferSession !== undefined"
          :route-transfer-enabled="props.routeTransferEnabled"
          :system-transfer-enabled="props.systemTransferEnabled && !props.routeObjectContext"
          :route-object-context="props.routeObjectContext"
          :selected-system="props.selectedSystem"
          :selected-object="props.selectedObject"
          :draft-object="props.draftSystem?.objects.find(object => object.id === props.selectedObject?.id)"
          :focus-request="props.objectFocusRequest"
          :focus-enabled="props.inspectorVisible"
          :session="props.routeObjectSession ?? objectSession"
          :has-modified-entity-session="props.hasModifiedEntitySession"
          :saving="props.saving"
          :editor-error="props.editorError"
          :has-chart-name-draft="props.hasChartNameDraft"
          :has-uncommitted-names="props.hasUncommittedNames"
          :save-state="props.saveState"
          :save-message="props.saveMessage"
          :save-error="props.saveError"
          :export-error="props.exportError"
          @request-object-edit="emit('request-object-edit')"
          @stage-route-object-discovery="emit('stage-route-object-discovery', $event)"
          @object-focus-request-consumed="emit('object-focus-request-consumed', $event)"
          @open-field-definitions="emit('open-field-definitions')"
          @apply-entity-session="emit('apply-entity-session', $event)"
          @discard-entity-session="emit('discard-entity-session', $event)"
          @update-object-placement="(sessionId, placement) => emit('update-object-placement', sessionId, placement)"
          @delete-object="emit('delete-object')"
          @clear-error="emit('clear-error')"
          @hide="emit('hide')"
          @resume-chart-draft="emit('resume-chart-draft')"
          @retry-save="emit('retry-save')"
          @export-current-json="emit('export-current-json')"
          @system-transfer-intent="emit('system-transfer-intent', $event)"
          @place-catalogue-object="(destination, opener) => emit('place-catalogue-object', destination, opener)"
        >
          <template v-if="encounterTarget" #before-edit>
            <EncounterTableAction @open="openEncounterTable" />
          </template>
        </MapObjectInspector>
      </div>
      <div v-else-if="props.selectedOrbit" class="map-inspector-entity-content">
        <OrbitInspector
          :key="props.selectedOrbit?.id ?? 'current'"
          :workspace="props.workspace"
          :selected-system="props.selectedSystem"
          :selected-orbit="props.selectedOrbit"
          :draft-system="props.draftSystem"
          :draft-orbit="props.draftSystem?.orbits.find(orbit => orbit.id === props.selectedOrbit?.id)"
          :session="orbitSession"
          :has-modified-entity-session="props.hasModifiedEntitySession"
          :has-orbit-placement-preview="props.hasOrbitPlacementPreview"
          :saving="props.saving"
          :editor-error="props.editorError"
          :has-chart-name-draft="props.hasChartNameDraft"
          :has-uncommitted-names="props.hasUncommittedNames"
          :save-state="props.saveState"
          :save-message="props.saveMessage"
          :save-error="props.saveError"
          :export-error="props.exportError"
          @request-orbit-edit="emit('request-orbit-edit')"
          @update-orbit-host="(sessionId, hostId) => emit('update-orbit-host', sessionId, hostId)"
          @preview-orbit-placement="emit('preview-orbit-placement', $event)"
          @apply-entity-session="emit('apply-entity-session', $event)"
          @discard-entity-session="emit('discard-entity-session', $event)"
          @detach-orbit="emit('detach-orbit')"
          @delete-orbit="emit('delete-orbit')"
          @clear-error="emit('clear-error')"
          @hide="emit('hide')"
          @resume-chart-draft="emit('resume-chart-draft')"
          @retry-save="emit('retry-save')"
          @export-current-json="emit('export-current-json')"
        />
      </div>
      <div v-else class="map-inspector-details-content">
        <ChartDetailsPanel
          mode="system"
          :workspace="props.workspace"
          :selected-system="props.selectedSystem"
          :chart-edit-system-id="props.selectedSystem?.id"
          :publication-busy="props.publicationBusy"
          :has-chart-name-draft="props.hasChartNameDraft"
          :saving="props.saving"
        >
          <template v-if="encounterTarget" #before-edit>
            <EncounterTableAction @open="openEncounterTable" />
          </template>
        </ChartDetailsPanel>
      </div>
    </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * Displays parent-owned entity and route sessions and forwards typed commands to their controllers.
 * Applying a session publishes accepted workspace memory; IndexedDB completion remains separate UI state.
 */
import { computed, watch } from 'vue'
import type { RouteObjectInspectorSession } from '../composables/editor-workflows/useRouteObjectInspectorSession'
import type { EncounterTarget } from '../domain/workspace-encounters'
import type { EntityInspectorSession, ObjectInspectorFocusRequest } from '../composables/editor-workflows/types'
import type { SaveState } from '../composables/editor-workflows/types'
import type { RouteDraftField, RouteInspectorSession } from '../composables/editor-workflows/useRouteInspectorSession'
import type {
  SystemObjectTransferIntent,
  SystemObjectTransferReviewState,
} from '../composables/editor-workflows/system-object-transfer-types'
import type {
  JumpRoute,
  LocalWorkspace,
  Orbit,
  StarSystem,
  CatalogueObject,
  RouteContents,
} from '../domain/workspace'
import ChartDetailsPanel from './inspector/ChartDetailsPanel.vue'
import EncounterTableAction from './inspector/EncounterTableAction.vue'
import JumpRouteInspector from './inspector/JumpRouteInspector.vue'
import MapObjectInspector from './inspector/MapObjectInspector.vue'
import OrbitInspector from './inspector/OrbitInspector.vue'
import SystemObjectTransferReviewDialog from './inspector/SystemObjectTransferReviewDialog.vue'

const props = defineProps<{
  mode: 'cluster' | 'system'
  workspace: LocalWorkspace
  systemTransferEnabled?: boolean
  routeTransferEnabled?: boolean
  selectedSystem?: StarSystem
  draftSystem?: StarSystem
  inspectedClusterSystem?: StarSystem
  selectedObject?: CatalogueObject
  routeObjectContext?: { summary: string; contents: RouteContents }
  routeObjectSession?: RouteObjectInspectorSession | null
  selectedObjectCount: number
  objectFocusRequest: ObjectInspectorFocusRequest | null
  inspectorVisible: boolean
  selectedOrbit?: Orbit
  selectedRoute?: JumpRoute
  routeSession: RouteInspectorSession | null
  selectedRouteSummary: string
  chartEditing: boolean
  hasChartNameDraft: boolean
  hasUncommittedNames: boolean
  entitySession: EntityInspectorSession | null
  hasModifiedEntitySession: boolean
  hasOrbitPlacementPreview: boolean
  saving: boolean
  editorError: string
  saveState: SaveState
  saveMessage: string
  saveError: string | null
  exportError: string
  publicationBusy?: boolean
  systemTransferSession?: SystemObjectTransferReviewState | null
}>()

const zoneObject = computed(() => props.selectedSystem?.objects.find(object => object.id === props.selectedObject?.id))

const encounterTarget = computed<EncounterTarget | null>(() => {
  if (props.routeSession || props.routeObjectSession || props.entitySession || props.selectedObjectCount > 1) return null
  if (props.mode === 'cluster' && !props.routeObjectContext) {
    if (props.selectedRoute) return { kind: 'route', id: props.selectedRoute.id }
    return props.inspectedClusterSystem ? { kind: 'system', id: props.inspectedClusterSystem.id } : null
  }
  if (props.selectedObject) return { kind: 'object', id: props.selectedObject.id }
  if (props.selectedOrbit || props.routeObjectContext || !props.selectedSystem) return null
  return { kind: 'system', id: props.selectedSystem.id }
})

function openEncounterTable(opener: EventTarget | null): void {
  if (encounterTarget.value) emit('open-encounter-table', encounterTarget.value, opener)
}

const emit = defineEmits<{
  hide: []
  'open-encounter-table': [target: EncounterTarget, opener: EventTarget | null]
  'request-object-edit': []
  'stage-route-object-discovery': [opener: EventTarget | null]
  'object-focus-request-consumed': [requestId: number]
  'open-field-definitions': []
  'resume-entity-session': [sessionId: number]
  'apply-entity-session': [sessionId: number]
  'discard-entity-session': [sessionId: number]
  'update-object-placement': [sessionId: number, placement: string]
  'delete-object': []
  'request-orbit-edit': []
  'update-orbit-host': [sessionId: number, hostId: string | null]
  'preview-orbit-placement': [sessionId: number]
  'detach-orbit': []
  'delete-orbit': []
  'request-route-edit': [routeId: string]
  'set-route-sharing': [routeId: string, playerShared: boolean]
  'update-route-input': [sessionId: number, field: RouteDraftField, value: string | boolean]
  'reverse-route-endpoints': [sessionId: number]
  'choose-route-system': [sessionId: number, systemId: string]
  'choose-route-point': [sessionId: number, pointId: string]
  'apply-route-session': [sessionId: number]
  'discard-route-session': [sessionId: number]
  'delete-route': []
  'clear-error': []
  'resume-chart-draft': []
  'retry-save': []
  'export-current-json': []
  'place-catalogue-object': [destination: 'system' | 'route', opener: EventTarget | null]
  'system-transfer-intent': [intent: SystemObjectTransferIntent]
}>()

const objectSession = computed(() => props.entitySession?.kind === 'object' ? props.entitySession : null)
const orbitSession = computed(() => props.entitySession?.kind === 'orbit' ? props.entitySession : null)
const hasResumableEntitySession = computed(() => {
  const session = props.entitySession
  if (!session || !props.hasModifiedEntitySession) return false
  // Resume uses the current system's captured target selector. Cross-system navigation
  // remains behind the normal transition guard and must not offer this shortcut.
  if (props.mode !== 'system' || props.selectedSystem?.id !== session.systemId) return false
  if (session.kind === 'object') {
    return props.selectedObject?.id !== session.targetId
  }
  return props.selectedOrbit?.id !== session.targetId
})
function resumeEntitySession(): void {
  const session = props.entitySession
  if (session) emit('resume-entity-session', session.id)
}

watch(() => [
  props.objectFocusRequest?.id,
  props.mode,
  props.inspectorVisible,
  props.selectedObject?.id,
] as const, ([requestId]) => {
  if (requestId === undefined) return
  const request = props.objectFocusRequest
  if (!request || request.id !== requestId) return
  if (!props.inspectorVisible || props.mode !== 'system' || request.objectId !== props.selectedObject?.id) {
    emit('object-focus-request-consumed', requestId)
  }
}, { flush: 'post' })

</script>

<style scoped>
.map-inspector-layout,
.map-inspector-system-content,
.map-inspector-resume-draft,
.map-inspector-route-content,
.map-inspector-entity-content,
.map-inspector-details-content {
  min-width: 0;
  min-height: 0;
}

.map-inspector-layout { display: flex; width: 100%; height: 100%; flex: 1 1 auto; flex-direction: column; overflow: hidden; }
.map-inspector-resume-draft { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: .6rem; border-bottom: 1px solid var(--line-soft); padding: .55rem .7rem; font-size: .72rem; }
.map-inspector-resume-draft .section-kicker { margin-bottom: .15rem; }
.map-inspector-route-content { flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; }
.map-inspector-route-content--session { overflow: hidden; }
.map-inspector-route-content--consultation { display: flex; flex-direction: column; overflow: hidden; }
.map-inspector-route-content--consultation > :deep(.chart-details-control) { flex: 0 0 auto; }
.map-inspector-route-content--consultation > :deep(.chart-details-summary) { flex: 1 1 0; min-height: 0; }
.map-inspector-system-content { display: grid; flex: 1 1 auto; grid-template-rows: minmax(0, 1fr); overflow: hidden; }
.map-inspector-entity-content,
.map-inspector-details-content { min-height: 0; overflow: hidden; }
.map-inspector-entity-content > :deep(*) { width: 100%; height: 100%; min-height: 0; }
.map-inspector-details-content { display: flex; flex-direction: column; }
.map-inspector-details-content > :deep(.chart-details-summary) { flex: 1 1 0; min-height: 0; }
.map-inspector-selection-count { padding-inline-start: .9rem; }
</style>

<style>
.chart-details-control[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent-hover);
}

.type-chip {
  color: var(--status-good);
  font: 0.55rem Consolas, monospace;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.inspector-intro {
  color: var(--text-secondary);
  font-size: 0.7rem;
  line-height: 1.55;
}

.orbit-facts {
  font-size: 0.7rem;
}

.orbit-facts span {
  color: var(--text-muted);
}

.orbit-facts strong {
  font-family: Georgia, serif;
  font-size: 1rem;
  font-weight: 400;
}

.inspector-footnote {
  color: var(--text-muted);
  font-size: 0.66rem;
  line-height: 1.55;
}

.object-mark-large {
  width: 1.5rem;
  height: 1.5rem;
  font-size: 1.2rem;
}

.object-title {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

.object-title > span:last-child {
  min-width: 0;
}
</style>
