import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import type { LocalWorkspace } from '../../domain/workspace'
import type { EntityInspectorSession, MapHistoryTarget, MapNavigationHandle, MapVisitMemory, MapVisitSelection, OrbitPlacementPreview, SearchContextChangeLease, SearchContextChangeOutcome, SystemMapHandle } from './types'
import type { useEditorUiStore } from '../../stores/editor-ui'
import { MAP_ZOOM_MAX_SCALE, MAP_ZOOM_MIN_SCALE, type MapViewport } from '../../utils/map-zoom'

type EditorUiStore = ReturnType<typeof useEditorUiStore>

/** Owns mounted map handles and viewport operations; visit snapshots remain serializable Pinia state. */
export function useEditorMapControls(
  workspace: Readonly<{ value: LocalWorkspace | null }>,
  store: EditorUiStore,
  previews: {
    orbitPlacementPreview: Readonly<Ref<{ sessionId: number; orbitId: string; preview: OrbitPlacementPreview } | null>>
    entitySession: Readonly<Ref<EntityInspectorSession | null>>
  },
  continuousMap?: Readonly<Ref<boolean>>,
) {
  const clusterMapRef = shallowRef<MapNavigationHandle | null>(null)
  const systemMapRef = shallowRef<SystemMapHandle | null>(null)
  const placementMapRef = computed<MapNavigationHandle | null>(() => {
    if (store.activeView === 'system') return systemMapRef.value
    return continuousMap?.value ? clusterMapRef.value : null
  })
  const editingGestureActive = ref(false)
  const searchContextChangeRequestId = ref<number | null>(null)
  function setEditingGestureActive(active: boolean): void {
    editingGestureActive.value = active
  }
  const activeMapKey = computed(() => {
    const clusterId = workspace.value?.cluster.id
    if (!clusterId) return null
    if (store.activeView === 'cluster') return `cluster:${clusterId}`
    return store.selectedSystemId ? `system:${clusterId}:${store.selectedSystemId}` : null
  })
  watch(activeMapKey, () => { editingGestureActive.value = false }, { flush: 'sync' })
  const initialViewport = computed(() => {
    const key = activeMapKey.value
    return key ? store.visits[key]?.viewport ?? null : null
  })
  const zoomLevel = computed(() => (initialViewport.value?.k ?? 1) * 100)
  const minimumZoomScale = computed(() => {
    const minimum = activeMapHandle()?.getMinimumZoomScale?.() ?? MAP_ZOOM_MIN_SCALE
    return Number.isFinite(minimum) && minimum > 0 && minimum <= MAP_ZOOM_MAX_SCALE
      ? minimum
      : MAP_ZOOM_MIN_SCALE
  })
  const minimumZoomLevel = computed(() => minimumZoomScale.value * 100)

  let appliedOrbitPreview: { map: MapNavigationHandle; orbitId: string; systemId: string } | null = null
  watch(
    [placementMapRef, previews.orbitPlacementPreview, () => store.activeView, () => store.selectedSystemId,
      () => store.inspectedTarget, previews.entitySession],
    ([map, preview, view, selectedSystemId, inspectedTarget, session]) => {
      const systemId = view === 'cluster'
        ? inspectedTarget?.kind === 'object' || inspectedTarget?.kind === 'orbit' || inspectedTarget?.kind === 'system'
          ? inspectedTarget.systemId
          : null
        : selectedSystemId
      const activePreview = preview !== null
        && (view === 'system' || (continuousMap?.value === true && view === 'cluster'))
        && session?.kind === 'orbit'
        && session.id === preview.sessionId
        && session.systemId === systemId
        ? preview
        : null
      if (appliedOrbitPreview && (appliedOrbitPreview.map !== map
        || !activePreview || appliedOrbitPreview.orbitId !== activePreview.orbitId
        || appliedOrbitPreview.systemId !== systemId)) {
        appliedOrbitPreview.map.setOrbitPlacementPreview?.(appliedOrbitPreview.orbitId, null, appliedOrbitPreview.systemId)
        appliedOrbitPreview = null
      }
      if (map && activePreview) {
        map.setOrbitPlacementPreview?.(activePreview.orbitId, activePreview.preview, systemId ?? undefined)
        if (systemId) appliedOrbitPreview = { map, orbitId: activePreview.orbitId, systemId }
      }
    },
    { flush: 'post', immediate: true },
  )
  onBeforeUnmount(() => {
    editingGestureActive.value = false
    appliedOrbitPreview?.map.setOrbitPlacementPreview?.(appliedOrbitPreview.orbitId, null, appliedOrbitPreview.systemId)
    appliedOrbitPreview = null
  })

  function activeMapHandle(): MapNavigationHandle | null {
    return store.activeView === 'cluster' ? clusterMapRef.value : systemMapRef.value
  }

  function selectionForActiveMap(): MapVisitSelection {
    if (store.activeView === 'cluster') {
      if (store.clusterSelectedSystemId) {
        return {
          kind: 'system',
          id: store.clusterSelectedSystemId,
          inspect: store.inspectedClusterSystemId === store.clusterSelectedSystemId,
        }
      }
      if (store.selectedRouteId) return { kind: 'route', id: store.selectedRouteId }
      return { kind: 'none' }
    }
    if (store.selectedObjectId) return { kind: 'object', id: store.selectedObjectId }
    if (store.selectedOrbitId) return { kind: 'orbit', id: store.selectedOrbitId }
    return { kind: 'none' }
  }

  function validVisitSelection(key: string, selection: MapVisitSelection): MapVisitSelection {
    const currentWorkspace = workspace.value
    if (!currentWorkspace) return { kind: 'none' }
    const systemId = key.startsWith('system:') ? key.slice(key.lastIndexOf(':') + 1) : null
    if (selection.kind === 'system') {
      return key.startsWith('cluster:')
        && currentWorkspace.cluster.systems.some(system => system.id === selection.id)
        ? selection
        : { kind: 'none' }
    }
    if (selection.kind === 'route') {
      return key.startsWith('cluster:')
        && currentWorkspace.cluster.routes.some(route => route.id === selection.id)
        ? selection
        : { kind: 'none' }
    }
    if (selection.kind === 'object') {
      const system = currentWorkspace.cluster.systems.find(candidate => candidate.id === systemId)
      return system?.objects.some(object => object.id === selection.id) ? selection : { kind: 'none' }
    }
    if (selection.kind === 'orbit') {
      const system = currentWorkspace.cluster.systems.find(candidate => candidate.id === systemId)
      return system?.orbits.some(orbit => orbit.id === selection.id) ? selection : { kind: 'none' }
    }
    return selection
  }

  function rememberCurrent(key: string, viewport: MapViewport): void {
    const visit: MapVisitMemory = { viewport, selection: selectionForActiveMap() }
    store.rememberVisit(key, visit, activeMapKey.value ?? undefined)
  }

  /** Captures the current camera and selection before an accepted context change. */
  function captureActiveMap(): void {
    const key = activeMapKey.value
    if (!key) return
    const viewport = activeMapHandle()?.getViewport() ?? store.visits[key]?.viewport ?? { x: 0, y: 0, k: 1 }
    rememberCurrent(key, viewport)
  }

  /** Holds map visit writes while Search temporarily mounts a different destination context. */
  function beginSearchContextChange(requestId: number): SearchContextChangeLease {
    searchContextChangeRequestId.value = requestId
    let finished = false
    return {
      finish(outcome: SearchContextChangeOutcome): void {
        if (finished) return
        finished = true
        if (searchContextChangeRequestId.value !== requestId) return
        searchContextChangeRequestId.value = null
        if (outcome === 'accepted') captureActiveMap()
      },
    }
  }

  /** Accepts viewport feedback only from the still-active map context. */
  function recordViewport(key: string, viewport: MapViewport): void {
    if (searchContextChangeRequestId.value !== null) return
    const currentWorkspace = workspace.value
    if (!currentWorkspace || key !== activeMapKey.value) return
    if (key.startsWith('system:')) {
      const [clusterId, systemId] = key.slice('system:'.length).split(':')
      if (clusterId !== currentWorkspace.cluster.id
        || !currentWorkspace.cluster.systems.some(system => system.id === systemId)) return
    } else if (key !== `cluster:${currentWorkspace.cluster.id}`) {
      return
    }
    if (![viewport.x, viewport.y, viewport.k].every(Number.isFinite)) return
    rememberCurrent(key, {
      x: viewport.x,
      y: viewport.y,
      k: Math.max(minimumZoomScale.value, Math.min(MAP_ZOOM_MAX_SCALE, viewport.k)),
    })
  }

  function setViewportPercentage(percentage: number): void {
    const map = activeMapHandle()
    if (!map || !Number.isFinite(percentage)) return
    map.dismissSearchLocator?.()
    map.noteManualCameraInteraction?.()
    const viewport = map.getViewport()
    map.setViewport({ ...viewport, k: Math.max(minimumZoomScale.value, Math.min(MAP_ZOOM_MAX_SCALE, percentage / 100)) })
  }

  function fitActiveMap(): void { activeMapHandle()?.fitMap() }
  function centerInspectedTarget(): boolean {
    const target = store.inspectedTarget
    if (!target) return false
    return activeMapHandle()?.centerInspectedTarget?.(target) ?? false
  }
  function zoomActiveMap(factor: number): void { activeMapHandle()?.zoomBy(factor) }
  function panActiveMap(dx: number, dy: number): void { activeMapHandle()?.panBy(dx, dy) }
  function revealHistoryTarget(target: MapHistoryTarget): boolean {
    return activeMapHandle()?.revealHistoryTarget?.(target) ?? false
  }
  /** Reveal an accepted creation after the renderer receives it, without changing selection or panels. */
  async function revealCreatedTarget(target: MapHistoryTarget): Promise<void> {
    const map = activeMapHandle()
    const currentWorkspace = workspace.value
    const mapKey = activeMapKey.value
    await nextTick()
    if (map !== activeMapHandle() || workspace.value !== currentWorkspace || activeMapKey.value !== mapKey) return
    map?.revealHistoryTarget?.(target)
  }
  function focusActiveMap(): void { activeMapHandle()?.focusMap?.() }

  function pruneVisits(normalizeSelection: (key: string, selection: MapVisitSelection) => MapVisitSelection): void {
    const currentWorkspace = workspace.value
    if (!currentWorkspace) {
      store.pruneVisits([], normalizeSelection)
      return
    }
    const systemIds = new Set(currentWorkspace.cluster.systems.map(system => system.id))
    const validKeys = Object.keys(store.visits).filter((key) => {
      const clusterPrefix = `cluster:${currentWorkspace.cluster.id}`
      const systemPrefix = `system:${currentWorkspace.cluster.id}:`
      if (key === clusterPrefix) return true
      if (!key.startsWith(systemPrefix)) return false
      return systemIds.has(key.slice(systemPrefix.length))
    })
    store.pruneVisits(validKeys, normalizeSelection)
  }

  return {
    clusterMapRef,
    systemMapRef,
    placementMapRef,
    activeMapKey,
    searchContextChangeRequestId,
    editingGestureActive,
    setEditingGestureActive,
    initialViewport,
    zoomLevel,
    minimumZoomLevel,
    selectionForActiveMap,
    validVisitSelection,
    captureActiveMap,
    beginSearchContextChange,
    recordViewport,
    pruneVisits,
    setViewportPercentage,
    fitActiveMap,
    centerInspectedTarget,
    zoomActiveMap,
    panActiveMap,
    revealHistoryTarget,
    revealCreatedTarget,
    focusActiveMap,
  }
}
