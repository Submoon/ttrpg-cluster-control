import { computed, onMounted, onScopeDispose, ref, watch, type Ref } from 'vue'
import type { ComparablePlayerProjection, PlayerSourceIds } from '../domain/player-correspondence'
import { projectComparablePlayerCluster } from '../domain/player-projection'
import { samePlayerContent } from '../domain/player-projection-comparison'
import { routeContentsFor, type LocalWorkspace } from '../domain/workspace'
import type { InspectedMapTarget } from '../stores/editor-ui'
import type { SvgViewportRect } from '../utils/map-zoom'
import { readPresentationMessage, sendPresentationMessage, type PresentationCue, type PresentationTarget } from '../utils/player-presentation-messages'
import { presentationSelectionChanges } from '../utils/player-presentation-selection'

/** Owns one transient presentation. Source identities are resolved here and stay in the editor. */
export function usePlayerPresentation(
  workspace: Readonly<Ref<LocalWorkspace | null>>,
  inspectedTarget: Readonly<Ref<InspectedMapTarget | null>>,
  readPresentationUrl: () => string,
) {
  const starting = ref(false)
  const active = ref(false)
  const error = ref('')
  let peer: Window | null = null
  let peerReady = false
  let session = 0
  let connectionCheck: number | undefined
  let startTimeout: number | undefined
  let highlightedSourceRoute: string | null = null
  let framedSource: InspectedMapTarget | null = null
  let displayedProjection: ComparablePlayerProjection | null = null
  let displayedRouteId: string | null = null

  const projection = computed(() => (starting.value || active.value) && workspace.value
    ? projectComparablePlayerCluster(workspace.value)
    : null)
  const target = computed(() => resolveTarget(inspectedTarget.value))

  function resolveTarget(source: InspectedMapTarget | null): PresentationTarget | null {
    const current = workspace.value
    const result = projection.value
    if (!current || !source || !result) return null
    const { correspondence } = result
    if (source.kind === 'route') {
      const id = publicId(correspondence.routes, source.routeId)
      return id ? { kind: 'route', id } : null
    }
    if (source.kind === 'system' || source.kind === 'object') {
      const id = publicId(correspondence.zones, source.systemId)
      if (!id) return null
      if (source.kind === 'system') return { kind: 'zone', id }
      const object = current.cluster.systems.find(zone => zone.id === source.systemId)?.objects
        .find(object => object.id === source.objectId)
      if (!object || object.publication === 'hidden') return null
      const objectId = publicId(correspondence.zoneMaps[id]?.objects, source.objectId)
      return objectId ? { kind: 'zone-object', id, objectId } : null
    }
    if (source.kind === 'route-object') {
      const object = routeContentsFor(current.cluster, source.routeId)?.objects
        .find(object => object.id === source.objectId)
      if (!object || object.publication === 'hidden') return null
      for (const [id, branch] of Object.entries(correspondence.branchMaps)) {
        const objectId = publicId(branch.objects, source.objectId)
        if (objectId) return { kind: 'branch-object', id, objectId }
      }
    }
    return null
  }

  watch(workspace, (current, previous) => {
    if (current?.id !== previous?.id || current?.cluster.id !== previous?.cluster.id) {
      clearDisplay()
    } else if (active.value) {
      display()
    }
  }, { flush: 'sync' })

  onMounted(() => {
    window.addEventListener('message', receive)
    window.addEventListener('pagehide', clearDisplay)
  })
  onScopeDispose(() => {
    if (!import.meta.client) return
    clearDisplay()
    window.removeEventListener('message', receive)
    window.removeEventListener('pagehide', clearDisplay)
    window.clearInterval(connectionCheck)
  })

  function start(): void {
    if (!workspace.value || active.value || starting.value) return
    error.value = ''
    if (!peer || peer.closed) {
      peerReady = false
      peer = window.open(readPresentationUrl(), '_blank', 'popup')
    }
    if (!peer) {
      error.value = 'Allow pop-ups for this site and try starting the presentation again.'
      return
    }
    session += 1
    starting.value = true
    if (peerReady) {
      connect()
    } else {
      startTimeout = window.setTimeout(() => {
        clearDisplay()
        peer = null
        error.value = 'The presentation window did not connect. Try starting it again.'
      }, 10_000)
    }
    connectionCheck ??= window.setInterval(() => {
      if (peer && !peer.closed) return
      clearDisplay()
      peer = null
      peerReady = false
      window.clearInterval(connectionCheck)
      connectionCheck = undefined
    }, 500)
  }

  function receive(event: MessageEvent<unknown>): void {
    if (!peer || readPresentationMessage(event, peer)?.type !== 'ready') return
    peerReady = true
    if (starting.value || active.value) {
      connect()
    } else {
      sendPresentationMessage(peer, { type: 'waiting' })
    }
  }

  function connect(): void {
    window.clearTimeout(startTimeout)
    active.value = true
    starting.value = false
    highlightedSourceRoute = null
    framedSource = null
    display(null, true)
  }

  function clearDisplay(): void {
    if (!active.value && !starting.value) return
    if (peer && !peer.closed) sendPresentationMessage(peer, { type: 'waiting' })
    window.clearTimeout(startTimeout)
    starting.value = false
    active.value = false
    highlightedSourceRoute = null
    framedSource = null
    displayedProjection = null
    displayedRouteId = null
  }

  function showTarget(openDetails = false): void {
    const next = target.value
    if (!active.value || !next) return
    if (openDetails && !('objectId' in next)) return
    const source = inspectedTarget.value
    framedSource = source
    highlightedSourceRoute = source?.kind === 'route' ? source.routeId : null
    display(openDetails && 'objectId' in next ? { ...next, openDetails: true } : next)
  }

  function showView(bounds: SvgViewportRect): void {
    if (!active.value) return
    highlightedSourceRoute = null
    framedSource = null
    display({ kind: 'view', bounds })
  }

  function display(next: PresentationCue | null = null, force = false): void {
    const result = projection.value
    if (!peer || peer.closed || !result) return
    const { document, correspondence } = result
    const routeId = highlightedSourceRoute ? publicId(correspondence.routes, highlightedSourceRoute) ?? null : null
    if (!routeId) highlightedSourceRoute = null
    const cancelElementFrame = framedSource !== null && resolveTarget(framedSource) === null
    if (cancelElementFrame) framedSource = null
    const previous = displayedProjection
    const identitiesChanged = previous && !samePlayerContent(previous.correspondence, correspondence)
    if (!force && !next && !cancelElementFrame && !identitiesChanged
      && routeId === displayedRouteId && samePlayerContent(previous?.document, document)) return

    displayedProjection = result
    displayedRouteId = routeId
    sendPresentationMessage(peer, {
      type: 'display', session, document, highlightedRouteId: routeId, target: next, cancelElementFrame,
      selectionChanges: identitiesChanged ? presentationSelectionChanges(previous.correspondence, correspondence) : null,
    })
  }

  return { active, starting, error, target, start, showTarget, showView }
}

function publicId(ids: PlayerSourceIds | undefined, sourceId: string): string | undefined {
  return ids && Object.keys(ids).find(id => ids[id] === sourceId)
}
