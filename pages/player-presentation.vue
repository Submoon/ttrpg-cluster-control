<template>
  <main ref="surface" class="player-presentation" @keydown.esc="onEscape">
    <header class="player-presentation-bar">
      <h1>{{ screen?.document.title ?? 'Player presentation' }}</h1>
      <div class="player-presentation-controls">
        <UButton
          v-if="screen"
          ref="hierarchyButton"
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-list-tree"
          :aria-controls="panel ? 'presentation-information' : undefined"
          :aria-expanded="panel === 'hierarchy'"
          @click="toggleHierarchy"
        >Hierarchy</UButton>
        <USwitch
          v-if="screen"
          v-model="freeNavigation"
          label="Free navigation"
          color="primary"
          size="sm"
          checked-icon="i-lucide-check"
        />
        <UButton
          v-if="fullscreenAvailable"
          size="sm"
          color="neutral"
          variant="ghost"
          :icon="fullscreen ? 'i-lucide-minimize' : 'i-lucide-maximize'"
          @click="toggleFullscreen"
        >{{ fullscreen ? 'Exit full screen' : 'Enter full screen' }}</UButton>
      </div>
    </header>
    <p v-if="fullscreenError" class="player-presentation-notice" role="alert">{{ fullscreenError }}</p>
    <p v-else-if="screen && !hasPublicContent" class="player-presentation-notice" role="status">No published map content yet</p>
    <div v-if="screen" class="player-presentation-map">
      <PlayerContinuousMap
        :key="screen.session"
        ref="map"
        :document="screen.document"
        :selected-system-id="selectedZone?.id ?? null"
        :selected-route-id="selection?.kind === 'route' ? selection.id : null"
        :highlighted-route-id="screen.highlightedRouteId"
        :selected-branch-id="selectedBranch?.id"
        :selected-object-id="selectedObject?.id"
        :selected-orbit-id="selectedOrbit?.id"
        :dimmed-object-ids="noDimmedObjects"
        :dimmed-branch-objects="noDimmedBranches"
        :navigation-enabled="freeNavigation"
        :get-usable-client-rect="usableMapRect"
        hide-revealed-zone-markers
        inline-controls
        workspace-presentation
        preserve-viewport-on-document-change
        @select-system="openZone"
        @inspect-object="(id, objectId) => inspect({ kind: 'zone', id, target: { kind: 'object', id: objectId } })"
        @inspect-orbit="(id, orbitId) => inspect({ kind: 'zone', id, target: { kind: 'orbit', id: orbitId } })"
        @inspect-branch="(id, target) => inspect({ kind: 'branch', id, target })"
        @inspect-route="id => inspect({ kind: 'route', id })"
      >
        <template #overlay>
          <aside v-if="panel" id="presentation-information" ref="drawer" class="player-presentation-drawer" aria-label="Player information">
            <header class="player-presentation-drawer-header">
              <h2 ref="drawerHeading" tabindex="-1">{{ panel === 'hierarchy' ? 'Hierarchy' : 'Details' }}</h2>
              <UButton
                size="sm"
                color="neutral"
                variant="ghost"
                icon="i-lucide-x"
                aria-label="Close player information"
                @click="closePanel()"
              />
            </header>
            <div :key="inspectionVisit" class="player-presentation-drawer-body">
              <template v-if="panel === 'hierarchy'">
                <template v-if="selectedZone">
                  <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-arrow-left" @click="openLocations">All locations</UButton>
                  <h3 class="player-presentation-zone">{{ selectedZone.label }}</h3>
                  <PlayerSystemHierarchy
                    :document="selectedZone.map"
                    :selected-object-id="selectedObject?.id ?? null"
                    :selected-orbit-id="selectedOrbit?.id"
                    :dimmed-object-ids="noDimmedObjects"
                    @inspect-object="selectInCurrentMap({ kind: 'object', id: $event })"
                    @inspect-orbit="selectInCurrentMap({ kind: 'orbit', id: $event })"
                  />
                </template>
                <PlayerClusterHierarchy
                  v-else
                  :document="screen.document"
                  :selected-system-id="null"
                  :selected-branch-id="selectedBranch?.id ?? null"
                  :branch-selection="selection?.kind === 'branch' ? selection.target : null"
                  :dimmed-branch-objects="noDimmedBranches"
                  @open-system="openZone"
                  @inspect-branch="(id, target) => inspect({ kind: 'branch', id, target })"
                  @inspect-route="id => inspect({ kind: 'route', id })"
                />
              </template>
              <template v-else>
                <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-list-tree" @click="showPanel('hierarchy')">Show hierarchy</UButton>
                <template v-if="catalogue">
                  <PlayerObjectInspector
                    v-if="selectedObject"
                    :document="catalogue"
                    :object="selectedObject"
                    workspace-presentation
                    @inspect-object="selectInCurrentMap({ kind: 'object', id: $event })"
                    @inspect-orbit="selectInCurrentMap({ kind: 'orbit', id: $event })"
                  />
                  <PlayerOrbitInspector
                    v-else-if="selectedOrbit"
                    :document="catalogue"
                    :orbit="selectedOrbit"
                    workspace-presentation
                    @inspect-object="selectInCurrentMap({ kind: 'object', id: $event })"
                  />
                </template>
                <PlayerJumpRouteInspector
                  v-else-if="selectedRoute"
                  :route="selectedRoute"
                  :show-center="freeNavigation"
                  @center="centerSelectedRoute"
                />
              </template>
            </div>
          </aside>
        </template>
      </PlayerContinuousMap>
    </div>
    <div v-else class="player-presentation-waiting" role="status">
      <UIcon name="i-lucide-monitor" aria-hidden="true" />
      <p>{{ displayError || 'Waiting for the Warden' }}</p>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import PlayerClusterHierarchy from '../components/PlayerClusterHierarchy.vue'
import PlayerContinuousMap from '../components/PlayerContinuousMap.vue'
import PlayerObjectInspector from '../components/PlayerObjectInspector.vue'
import PlayerOrbitInspector from '../components/PlayerOrbitInspector.vue'
import PlayerSystemHierarchy from '../components/PlayerSystemHierarchy.vue'
import PlayerJumpRouteInspector from '../components/inspector/PlayerJumpRouteInspector.vue'
import { PlayerDocumentError, restoreLivePlayerDocument } from '../domain/player-codec'
import type { PlayerClusterDocument } from '../domain/player-projection'
import { samePlayerContent } from '../domain/player-projection-comparison'
import { largestUnobstructedClientRect, type ClientRectBounds } from '../utils/map-usable-area'
import type { PlayerInspectionTarget } from '../utils/player-inspection'
import { readPresentationCue, readPresentationMessage, sendPresentationMessage } from '../utils/player-presentation-messages'
import { continuePresentationSelection, type PresentationSelection } from '../utils/player-presentation-selection'

useHead({ title: 'Player presentation · TTRPG Cluster Control' })

interface Screen {
  session: number
  document: PlayerClusterDocument
  highlightedRouteId: string | null
}

type Panel = 'hierarchy' | 'details'

const surface = ref<HTMLElement | null>(null)
const map = ref<InstanceType<typeof PlayerContinuousMap> | null>(null)
const screen = shallowRef<Screen | null>(null)
const hierarchyButton = ref<{ $el: HTMLElement } | null>(null)
const drawer = ref<HTMLElement | null>(null)
const drawerHeading = ref<HTMLElement | null>(null)
const panel = ref<Panel | null>(null)
const inspectionVisit = ref(0)
const selection = shallowRef<PresentationSelection | null>(null)
const selectedZone = computed(() => {
  const current = selection.value
  if (current?.kind !== 'zone') return null
  const zone = screen.value?.document.systems.find(zone => zone.id === current.id)
  return zone?.disclosure === 'revealed' ? zone : null
})
const selectedBranch = computed(() => {
  const current = selection.value
  return current?.kind === 'branch' ? screen.value?.document.routeBranches.find(branch => branch.id === current.id) : null
})
const catalogue = computed(() => selectedZone.value?.map ?? selectedBranch.value?.map)
const selectedTarget = computed(() => selection.value?.kind === 'route' ? null : selection.value?.target)
const selectedObject = computed(() => selectedTarget.value?.kind === 'object'
  ? catalogue.value?.objects.find(object => object.id === selectedTarget.value?.id) : null)
const selectedOrbit = computed(() => selectedTarget.value?.kind === 'orbit'
  ? catalogue.value?.orbits.find(orbit => orbit.id === selectedTarget.value?.id) : null)
const selectedRoute = computed(() => {
  const current = selection.value
  return current?.kind === 'route' ? map.value?.describeRoute(current.id) : null
})
const usableMapRect = computed(() => panel.value ? readMapRect : undefined)
const hasPublicContent = computed(() => {
  const document = screen.value?.document
  return document && (document.systems.length || document.routeBranches.length || document.annotations.length)
})
const freeNavigation = ref(false)
const fullscreen = ref(false)
const fullscreenAvailable = ref(false)
const fullscreenError = ref('')
const displayError = ref('')
const noDimmedObjects: ReadonlySet<string> = new Set()
const noDimmedBranches: ReadonlyMap<string, ReadonlySet<string>> = new Map()
let opener: Window | null = null
let connectionCheck: number | undefined
let returnFocus: HTMLElement | SVGElement | null = null

onMounted(() => {
  window.addEventListener('message', receive)
  window.addEventListener('pageshow', announce)
  document.addEventListener('fullscreenchange', updateFullscreen)
  fullscreenAvailable.value = Boolean(document.fullscreenEnabled)
  announce()
  connectionCheck = window.setInterval(() => {
    if (opener?.closed) clearScreen()
  }, 500)
})

onBeforeUnmount(() => {
  window.removeEventListener('message', receive)
  window.removeEventListener('pageshow', announce)
  document.removeEventListener('fullscreenchange', updateFullscreen)
  window.clearInterval(connectionCheck)
})

function announce(event?: PageTransitionEvent): void {
  if (event && !event.persisted) return
  clearScreen()
  opener = window.opener as Window | null
  if (opener && !opener.closed) sendPresentationMessage(opener, { type: 'ready' })
}

function clearScreen(): void {
  screen.value = null
  closePanel(false)
  freeNavigation.value = false
  displayError.value = ''
}

async function receive(event: MessageEvent<unknown>): Promise<void> {
  if (!opener || opener.closed) return
  const message = readPresentationMessage(event, opener)
  if (message?.type === 'waiting') clearScreen()
  if (message?.type !== 'display' || typeof message.session !== 'number' || !Number.isSafeInteger(message.session)) return

  let publicDocument: PlayerClusterDocument
  try {
    publicDocument = restoreLivePlayerDocument(message.document)
  } catch (error) {
    if (!(error instanceof PlayerDocumentError)) throw error
    clearScreen()
    displayError.value = 'The published map could not be displayed.'
    return
  }
  displayError.value = ''
  const current = screen.value
  if (current?.session !== message.session) {
    freeNavigation.value = false
    closePanel(false)
  } else {
    // A framing cue can repeat the current projection. Keep its identity so it leaves playback alone.
    const sameDocument = samePlayerContent(current.document, publicDocument)
    if (sameDocument) publicDocument = current.document
    if (message.selectionChanges || message.cancelElementFrame === true) map.value?.clearFrameReticle()
    if (!sameDocument || message.selectionChanges) reconcileInspection(publicDocument, message.selectionChanges)
  }
  const next = {
    session: message.session,
    document: publicDocument,
    highlightedRouteId: publicDocument.routes.find(route => route.id === message.highlightedRouteId)?.id ?? null,
  }
  screen.value = next
  if (message.cancelElementFrame === true) map.value?.cancelCameraFlight()
  const target = readPresentationCue(message.target)
  if (!target) return
  if ('objectId' in target && target.openDetails) {
    const requested = continuePresentationSelection({
      kind: target.kind === 'zone-object' ? 'zone' : 'branch',
      id: target.id,
      target: { kind: 'object', id: target.objectId },
    }, null, publicDocument)
    if (!requested) return
    selection.value = requested
    panel.value = 'details'
    inspectionVisit.value += 1
    returnFocus = null
  }

  await nextTick()
  if (screen.value !== next || !map.value) return
  map.value.framePresentation(target, publicDocument)
}

function reconcileInspection(publicDocument: PlayerClusterDocument, changes: unknown): void {
  const previous = selection.value
  if (!previous) return
  const continued = continuePresentationSelection(previous, changes, publicDocument)
  if (continued !== previous) returnFocus = null
  if (continued) selection.value = continued
  else if (panel.value === 'details') closePanel()
  else {
    selection.value = previous.kind === 'zone'
      ? continuePresentationSelection({ kind: 'zone', id: previous.id }, changes, publicDocument)
      : null
    if (drawer.value?.contains(document.activeElement)) focusPanel()
  }
}

function readMapRect(bounds: ClientRectBounds): ClientRectBounds | null {
  const obstruction = drawer.value?.getBoundingClientRect()
  return obstruction ? largestUnobstructedClientRect(bounds, [obstruction]) ?? null : bounds
}

function toggleHierarchy(): void {
  if (panel.value === 'hierarchy') closePanel()
  else showPanel('hierarchy')
}

function openLocations(): void {
  selection.value = null
  showPanel('hierarchy')
}

function openZone(id: string): void {
  if (!screen.value?.document.systems.some(zone => zone.id === id && zone.disclosure === 'revealed')) return
  selection.value = { kind: 'zone', id }
  showPanel('hierarchy')
}

function selectInCurrentMap(target: PlayerInspectionTarget): void {
  const current = selection.value
  if (!current || current.kind === 'route') return
  inspect({ ...current, target })
}

function inspect(target: PresentationSelection): void {
  selection.value = target
  showPanel('details')
}

function centerSelectedRoute(): void {
  const document = screen.value?.document
  if (document && selectedRoute.value) map.value?.centerRoute(selectedRoute.value.id, document)
}

function showPanel(view: Panel): void {
  const focused = document.activeElement
  if ((focused instanceof HTMLElement || focused instanceof SVGElement)
    && surface.value?.contains(focused) && !drawer.value?.contains(focused)) returnFocus = focused
  inspectionVisit.value += 1
  panel.value = view
  focusPanel()
}

function focusPanel(): void {
  void nextTick(() => drawerHeading.value?.focus({ preventScroll: true }))
}

function closePanel(restoreFocus = true): void {
  const focusWasInside = drawer.value?.contains(document.activeElement)
  const caller = returnFocus
  panel.value = null
  selection.value = null
  returnFocus = null
  if (restoreFocus && focusWasInside) void nextTick(() => {
    if (panel.value || document.activeElement !== document.body) return
    const target = caller?.getClientRects().length ? caller : hierarchyButton.value?.$el
    target?.focus({ preventScroll: true })
  })
}

function onEscape(event: KeyboardEvent): void {
  if (!panel.value || event.defaultPrevented) return
  event.preventDefault()
  closePanel()
}

function updateFullscreen(): void {
  fullscreen.value = document.fullscreenElement === surface.value
}

async function toggleFullscreen(): Promise<void> {
  fullscreenError.value = ''
  try {
    if (fullscreen.value) await document.exitFullscreen()
    else await surface.value?.requestFullscreen()
  } catch {
    fullscreenError.value = 'Full screen is unavailable in this window.'
  }
}
</script>

<style scoped>
.player-presentation {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  height: 100dvh;
  min-width: 0;
  background: var(--map-bg);
  color: var(--map-text);
}

.player-presentation-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: .25rem 1rem;
  padding: .5rem max(.75rem, env(safe-area-inset-right)) .5rem max(.75rem, env(safe-area-inset-left));
  border-bottom: 1px solid var(--line-soft);
  background: var(--panel-bg);
}

.player-presentation-bar h1 {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
  font: 600 clamp(1.05rem, 3vw, 1.45rem)/1.2 Georgia, serif;
}

.player-presentation-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .25rem;
}

.player-presentation-map,
.player-presentation-waiting {
  grid-row: 3;
  min-height: 0;
}

.player-presentation-map {
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  isolation: isolate;
  min-width: 0;
  position: relative;
}

.player-presentation-drawer {
  position: absolute;
  z-index: 1;
  inset: .5rem .5rem .5rem auto;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  width: min(22rem, calc(100% - 1rem));
  min-height: 0;
  pointer-events: auto;
  border: 1px solid var(--line);
  border-radius: .35rem;
  background: var(--panel-bg);
  color: var(--text-primary);
  box-shadow: 0 .4rem 1.5rem rgb(0 0 0 / .24);
}

.player-presentation-drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .5rem;
  padding: .3rem .6rem .3rem .85rem;
  border-bottom: 1px solid var(--line-soft);
}

.player-presentation-drawer-header h2,
.player-presentation-zone {
  margin: 0;
  overflow-wrap: anywhere;
  font: 500 1.15rem/1.2 Georgia, serif;
}

.player-presentation-drawer-body {
  display: grid;
  align-content: start;
  justify-items: stretch;
  gap: .65rem;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: .7rem .85rem;
}

.player-presentation-drawer-body > :deep(button:first-child) { justify-self: start; }

@media (max-width: 640px) {
  .player-presentation-drawer {
    inset: auto .5rem .5rem;
    width: auto;
    max-height: 60%;
  }
}

.player-presentation-waiting {
  display: grid;
  place-content: center;
  justify-items: center;
  gap: .75rem;
  padding: 1rem;
  text-align: center;
  font: 1.4rem Georgia, serif;
}

.player-presentation-waiting span { font-size: 2rem; }
.player-presentation-notice { margin: 0; padding: .25rem 1rem; }
</style>
