<template>
  <main ref="surface" class="player-presentation">
    <header class="player-presentation-bar">
      <h1>{{ screen?.document.title ?? 'Player presentation' }}</h1>
      <div class="player-presentation-controls">
        <UButton
          v-if="screen"
          size="sm"
          color="neutral"
          :variant="freeNavigation ? 'soft' : 'ghost'"
          :aria-pressed="freeNavigation"
          icon="i-lucide-hand"
          @click="freeNavigation = !freeNavigation"
        >Free navigation</UButton>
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
    <PlayerContinuousMap
      v-if="screen"
      :key="screen.session"
      ref="map"
      class="player-presentation-map"
      :document="screen.document"
      :selected-system-id="null"
      :selected-route-id="screen.highlightedRouteId"
      :dimmed-object-ids="noDimmedObjects"
      :dimmed-branch-objects="noDimmedBranches"
      :orbital-playback-enabled="false"
      :navigation-enabled="freeNavigation"
      :inspection-enabled="false"
      workspace-presentation
      preserve-viewport-on-document-change
    />
    <div v-else class="player-presentation-waiting" role="status">
      <UIcon name="i-lucide-monitor" aria-hidden="true" />
      <p>{{ displayError || 'Waiting for the Warden' }}</p>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import PlayerContinuousMap from '../components/PlayerContinuousMap.vue'
import { PlayerDocumentError, restorePlayerDocument } from '../domain/player-codec'
import type { PlayerClusterDocument } from '../domain/player-projection'
import { readPresentationMessage, readPresentationTarget, sendPresentationMessage } from '../utils/player-presentation-messages'

useHead({ title: 'Player presentation · TTRPG Cluster Control' })

interface Screen {
  session: number
  document: PlayerClusterDocument
  highlightedRouteId: string | null
}

const surface = ref<HTMLElement | null>(null)
const map = ref<InstanceType<typeof PlayerContinuousMap> | null>(null)
const screen = shallowRef<Screen | null>(null)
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
    publicDocument = restorePlayerDocument(message.document, { allowEmpty: true })
  } catch (error) {
    if (!(error instanceof PlayerDocumentError)) throw error
    clearScreen()
    displayError.value = 'The published map could not be displayed.'
    return
  }
  displayError.value = ''
  const current = screen.value
  if (current?.session !== message.session) freeNavigation.value = false
  const next = {
    session: message.session,
    document: publicDocument,
    highlightedRouteId: publicDocument.routes.find(route => route.id === message.highlightedRouteId)?.id ?? null,
  }
  screen.value = next
  const target = readPresentationTarget(message.target)
  if (!target) return

  await nextTick()
  if (screen.value !== next || !map.value) return
  if (target.kind === 'zone') map.value.centerSystem(target.id, publicDocument)
  else if (target.kind === 'route') map.value.centerRoute(target.id, publicDocument)
  else if (target.kind === 'zone-object') map.value.centerObject(target.id, target.objectId, publicDocument)
  else if (target.kind === 'branch-object') {
    map.value.centerBranch(target.id, publicDocument, { kind: 'object', id: target.objectId })
  }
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
  flex-wrap: wrap;
  gap: .25rem;
}

.player-presentation-map,
.player-presentation-waiting {
  grid-row: 3;
  min-height: 0;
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
