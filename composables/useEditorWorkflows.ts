import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { EditorWorkflowOptions, EntityCommand, ObjectInspectorFocusRequest } from './editor-workflows/types'
import { useEditorUiStore } from '../stores/editor-ui'
import { useClusterSystemPlacement } from './editor-workflows/useClusterSystemPlacement'
import { useClusterWorkflows } from './editor-workflows/useClusterWorkflows'
import { useChartNamesSession } from './editor-workflows/useChartNamesSession'
import { useContinuousOrbitAdjustments } from './editor-workflows/continuous-orbit-adjustments'
import { draftPlacementGuard } from './editor-workflows/draft-placement-guards'
import { useEditorMapControls } from './editor-workflows/useEditorMapControls'
import { useEditorNavigation } from './editor-workflows/useEditorNavigation'
import { useEditorTransitions } from './editor-workflows/useEditorTransitions'
import { useEditorViewport } from './editor-workflows/useEditorViewport'
import { useEntityInspectorSession } from './editor-workflows/useEntityInspectorSession'
import { useFieldDefinitionWorkflows } from './editor-workflows/useFieldDefinitionWorkflows'
import { useMapInteractionCoordinator } from './editor-workflows/useMapInteractionCoordinator'
import { useMapWorkflows } from './editor-workflows/useMapWorkflows'
import { useRouteObjectPlacement, type RouteObjectPlacementRequest } from './editor-workflows/useRouteObjectPlacement'
import { useRouteObjectInspectorSession } from './editor-workflows/useRouteObjectInspectorSession'
import { useRouteInspectorSession } from './editor-workflows/useRouteInspectorSession'
import { useSystemCreationWorkflows } from './editor-workflows/useSystemCreationWorkflows'
import { useSystemObjectPlacement } from './editor-workflows/useSystemObjectPlacement'
import { useUnresolvedExitPlacement } from './editor-workflows/useUnresolvedExitPlacement'
import { useOrbitCenterPlacement } from './editor-workflows/useOrbitCenterPlacement'
import { usePreparedDiscoveryWorkflows } from './editor-workflows/usePreparedDiscoveryWorkflows'
import { usePublicationWorkflows } from './editor-workflows/usePublicationWorkflows'
import { useSelectedObjectDrag } from './editor-workflows/selected-object-drag'
import { searchWorkspace } from '../utils/workspace-search'
import { usePublicationMenu } from './usePublicationMenu'
import type { MapContextMenuRequest } from './editor-workflows/publication-types'
import type { SearchResult } from '../utils/workspace-search'
import { useWardenFilterCriteria } from './useWardenFilterCriteria'
import { useSystemObjectTransferWorkflow } from './editor-workflows/useSystemObjectTransferWorkflow'
import { resolveSystemObjectHistoryTarget } from '../domain/workspace'
import type { CatalogueObjectTransferReview, SystemObjectTransferReview } from '../domain/workspace'
import type { SystemObjectTransferIntent } from './editor-workflows/system-object-transfer-types'

type EditorWorkflowsOptions = EditorWorkflowOptions & {
  /** Rechecks page-owned modal and keyboard focus owners before restoring a menu opener. */
  annotations?: Parameters<typeof useEditorTransitions>[0]['annotation']
  canRestorePublicationFocus?: (request: MapContextMenuRequest) => boolean
  /** Announces that Search removed criteria invalidated by a Field or choice change. */
  onSearchFiltersInvalidated?: () => void
  /** Announces that the map removed criteria invalidated by a Field or choice change. */
  onMapFiltersInvalidated?: () => void
  /** Announces the applied Orbit radii adjustment caused by a new host minimum. */
  onOrbitRadiiIncreased?: (minimum: number) => void
}

/** Composes editor features around the page's single workspace writer and shared transient UI store. */
export function useEditorWorkflows(options: EditorWorkflowsOptions) {
  const { workspace, saveState, saveError, mutations, initializeWorkspace } = options
  const store = useEditorUiStore()
  const editorError = ref('')
  const workspaceContextId = computed(() => {
    const current = workspace.value
    return current ? `${current.id}:${current.cluster.id}` : null
  })

  watch(workspaceContextId, contextId => {
    if (store.workspaceId !== contextId) {
      store.reset(contextId)
    }
  }, { immediate: true, flush: 'sync' })
  const filterCriteria = useWardenFilterCriteria({
    workspace,
    store,
    onMapFiltersInvalidated: options.onMapFiltersInvalidated,
    onSearchFiltersInvalidated: options.onSearchFiltersInvalidated,
  })
  onBeforeUnmount(() => store.reset(null))

  const entity = useEntityInspectorSession({ workspace, mutations })
  const routeObject = useRouteObjectInspectorSession({
    workspace,
    mutations,
    isSelected: (routeId, objectId) => store.activeView === 'cluster'
      && store.inspectedTarget?.kind === 'route-object'
      && store.inspectedTarget.routeId === routeId && store.inspectedTarget.objectId === objectId,
  })
  const hasModifiedInspector = computed(() => entity.hasModifiedEntitySession.value || routeObject.hasModified.value)
  const activeInspectorSession = computed(() => routeObject.session.value ?? entity.entitySession.value)
  const collectiveMoveError = ref('')
  const route = useRouteInspectorSession({ workspace, mutations })
  const selectedSystemForChart = computed(() => workspace.value?.cluster.systems.find(system => system.id === store.selectedSystemId))
  const orbitAdjustments = useContinuousOrbitAdjustments({
    history: mutations,
    onAutomaticCompletion: (result) => {
      if (result.status === 'rejected') editorError.value = result.message
    },
  })
  watch(workspaceContextId, () => orbitAdjustments.reset(), { flush: 'sync' })

  async function beforeWorkspaceOperation(): Promise<boolean> {
    if (mutations.getStatus().isBusy && !mutations.getStatus().hasPendingGroup) {
      editorError.value = 'Finish the current workspace operation before starting another action.'
      return false
    }
    const result = await orbitAdjustments.beforeOperation()
    if (result.status === 'rejected') {
      editorError.value = result.message
      return false
    }
    if (result.status === 'applied') void result.durable.catch(() => undefined)
    return true
  }

  const charts = useChartNamesSession({
    workspace,
    saveState,
    saveError,
    initializeWorkspace,
    mutations,
    selectedSystem: selectedSystemForChart,
    beforeWorkspaceOperation,
  })

  /** A detached, read-only Warden view composed from the applied snapshot and current edit sessions. */
  const wardenDraftWorkspace = computed(() => {
    const applied = workspace.value
    if (!applied) return null
    let projected = applied
    for (const projectDraft of [entity.projectDraft, route.projectDraft, charts.projectDraft]) {
      const next = projectDraft(projected)
      if (next) projected = next
    }
    return projected === applied ? null : projected
  })
  const placementGuard = computed(() => {
    const applied = workspace.value
    const draft = wardenDraftWorkspace.value
    const ownerId = entity.entitySession.value?.systemId ?? selectedSystemForChart.value?.id
    const system = applied?.cluster.systems.find(candidate => candidate.id === ownerId)
    const projected = draft?.cluster.systems.find(candidate => candidate.id === system?.id)
    if (!applied || !draft || !system || !projected) return null
    if (projected === system && applied.layout === draft.layout) return null
    return draftPlacementGuard(system, applied.layout, projected, draft.layout)
  })
  function isEntityCommandBlocked(command: EntityCommand): boolean {
    return entity.isEntityCommandBlocked(command) || (placementGuard.value?.(command) ?? false)
  }

  async function applyEntitySession(sessionId?: number, onApplied?: () => void): Promise<boolean> {
    const routeDraft = routeObject.session.value
    if (routeDraft && (sessionId === undefined || sessionId === routeDraft.id)) {
      return await beforeWorkspaceOperation() && await routeObject.apply(routeDraft.id, onApplied)
    }
    const submittedSession = entity.entitySession.value
    const expectedId = sessionId ?? submittedSession?.id
    if (!submittedSession || expectedId !== submittedSession.id) return false
    const startingError = editorError.value
    if (!await beforeWorkspaceOperation()) return false
    if (entity.entitySession.value?.id !== expectedId) return false
    const applied = await entity.applyEntitySession(expectedId, onApplied)
    if (applied && editorError.value === startingError) editorError.value = ''
    return applied
  }

  function discardEntitySession(sessionId?: number): void {
    const routeDraft = routeObject.session.value
    if (routeDraft && (sessionId === undefined || sessionId === routeDraft.id)) {
      routeObject.discard(routeDraft.id)
      return
    }
    const active = entity.entitySession.value
    if (!active || (sessionId !== undefined && active.id !== sessionId)) return
    entity.discardEntitySession(active.id)
    if (entity.entitySession.value === null) editorError.value = ''
  }

  async function applyRouteSession(sessionId: number, onApplied?: () => void): Promise<boolean> {
    if (route.routeSession.value?.id !== sessionId) return false
    const startingError = editorError.value
    if (!await beforeWorkspaceOperation()) return false
    if (route.routeSession.value?.id !== sessionId) return false
    const applied = await route.applyRouteSession(sessionId, onApplied)
    if (applied && editorError.value === startingError) editorError.value = ''
    return applied
  }

  function discardRouteSession(sessionId?: number): void {
    const active = route.routeSession.value
    if (!active || (sessionId !== undefined && active.id !== sessionId)) return
    route.discardRouteSession(active.id)
    if (route.routeSession.value === null) editorError.value = ''
  }

  const transitions = useEditorTransitions({
    annotation: options.annotations,
    chart: charts,
    entity: {
      session: activeInspectorSession,
      hasModified: hasModifiedInspector,
      apply: applyEntitySession,
      discard: discardEntitySession,
    },
    route: {
      session: route.routeSession,
      hasModified: route.hasModifiedRouteSession,
      apply: applyRouteSession,
      discard: discardRouteSession,
    },
    clearEditorError: () => { editorError.value = '' },
    beforeWorkspaceOperation,
  })
  const preparedDiscoveries = usePreparedDiscoveryWorkflows({ workspace, mutations, transitions })
  const publicationCommands = usePublicationWorkflows({
    workspace,
    store,
    mutations,
    transitions,
    routeSharing: {
      session: route.routeSession,
      sessionGeneration: route.sessionGeneration,
      beforeWorkspaceOperation,
    },
    setError: message => { editorError.value = message },
  })
  const mapControls = useEditorMapControls(workspace, store, {
    orbitPlacementPreview: entity.orbitPlacementPreview,
    entitySession: entity.entitySession,
  }, options.continuousMap)
  const viewport = useEditorViewport(store)
  const navigation = useEditorNavigation({
    workspace,
    continuousMap: options.continuousMap,
    waitForSearchPresentation: options.waitForSearchPresentation,
    captureAddCleanup: () => {
      const clearSystemCreation = systemCreation.captureSearchContextCleanup()
      const clearClusterAdd = clusterSystemPlacement.captureSearchContextCleanup()
      return () => {
        clearSystemCreation?.()
        clearClusterAdd?.()
      }
    },
    store,
    mapControls,
    chart: charts,
    transitions,
    viewport,
    entity: { ...entity, isEntityCommandBlocked },
    route,
    hasActiveMapEdit: () => routeObject.session.value !== null || orbitAdjustments.hasPendingPreview.value,
    editorError,
    beforeWorkspaceOperation,
  })
  const appliedRevision = computed(() => options.appliedRevision?.value ?? 0)

  function revealTransferredObject(objectId: string): void {
    const currentWorkspace = workspace.value
    if (!currentWorkspace) return
    const target = resolveSystemObjectHistoryTarget(currentWorkspace, objectId)
    if (!target) return
    const revealCamera = async (): Promise<void> => {
      await nextTick()
      if (workspace.value !== currentWorkspace) return
      mapControls.revealHistoryTarget(target)
    }
    if (options.continuousMap?.value) {
      void navigation.inspectContinuousTarget({
        kind: 'object',
        systemId: target.systemId,
        objectId: target.id,
      }).then(accepted => accepted ? revealCamera() : undefined)
      return
    }
    void navigation.selectSystem(target.systemId).then(async () => {
      if (workspace.value !== currentWorkspace || store.activeView !== 'system'
        || store.selectedSystemId !== target.systemId) return
      await navigation.selectObject(target.id, true, { leaveChart: false })
      await revealCamera()
    })
  }

  function dropAffectsRouteDraft(review: SystemObjectTransferReview): boolean {
    // Transfer removes these points from their source system, the same dependency
    // change a route draft must resolve before deleting an endpoint.
    return route.isRouteCommandBlocked({
      kind: 'deletion',
      target: { kind: 'object', systemId: review.request.sourceSystemId, objectId: review.request.rootObjectId },
      affectedObjectIds: review.branch.objectIds,
      affectedRouteIds: review.detachedRouteAttachments.map(attachment => attachment.routeId),
    })
  }

  const routeTransferReview = shallowRef<CatalogueObjectTransferReview | null>(null)
  let settleRouteTransferReview: ((accepted: boolean) => void) | undefined

  function resolveRouteTransferReview(accepted: boolean): void {
    const settle = settleRouteTransferReview
    settleRouteTransferReview = undefined
    routeTransferReview.value = null
    settle?.(accepted)
  }

  onBeforeUnmount(() => resolveRouteTransferReview(false))
  watch(workspaceContextId, () => resolveRouteTransferReview(false), { flush: 'sync' })

  const applyRouteLanding = useRouteObjectPlacement({
    workspace, mutations, getRevision: () => appliedRevision.value,
    beforeWorkspaceOperation, editorError,
    resolveBeforeTransfer: (proposal, ownsTransfer, onDraftApplied) => {
      const affectedRouteIds = proposal.detachedRouteAttachments.map(attachment => attachment.routeId)
      const source = proposal.request.source
      const routeDraftBlocks = source.kind === 'system' && route.isRouteCommandBlocked({
        kind: 'deletion',
        target: { kind: 'object', systemId: source.systemId, objectId: proposal.request.rootObjectId },
        affectedObjectIds: proposal.branch.objectIds,
        affectedRouteIds,
      })
      const routeObjectSessionMoves = routeObject.session.value
        && proposal.branch.objectIds.includes(routeObject.session.value.targetId)
      return transitions.resolveTransition({
        leaveChart: false,
        leaveEntitySession: entity.wouldInvalidateEntitySession(proposal.previewWorkspace) || Boolean(routeObjectSessionMoves),
        leaveRouteSession: routeDraftBlocks,
        onDraftApplied,
      }, ownsTransfer)
    },
    reviewTransfer: proposal => {
      if (routeTransferReview.value) return Promise.resolve(false)
      routeTransferReview.value = proposal
      return new Promise(resolve => { settleRouteTransferReview = resolve })
    },
    onTransferred: ({ request }) => {
      const { landing, rootObjectId } = request
      if (landing.kind === 'route') void navigation.inspectRouteObject(landing.routeId, rootObjectId)
      else void navigation.inspectContinuousTarget({ kind: 'object', systemId: landing.systemId, objectId: rootObjectId })
    },
  })

  function placeRouteObject(request: RouteObjectPlacementRequest, ownsRequest: () => boolean): Promise<boolean> {
    const navigationStamp = store.inspectedTarget
    const mode = store.mapMode
    return applyRouteLanding(request, () => store.activeView === 'cluster' && options.continuousMap?.value === true
      && ownsRequest() && (request.kind !== 'move' || routeObject.session.value?.targetId !== request.objectId)
      && (request.kind !== 'transfer' || (store.inspectedTarget === navigationStamp && store.mapMode === mode)))
  }

  const systemTransfer = useSystemObjectTransferWorkflow({
    workspace,
    appliedRevision,
    history: mutations,
    resolveBeforeTransfer: () => transitions.resolveTransition(),
    resolveBeforeDrop: (review, ownsDrop, onDraftApplied) => transitions.resolveTransition({
      leaveChart: false,
      leaveEntitySession: entity.wouldInvalidateEntitySession(review.previewWorkspace),
      leaveRouteSession: dropAffectsRouteDraft(review),
      onDraftApplied,
    }, ownsDrop),
    canApplyDrop: review => !entity.wouldInvalidateEntitySession(review.previewWorkspace) && !dropAffectsRouteDraft(review),
    captureDropInspection: ({ request, branch }) => {
      const inspected = store.inspectedTarget
      if ((inspected?.kind !== 'object' && inspected?.kind !== 'orbit') || inspected.systemId !== request.sourceSystemId) return
      const movesWithBranch = inspected.kind === 'object'
        ? branch.objectIds.includes(inspected.objectId)
        : branch.orbitIds.includes(inspected.orbitId)
      if (!movesWithBranch) return
      const target = { ...inspected, systemId: request.destinationSystemId }
      return () => { void navigation.inspectContinuousTarget(target, false) }
    },
    beforeWorkspaceOperation,
    prepareDestinationMap: async (systemId, isCurrent) => {
      if (!isCurrent()) return false
      if (options.continuousMap?.value) {
        if (!await navigation.inspectContinuousTarget({ kind: 'system', systemId }, false, isCurrent)) return false
      } else {
        await navigation.selectSystem(systemId)
        if (!isCurrent() || store.activeView !== 'system' || store.selectedSystemId !== systemId) return false
      }
      if (!isCurrent()) return false
      if (viewport.isCompactViewport.value) store.setCompactPanel(null)
      await nextTick()
      const map = mapControls.placementMapRef.value
      if (!map || !map.whenReady || !await map.whenReady() || !isCurrent()
        || !map.isSystemTransferDestination?.(systemId)) return false
      return map.frameSystemTransferDestination?.(systemId) ?? false
    },
    hasDestinationGeometryDraft: systemId => entity.entitySession.value?.systemId === systemId
      || orbitAdjustments.preview.value?.identity.systemId === systemId,
    captureDestinationMapOwner: systemId => {
      const map = mapControls.placementMapRef.value
      return map?.isSystemTransferDestination?.(systemId)
        ? map.captureSystemTransferMapOwner?.(systemId) ?? null
        : null
    },
    isDestinationMapOwnerCurrent: (systemId, owner) => {
      const map = mapControls.placementMapRef.value
      return map?.isSystemTransferDestination?.(systemId) === true
        && map.isSystemTransferMapOwnerCurrent?.(systemId, owner) === true
    },
    onApplied: target => revealTransferredObject(target.rootObjectId),
  })
  watch(workspaceContextId, () => systemTransfer.dispose(), { flush: 'sync' })
  watch(systemTransfer.lastError, error => { if (error) editorError.value = error })
  onBeforeUnmount(() => systemTransfer.dispose())
  const publicationMenu = usePublicationMenu({
    workspace,
    store,
    continuousMap: options.continuousMap,
    canRestoreFocus: options.canRestorePublicationFocus,
    prepareContextObjectSelection: navigation.selectContextObject,
  })
  const searchOpen = computed({
    get: () => store.searchOpen,
    set: (open: boolean) => store.setSearchOpen(open),
  })
  const searchQuery = computed({
    get: () => store.searchQuery,
    set: (query: string) => store.setSearchQuery(query),
  })
  const searchResults = computed<SearchResult[]>(() => workspace.value
    ? searchWorkspace(workspace.value, searchQuery.value, filterCriteria.search.criteria.value)
    : [])

  function resetSearch(): void {
    store.resetSearch()
    filterCriteria.clearSearchNotice()
  }

  const fields = useFieldDefinitionWorkflows({
    workspace,
    mutations,
    resolveTransition: transitions.resolveTransition,
    isEntityCommandBlocked: navigation.isEntityCommandBlocked,
    beforeWorkspaceOperation,
  })
  const map = useMapWorkflows({
    workspace,
    mutations,
    systemMapRef: mapControls.placementMapRef,
    continuousMap: options.continuousMap,
    resolveTransition: transitions.resolveTransition,
    beginObjectSession: entity.beginObjectSession,
    beginOrbitSession: entity.beginOrbitSession,
    isEntityCommandBlocked: navigation.isEntityCommandBlocked,
    createCommittedPositionAppliedHandler: entity.createCommittedPositionAppliedHandler,
    createCommittedOrbitCenterAppliedHandler: entity.createCommittedOrbitCenterAppliedHandler,
    onOrbitRadiiIncreased: options.onOrbitRadiiIncreased,
    onEntityCreated: mapControls.revealCreatedTarget,
    editorError,
    orbitAdjustments,
    beforeWorkspaceOperation,
  })
  const move = useSelectedObjectDrag({
    workspace,
    appliedRevision: options.appliedRevision,
    mutations,
    isEntityCommandBlocked: navigation.isEntityCommandBlocked,
    createCommittedPositionAppliedHandler: entity.createCommittedPositionAppliedHandler,
    error: collectiveMoveError,
    beforeWorkspaceOperation,
  })
  const objectInspectorFocusRequest = ref<ObjectInspectorFocusRequest | null>(null)
  let objectInspectorFocusSequence = 0
  const systemCreation = useSystemCreationWorkflows({
    onEntityCreated: mapControls.revealCreatedTarget,
    workspace,
    systemMapRef: mapControls.systemMapRef,
    mutations,
    isEntityCommandBlocked: navigation.isEntityCommandBlocked,
    resolveObjectCreationTransition: () => transitions.resolveTransition({ leaveChart: false }),
    beforeWorkspaceOperation,
    isSearchContextChangeHeld: navigation.isSearchContextChangeHeld,
    onObjectCreated: async (objectId) => {
      await navigation.selectObject(objectId, !viewport.isCompactViewport.value, { leaveChart: false })
      if (store.activeView !== 'system' || store.selectedObjectId !== objectId) return
      await map.beginObjectEdit()
      const session = entity.entitySession.value
      if (session?.kind !== 'object' || session.targetId !== objectId
        || store.selectedObjectId !== objectId || !viewport.inspectorPanelVisible.value) return
      objectInspectorFocusSequence += 1
      objectInspectorFocusRequest.value = { id: objectInspectorFocusSequence, objectId }
    },
  })
  const systemObjectPlacement = useSystemObjectPlacement({
    workspace,
    creationActive: computed(() => systemCreation.creationSession.value !== null),
    systemMapRef: mapControls.placementMapRef,
    continuousMap: options.continuousMap,
    mutations,
    isEntityCommandBlocked: navigation.isEntityCommandBlocked,
    beforeWorkspaceOperation,
    createCommittedPositionAppliedHandler: entity.createCommittedPositionAppliedHandler,
  })
  const unresolvedExitPlacement = useUnresolvedExitPlacement({
    workspace,
    selectedRouteId: computed(() => store.selectedRouteId),
    clusterMapRef: mapControls.clusterMapRef,
    mutations,
    beforeWorkspaceOperation,
  })
  const orbitCenterPlacement = useOrbitCenterPlacement({
    workspace,
    creationActive: computed(() => systemCreation.creationSession.value !== null),
    systemMapRef: mapControls.placementMapRef,
    continuousMap: options.continuousMap,
    isEntityCommandBlocked: navigation.isEntityCommandBlocked,
    moveOrbitCenter: map.moveMapOrbitCenter,
  })
  const clusterSystemPlacement = useClusterSystemPlacement({
    workspace,
    continuousMap: options.continuousMap,
    clusterMapRef: mapControls.clusterMapRef,
    mutations,
    beforeWorkspaceOperation,
  })
  watch([() => store.activeView, () => store.selectedSystemId], () => {
    if (navigation.isSearchContextChangeHeld()) return
    if (systemCreation.creationSession.value) systemCreation.quitAdd()
    if (clusterSystemPlacement.clusterAddType.value) clusterSystemPlacement.quitClusterAdd()
  }, { flush: 'sync' })
  watch(route.routeSession, session => {
    if (!session && clusterSystemPlacement.clusterAddType.value === 'route') {
      clusterSystemPlacement.quitClusterAdd()
    }
  }, { flush: 'sync' })

  const cluster = useClusterWorkflows({
    workspace,
    mutations,
    continuousMap: options.continuousMap,
    editingGestureActive: mapControls.editingGestureActive,
    onDeletionApplied: plan => {
      navigation.cleanupAfterDeletion(plan)
      systemCreation.pruneTargetsAfterDeletion(plan)
    },
    saveState,
    chartNamesDialogOpen: transitions.chartNamesDialogOpen,
    fieldDefinitionDialogOpen: fields.fieldDefinitionDialogOpen,
    beginRouteSession: route.beginRouteSession,
    routeSession: route.routeSession,
    armRouteAdd: clusterSystemPlacement.armRouteAdd,
    resolveTransition: transitions.resolveTransition,
    isEntityDraftCommandBlocked: command => {
      const active = routeObject.session.value
      return entity.isEntityCommandBlocked(command)
        || (command.kind === 'deletion' && !!active && !!command.affectedObjectIds?.includes(active.targetId))
    },
    isRouteCommandBlocked: route.isRouteCommandBlocked,
    isChartDraftTarget: navigation.isChartDraftTarget,
    editorError,
    beforeWorkspaceOperation,
  })
  const interactions = useMapInteractionCoordinator({
    workspace,
    store,
    selectedSystem: navigation.selectedSystem,
    entity,
    navigation,
    placement: systemObjectPlacement,
    creation: systemCreation,
    viewport,
    beginOrbitEdit: map.beginOrbitEdit,
    continuousMap: options.continuousMap,
  })

  const historyGuards = computed(() => {
    if (systemTransfer.session.value) return systemTransfer.session.value.placingOnMap
      ? 'Finish or cancel the transfer map placement first.'
      : 'Apply or cancel the open transfer review first.'
    if (routeTransferReview.value) return 'Apply or cancel the open transfer review first.'
    if (hasModifiedInspector.value) return 'Apply or discard the modified Inspector draft first.'
    if (route.hasModifiedRouteSession.value) return 'Apply or discard the modified Jump Route draft first.'
    if (charts.hasChangedNames.value) return 'Apply or discard the modified Jump Cluster details draft first.'
    if (fields.hasModifiedFieldDefinitionsSession.value) return 'Apply or discard the modified Fields draft first.'
    if (transitions.transitionGuard.value) return 'Finish the pending draft decision first.'
    if (fields.hasPendingHistoryDecision.value) return 'Finish the pending Fields review or decision first.'
    if (route.hasPendingHistoryChoice.value) return 'Finish choosing the Jump Route endpoints first.'
    if (entity.hasPendingHistoryChoice.value) return 'Finish choosing the Orbit placement first.'
    if (systemCreation.hasPendingHistoryInput.value) return 'Finish or cancel the object or Orbit placement first.'
    if (clusterSystemPlacement.clusterAddType.value === 'route' || route.routeSession.value?.routeId === null) {
      return 'Finish or cancel the current Cluster route action first.'
    }
    if (clusterSystemPlacement.hasPendingHistoryInput.value) return 'Finish or restore the pending Cluster placement inputs first.'
    if (clusterSystemPlacement.clusterSystemMovePreview.value) return 'Confirm or cancel the pending system-move preview first.'
    if (clusterSystemPlacement.clusterSystemMapMoveTargeting.value) return 'Finish or cancel the current system move first.'
    if (systemObjectPlacement.systemObjectMoveCandidateRequest.value !== 0
      && systemObjectPlacement.systemObjectMoveCandidates.value.length) {
      return 'Choose or cancel the pending object-placement target first.'
    }
    if (systemObjectPlacement.hasPendingHistoryInput.value) return 'Finish or restore the pending object-placement inputs first.'
    if (systemObjectPlacement.systemObjectMovePreview.value) return 'Confirm or cancel the pending object-move preview first.'
    if (systemObjectPlacement.systemObjectMapMoveTargeting.value) return 'Finish or cancel the current object move first.'
    if (unresolvedExitPlacement.preview.value) return 'Confirm or cancel the unresolved-exit preview first.'
    if (orbitCenterPlacement.orbitCenterMovePreview.value || orbitCenterPlacement.orbitCenterMapMoveTargeting.value) {
      return 'Confirm or cancel the Orbit-center move first.'
    }
    if (entity.orbitPlacementPreview.value) return 'Finish or cancel the pending Orbit-placement preview first.'
    if (cluster.deletionReview.value) return 'Finish or cancel the open map-deletion review first.'
    if (mapControls.editingGestureActive.value) return 'Finish the active map gesture first.'
    return null
  })

  function endCleanHistorySessions(): void {
    charts.endCleanHistorySession()
    entity.endCleanHistorySession()
    if (!routeObject.hasModified.value) routeObject.discard()
    route.endCleanHistorySession()
    fields.endCleanHistorySession()
  }

  /** Ends editor-owned drafts, reviews and targeting only after a complete replacement is durable. */
  function resetForWorkspaceReplacement(): void {
    systemTransfer.dispose()
    resolveRouteTransferReview(false)
    transitions.cancelPendingTransition()
    const chartSession = charts.session.value
    if (chartSession) charts.discard(chartSession.id)
    const entitySession = entity.entitySession.value
    if (entitySession) entity.discardEntitySession(entitySession.id)
    routeObject.discard()
    const routeSession = route.routeSession.value
    if (routeSession) route.discardRouteSession(routeSession.id)
    fields.resetForWorkspaceReplacement()
    cluster.cancelDeletionReview()
    systemCreation.cancelCreationPreview()
    systemCreation.cancelOrbitDrag()
    systemCreation.quitAdd()
    systemObjectPlacement.cancelSystemObjectMovePreview()
    clusterSystemPlacement.cancelSystemMovePreview()
    clusterSystemPlacement.quitClusterAdd()
    unresolvedExitPlacement.cancel()
    orbitCenterPlacement.cancelOrbitCenterMove(false)
    orbitAdjustments.reset()
    store.reset(workspaceContextId.value)
  }

  async function quitAdd(isCurrent: () => boolean = () => true): Promise<boolean> {
    if (!isCurrent() || !await beforeWorkspaceOperation() || !isCurrent()) return false
    route.cancelRouteCreation()
    clusterSystemPlacement.quitClusterAdd()
    systemCreation.quitAdd()
    store.setMode('select')
    return true
  }

  function acknowledgeObjectInspectorFocusRequest(requestId: number): void {
    if (objectInspectorFocusRequest.value?.id === requestId) objectInspectorFocusRequest.value = null
  }

  return {
    wardenDraftWorkspace,
    move: {
      ...move,
      error: computed(() => collectiveMoveError.value),
    },
    preparedDiscoveries,
    publication: {
      set: publicationCommands.set,
      setRouteSharing: publicationCommands.setRouteSharing,
      busy: publicationCommands.busy,
      menuRequest: publicationMenu.request,
      clipboardMenuRequest: publicationMenu.clipboardRequest,
      openMenu: publicationMenu.openMenu,
      closeMenu: publicationMenu.close,
    },
    search: {
      open: searchOpen,
      query: searchQuery,
      results: searchResults,
      reset: resetSearch,
      reveal: navigation.revealSearchTarget,
      cancelPendingReveal: navigation.cancelPendingSearchReveal,
    },
    filterCriteria,
    historyGuards: {
      blockReason: historyGuards,
      endCleanSessions: endCleanHistorySessions,
      resetForWorkspaceReplacement,
    },
    inspector: {
      objectInspectorFocusRequest,
      acknowledgeObjectInspectorFocusRequest,
      entitySession: entity.entitySession,
      routeObjectSession: routeObject.session,
      hasModifiedEntitySession: hasModifiedInspector,
      orbitPlacementPreview: entity.orbitPlacementPreview,
      isEntityCommandBlocked,
      resumeEntitySession: navigation.resumeEntitySession,
      beginObjectEdit: async () => {
        const target = store.inspectedTarget
        if (target?.kind !== 'route-object') return map.beginObjectEdit()
        if (await beforeWorkspaceOperation() && store.inspectedTarget === target) {
          routeObject.begin(target.routeId, target.objectId)
        }
      },
      beginOrbitEdit: map.beginOrbitEdit,
      updateObjectPlacement: entity.updateObjectPlacement,
      updateOrbitHost: entity.updateOrbitHost,
      previewOrbitPlacement: entity.previewOrbitPlacement,
      cancelOrbitPlacementPreview: entity.cancelOrbitPlacementPreview,
      applyEntitySession,
      discardEntitySession,
      routeSession: route.routeSession,
      hasModifiedRouteSession: route.hasModifiedRouteSession,
      offerRouteSystems: route.offerRouteSystems,
      chooseRouteSystem: route.chooseRouteSystem,
      chooseRoutePoint: route.chooseRoutePoint,
      updateRouteInput: route.updateRouteInput,
      reverseRouteEndpoints: route.reverseRouteEndpoints,
      applyRouteSession,
      discardRouteSession,
      cancelRouteCreation: route.cancelRouteCreation,
      systemTransferSession: systemTransfer.session,
      handleSystemTransferIntent: (intent: SystemObjectTransferIntent) => systemTransfer.handleIntent(intent),
    },
    charts: {
      session: charts.session,
      clusterName: charts.clusterName,
      systemName: charts.systemName,
      playerTitle: charts.playerTitle,
      publication: charts.publication,
      draftSystemName: charts.draftSystemName,
      dialogOpen: transitions.chartNamesDialogOpen,
      editing: charts.editing,
      transitionGuard: transitions.transitionGuard,
      formError: charts.formError,
      hasUncommittedNames: charts.hasUncommittedNames,
      hasChartNameDraft: charts.hasDraft,
      saveMessage: charts.saveMessage,
      submitNames: charts.submit,
      cancelNamesEdit: charts.discard,
      hideEditing: charts.hideEditing,
      showEditing: charts.showEditing,
      beginNamesEdit: navigation.beginChartNamesEdit,
      resolveTransition: transitions.resolveTransition,
      resolveTransitionChoice: transitions.resolveTransitionChoice,
    },
    fields: {
      fieldDefinitionsSession: fields.fieldDefinitionsSession,
      getFieldDefinitionImportConflict: fields.getFieldDefinitionImportConflict,
      fieldDefinitionDialogOpen: fields.fieldDefinitionDialogOpen,
      fieldDefinitionError: fields.fieldDefinitionError,
      hasModifiedFieldDefinitionsSession: fields.hasModifiedFieldDefinitionsSession,
      fieldDefinitionsDialog: fields.fieldDefinitionsDialog,
      openFieldDefinitions: fields.openFieldDefinitions,
      handleFieldDefinitionsIntent: fields.handleFieldDefinitionsIntent,
    },
    cluster: {
      beginRoute: cluster.beginRoute,
      beginRouteEdit: cluster.beginRouteEdit,
      openDeletionReview: cluster.openDeletionReview,
      deleteSelectedObject: cluster.deleteSelectedObject,
      deleteSelectedOrbit: cluster.deleteSelectedOrbit,
      deleteSelectedRoute: cluster.deleteSelectedRoute,
      deletionReview: cluster.deletionReview,
      cancelDeletionReview: cluster.cancelDeletionReview,
      confirmDeletionReview: cluster.confirmDeletionReview,
    },
    placement: {
      unresolvedExit: unresolvedExitPlacement,
      orbitCenter: orbitCenterPlacement,
      map: {
        moveSystem: map.moveSystem,
        moveMapObject: map.moveMapObject,
        moveMapObjectInSystem: map.moveMapObjectInSystem,
        resizeSystemFrame: map.resizeSystemFrame,
        addMapObjectInSystem: map.addMapObjectInSystem,
        placeRouteObject,
        placeMapObjectInOrbit: map.placeMapObjectInOrbit,
        rotateMapObject: map.rotateMapObject,
        resizeMapOrbit: map.resizeMapOrbit,
        rotateMapOrbit: map.rotateMapOrbit,
        moveMapOrbitCenter: map.moveMapOrbitCenter,
        detachSelectedOrbit: map.detachSelectedOrbit,
      },
      creation: {
        creationSession: systemCreation.creationSession,
        orbitDragPreview: systemCreation.orbitDragPreview,
        chooseCreationType: systemCreation.chooseCreationType,
        chooseCreationCandidate: systemCreation.chooseCreationCandidate,
        updateCreationInput: systemCreation.updateCreationInput,
        offerCreationCandidates: systemCreation.offerCreationCandidates,
        addCreationFromInputs: systemCreation.addCreationFromInputs,
        handleCreationDrop: systemCreation.handleCreationDrop,
        cancelCreationPreview: systemCreation.cancelCreationPreview,
        beginOrbitDrag: systemCreation.beginOrbitDrag,
        updateOrbitDrag: systemCreation.updateOrbitDrag,
        completeOrbitDrag: systemCreation.completeOrbitDrag,
        cancelOrbitDrag: systemCreation.cancelOrbitDrag,
      },
      systemObject: {
        systemObjectMapMoveTargeting: systemObjectPlacement.systemObjectMapMoveTargeting,
        beginSystemObjectMapMove: systemObjectPlacement.beginSystemObjectMapMove,
        previewSystemObjectMoveAt: systemObjectPlacement.previewSystemObjectMoveAt,
        nudgeSystemObjectMove: systemObjectPlacement.nudgeSystemObjectMove,
        systemObjectMoveAvailable: systemObjectPlacement.systemObjectMoveAvailable,
        systemObjectMoveDestination: systemObjectPlacement.systemObjectMoveDestination,
        systemObjectMoveDestinationOptions: systemObjectPlacement.systemObjectMoveDestinationOptions,
        systemObjectMoveCandidates: systemObjectPlacement.systemObjectMoveCandidates,
        systemObjectMoveCandidateRequest: systemObjectPlacement.systemObjectMoveCandidateRequest,
        systemObjectMovePreview: systemObjectPlacement.systemObjectMovePreview,
        systemObjectMoveError: systemObjectPlacement.systemObjectMoveError,
        updateSystemObjectMoveDestination: systemObjectPlacement.updateSystemObjectMoveDestination,
        chooseObjectMoveCandidate: systemObjectPlacement.chooseObjectMoveCandidate,
        confirmSystemObjectMove: systemObjectPlacement.confirmSystemObjectMove,
        cancelSystemObjectMovePreview: systemObjectPlacement.cancelSystemObjectMovePreview,
      },
      clusterSystem: {
        clusterAddType: clusterSystemPlacement.clusterAddType,
        clusterAddError: clusterSystemPlacement.clusterAddError,
        clusterMoveTargeting: clusterSystemPlacement.clusterMoveTargeting,
        clusterSystemMapMoveTargeting: clusterSystemPlacement.clusterSystemMapMoveTargeting,
        clusterSystemMovePreview: clusterSystemPlacement.clusterSystemMovePreview,
        clusterSystemMoveError: clusterSystemPlacement.clusterSystemMoveError,
        armSystemAdd: clusterSystemPlacement.armSystemAdd,
        addSystemAt: clusterSystemPlacement.addSystemAt,
        beginClusterSystemMapMove: clusterSystemPlacement.beginClusterSystemMapMove,
        previewSystemMoveAt: clusterSystemPlacement.previewSystemMoveAt,
        nudgeClusterSystemMove: clusterSystemPlacement.nudgeClusterSystemMove,
        cancelSystemMovePreview: clusterSystemPlacement.cancelSystemMovePreview,
        confirmSystemMove: clusterSystemPlacement.confirmSystemMove,
      },
      interactions: {
        handleObjectMoveCandidates: interactions.handleObjectMoveCandidates,
        handleOrbitCenterCandidates: interactions.handleOrbitCenterCandidates,
      },
      quitAdd,
    },
    mapControls: {
      clusterMapRef: mapControls.clusterMapRef,
      systemMapRef: mapControls.systemMapRef,
      activeMapKey: mapControls.activeMapKey,
      editingGestureActive: mapControls.editingGestureActive,
      setEditingGestureActive: mapControls.setEditingGestureActive,
      initialViewport: mapControls.initialViewport,
      zoomLevel: mapControls.zoomLevel,
      minimumZoomLevel: mapControls.minimumZoomLevel,
      isCompactViewport: viewport.isCompactViewport,
      hierarchyPanelVisible: viewport.hierarchyPanelVisible,
      inspectorPanelVisible: viewport.inspectorPanelVisible,
      compactPanelOpen: viewport.compactPanelOpen,
      compactPanel: computed(() => store.compactPanel),
      requestPanel: viewport.requestPanel,
      closePanel: viewport.closePanel,
      togglePanel: viewport.togglePanel,
      focusActiveMap: mapControls.focusActiveMap,
      recordViewport: mapControls.recordViewport,
      setViewportPercentage: mapControls.setViewportPercentage,
      fitActiveMap: mapControls.fitActiveMap,
      centerInspectedTarget: mapControls.centerInspectedTarget,
      zoomActiveMap: mapControls.zoomActiveMap,
      panActiveMap: mapControls.panActiveMap,
      setMapMode: navigation.setMapMode,
    },
    transfer: {
      routeReview: routeTransferReview,
      resolveRouteReview: resolveRouteTransferReview,
      mapPreview: systemTransfer.mapPreview,
      pendingMapPlacement: systemTransfer.pendingMapPlacement,
      ownsMapPlacement: systemTransfer.ownsMapPlacement,
      previewMapPlacement: systemTransfer.previewMapPlacement,
      completeMapPlacement: systemTransfer.completeMapPlacement,
      dropObject: systemTransfer.dropObject,
      handleIntent: (intent: SystemObjectTransferIntent) => systemTransfer.handleIntent(intent),
    },
    adjustments: {
      orbitAdjustmentPreview: orbitAdjustments.preview,
      updateOrbitAdjustment: map.updateOrbitAdjustment,
      beforeWorkspaceOperation,
      resetOrbitAdjustments: orbitAdjustments.reset,
    },
    feedback: {
      editorError,
    },
    navigation: {
      continuousMapEnabled: navigation.continuousMapEnabled,
      activeView: navigation.activeView,
      mapMode: navigation.mapMode,
      selectedSystemId: navigation.selectedSystemId,
      clusterSelectedSystemId: navigation.clusterSelectedSystemId,
      selectedObjectId: navigation.selectedObjectId,
      selectedObjectIds: navigation.selectedObjectIds,
      selectedOrbitId: navigation.selectedOrbitId,
      selectedRouteId: navigation.selectedRouteId,
      selectedSystem: navigation.selectedSystem,
      clusterSelectedSystem: navigation.clusterSelectedSystem,
      inspectedClusterSystem: navigation.inspectedClusterSystem,
      inspectedTarget: navigation.inspectedTarget,
      selectedObject: navigation.selectedObject,
      selectedOrbit: navigation.selectedOrbit,
      selectedRoute: navigation.selectedRoute,
      routeEndpointSummary: navigation.routeEndpointSummary,
      showClusterMap: navigation.showClusterMap,
      selectSystem: navigation.selectSystem,
      selectClusterSystem: navigation.selectClusterSystem,
      inspectContinuousTarget: navigation.inspectContinuousTarget,
      inspectRouteObject: navigation.inspectRouteObject,
      selectObject: navigation.selectObject,
      replaceObjectSelection: navigation.replaceObjectSelection,
      clearMapSelection: navigation.clearMapSelection,
      toggleObjectSelection: navigation.toggleObjectSelection,
      clearObjectSelectionForMove: navigation.clearObjectSelectionForMove,
      selectOrbit: navigation.selectOrbit,
      selectRoute: navigation.selectRoute,
      showChartDetails: navigation.showChartDetails,
      revealHistoryContext: navigation.revealHistoryContext,
    },
  }
}
