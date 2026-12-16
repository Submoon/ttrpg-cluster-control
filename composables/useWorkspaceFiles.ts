/**
 * Browser file actions use domain codecs and import preparation; persistence and selection remain page-owned.
 */
import { computed, getCurrentScope, nextTick, onScopeDispose, readonly, ref, type Ref } from 'vue'
import {
  exportJumpCluster,
  exportStarSystem,
  prepareJsonImport,
  type JsonImportSummary,
  type LocalWorkspace,
  type OrbitRadii,
  type Point,
  type StarSystem,
} from '../domain/workspace'
import { jsonImportReviewEffects } from '../domain/workspace-json-import'
import type { MapImageExporter, MapImageFormat, MapImagePalette } from '../utils/map-image-export'
import type { MapImageScope } from '../utils/map-image-scope'
import { downloadBlob, exportFileName } from '../utils/browser-download'
import type { WorkspaceMutationExecutor } from './editor-workflows/workspace-mutations'

type MapKind = 'jump-cluster' | 'star-system'
type SystemImageTarget = 'inspected' | 'explicit'

interface CurrentMapImage {
  map: MapImageExporter | null
  name: string | undefined
  kind: MapKind
  scope: MapImageScope | null
  selectedSystemId: string | null
}

interface WorkspaceFileActionsOptions {
  workspace: Readonly<Ref<LocalWorkspace | null>>
  selectedSystem: Readonly<Ref<StarSystem | undefined>>
  mutations: WorkspaceMutationExecutor
  getCurrentMapImage: (
    kind: MapKind,
    scope: MapImageScope | null,
    selectedSystemId: string | null,
    systemImageTarget: SystemImageTarget,
  ) => CurrentMapImage | null
  getAppliedRevision?: () => number
  getFieldDefinitionImportConflict: (candidate: LocalWorkspace) => { message: string } | null
  resolveImportDefinitionChanges: (existingFieldIds: string[]) => Promise<boolean>
  beforeWorkspaceOperation?: () => Promise<boolean>
  beforeStandalonePlacement?: (isCurrent: () => boolean) => Promise<boolean>
}

interface ImportReviewState {
  open: boolean
  suspended: boolean
  summary: JsonImportSummary | null
  confirming: boolean
  error: string
  fieldConflict: { message: string } | null
}

interface ImportEpoch {
  workspaceId: string
  clusterId: string
  operation: number
}

export interface StandaloneImportPlacement {
  /** Current proposed Cluster-space anchor. This is view-only until the existing review is confirmed. */
  anchor: Point
  /** Detached copy with safely remapped entity identities. */
  system: StarSystem
  /** Complete imported local geometry needed to calculate its Warden projection and envelope. */
  geometry: {
    objectAngles: Record<string, number>
    orbitRadii: Record<string, OrbitRadii>
    orbitRotations: Record<string, number>
  }
}

type DeepReadonly<T> = T extends (...args: infer Arguments) => infer Result
  ? (...args: Arguments) => Result
  : T extends object
    ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
    : T

export type StandaloneImportPlacementView = DeepReadonly<StandaloneImportPlacement>

function isFinitePoint(value: unknown): value is Point {
  if (!value || typeof value !== 'object' || !('x' in value) || !('y' in value)) return false
  return typeof value.x === 'number'
    && Number.isFinite(value.x)
    && typeof value.y === 'number'
    && Number.isFinite(value.y)
}

function importedSystemGeometry(
  workspace: LocalWorkspace,
  system: StarSystem,
): StandaloneImportPlacement['geometry'] {
  const orbitIds = new Set(system.orbits.map(orbit => orbit.id))
  const orbitalObjectIds = new Set(system.objects
    .filter(object => object.placement.kind === 'orbit')
    .map(object => object.id))
  const matchingValues = <T>(values: Record<string, T>, ids: Set<string>): Record<string, T> =>
    Object.fromEntries(Object.entries(values).filter(([id]) => ids.has(id)))
  return {
    objectAngles: matchingValues(workspace.layout.objectAngles, orbitalObjectIds),
    orbitRadii: matchingValues(workspace.layout.orbitRadii, orbitIds),
    orbitRotations: matchingValues(workspace.layout.orbitRotations, orbitIds),
  }
}

/**
 * Composes local JSON/image export and copy-import actions around the page's commit and selection callbacks.
 * @param options Current workspace/selection refs and page-owned persistence, transition, and import callbacks.
 * @returns Export/import status refs and event handlers; failures are exposed through those status refs.
 */
export function useWorkspaceFiles({
  workspace,
  selectedSystem,
  mutations,
  getCurrentMapImage,
  getAppliedRevision = () => 0,
  getFieldDefinitionImportConflict,
  resolveImportDefinitionChanges,
  beforeWorkspaceOperation = async () => true,
  beforeStandalonePlacement,
}: WorkspaceFileActionsOptions) {
  const exportError = ref('')
  /** Grows with each private Jump Cluster backup downloaded, so guides can follow the Warden's backup. */
  const backupsDownloaded = ref(0)
  const importError = ref('')
  const mutableImportReview = ref<ImportReviewState>({
    open: false,
    suspended: false,
    summary: null,
    confirming: false,
    error: '',
    fieldConflict: null,
  })
  const mutableStandaloneImportPlacement = ref<StandaloneImportPlacement | null>(null)
  let operationCounter = 0
  let mapImageOperation = 0
  let disposed = false
  let currentImportEpoch: ImportEpoch | null = null
  let importContent: unknown
  let importAnchor: Point | null = null
  let importReviewSignature = ''

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      mapImageOperation += 1
    })
  }

  const importReview = readonly(mutableImportReview)
  const standaloneImportPlacement = readonly(mutableStandaloneImportPlacement)
  const standaloneImportPlacementEnabled = computed(() => {
    const epoch = currentImportEpoch
    return mutableStandaloneImportPlacement.value !== null
      && epoch !== null
      && epochIsCurrent(epoch)
      && !mutableImportReview.value.open
  })

  function errorText(error: unknown): string {
    return error instanceof Error ? error.message : String(error)
  }

  /**
   * Freezes parsed JSON recursively so the reviewed source cannot drift while a modal is open.
   * @param value Parsed source JSON.
   * @returns The same JSON value with all objects and arrays frozen.
   */
  function freezeJson<T>(value: T): T {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      for (const child of Object.values(value)) freezeJson(child)
      Object.freeze(value)
    }
    return value
  }

  function epochIsCurrent(epoch: ImportEpoch): boolean {
    const currentWorkspace = workspace.value
    return importOperationIsCurrent(epoch)
      && currentWorkspace !== null
      && currentWorkspace.id === epoch.workspaceId
      && currentWorkspace.cluster.id === epoch.clusterId
  }

  function importOperationIsCurrent(epoch: ImportEpoch): boolean {
    return currentImportEpoch?.operation === epoch.operation
      && currentImportEpoch.workspaceId === epoch.workspaceId
      && currentImportEpoch.clusterId === epoch.clusterId
  }

  function abandonStaleImport(epoch: ImportEpoch): void {
    if (importOperationIsCurrent(epoch) && !epochIsCurrent(epoch)) clearImportReview()
  }

  function clearImportReview(): void {
    operationCounter += 1
    currentImportEpoch = null
    importContent = undefined
    importAnchor = null
    importReviewSignature = ''
    mutableStandaloneImportPlacement.value = null
    mutableImportReview.value = {
      open: false,
      suspended: false,
      summary: null,
      confirming: false,
      error: '',
      fieldConflict: null,
    }
  }

  function refreshImportReview(
    summary: JsonImportSummary,
    signature: string,
    error: string,
    fieldConflict: { message: string } | null = null,
  ): void {
    importReviewSignature = signature
    mutableImportReview.value.summary = summary
    mutableImportReview.value.error = error
    mutableImportReview.value.fieldConflict = fieldConflict
  }

  /**
   * Serializes a value as indented JSON and starts its browser download.
   * @param filename Suggested download name.
   * @param value JSON-serializable payload.
   * @throws If JSON.stringify cannot produce a string.
   */
  function downloadJsonFile(filename: string, value: unknown): void {
    const json = JSON.stringify(value, null, 2)
    if (json === undefined) {
      throw new Error('Could not serialize the map as JSON.')
    }
    downloadBlob(filename, new Blob([json], { type: 'application/json' }))
  }

  /**
   * Exports the current complete Cluster JSON; serialization/download failures populate exportError.
   */
  async function downloadClusterJson(): Promise<void> {
    if (!await beforeWorkspaceOperation()) return
    const currentWorkspace = workspace.value
    if (!currentWorkspace) return

    try {
      downloadWorkspaceSnapshot(currentWorkspace)
      backupsDownloaded.value += 1
    } catch (error) {
      exportError.value = errorText(error)
    }
  }

  /** Downloads one supplied applied snapshot without resolving or mutating the page's current drafts. */
  function downloadWorkspaceSnapshot(snapshot: LocalWorkspace): void {
    downloadJsonFile(
      exportFileName(snapshot.cluster.name, 'jump-cluster'),
      exportJumpCluster(snapshot),
    )
    exportError.value = ''
  }

  /**
   * Exports the selected system with shared field settings and only its durable Orbit/object layout.
   * Serialization/download failures populate exportError.
   */
  async function downloadSystemJson(): Promise<void> {
    if (!await beforeWorkspaceOperation()) return
    const currentWorkspace = workspace.value
    const system = selectedSystem.value
    if (!currentWorkspace || !system) return

    try {
      downloadJsonFile(
        exportFileName(system.name, 'star-system'),
        exportStarSystem(currentWorkspace, system.id),
      )
      exportError.value = ''
    } catch (error) {
      exportError.value = errorText(error)
    }
  }

  /**
   * Exports an image through the renderer handle and reports failures in exportError.
   * @param map Mounted renderer, or null before its component handle is available.
   * @param name Map name used in the download filename.
   * @param kind Map type used in the filename.
   * @param format Requested image encoding.
   * @returns A promise that resolves after download dispatch; export errors are caught and exposed.
   */
  async function downloadMapImage(
    map: MapImageExporter | null,
    kind: MapKind,
    format: MapImageFormat,
    palette: MapImagePalette = 'active',
    scope: MapImageScope | null = null,
    selectedSystemId: string | null = null,
    systemImageTarget: SystemImageTarget = 'inspected',
  ): Promise<void> {
    if (disposed || !map) return
    const initialWorkspace = workspace.value
    const initialMap = getCurrentMapImage(kind, scope, selectedSystemId, systemImageTarget)
    if (!initialWorkspace || !initialMap?.map || initialMap.map !== map
      || initialMap.kind !== kind || initialMap.scope !== scope
      || initialMap.selectedSystemId !== selectedSystemId) return

    const activeOperation = ++mapImageOperation
    exportError.value = ''
    let appliedRevision: number | undefined
    let imageContextKey: string | undefined
    const isCurrent = (): boolean => {
      const currentWorkspace = workspace.value
      const currentMap = getCurrentMapImage(kind, scope, selectedSystemId, systemImageTarget)
      return !disposed
        && mapImageOperation === activeOperation
        && currentWorkspace !== null
        && currentWorkspace.id === initialWorkspace.id
        && currentWorkspace.cluster.id === initialWorkspace.cluster.id
        && currentMap?.map === map
        && currentMap.kind === kind
        && currentMap.scope === scope
        && currentMap.selectedSystemId === selectedSystemId
        && (appliedRevision === undefined || getAppliedRevision() === appliedRevision)
        && (imageContextKey === undefined || map.getImageContextKey?.(scope) === imageContextKey)
    }
    try {
      if (!await beforeWorkspaceOperation() || !isCurrent()) return
      await nextTick()
      if (!isCurrent()) return
      appliedRevision = getAppliedRevision()
      imageContextKey = map.getImageContextKey?.(scope)
      const current = getCurrentMapImage(kind, scope, selectedSystemId, systemImageTarget)
      if (!current?.name || !isCurrent()) return
      const image = await map.exportImage(format, palette, {
        scope,
        selectedSystemId,
        isCurrent,
      })
      if (!image || !isCurrent()) return
      await nextTick()
      if (!isCurrent()) return
      downloadBlob(exportFileName(current.name, kind, format), image)
      exportError.value = ''
    } catch (error) {
      if (isCurrent()) exportError.value = errorText(error)
    }
  }

  /**
   * Parses and validates a selected standalone JSON file before opening its detached placement preview.
   * The input is cleared immediately so selecting the same file again still emits a change event.
   * @param event File-input change event.
   * @returns A promise that resolves after admission; invalid files populate importError.
   */
  async function importJsonFile(event: Event): Promise<void> {
    const input = event.target
    if (!(input instanceof HTMLInputElement)) return
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    const initialWorkspace = workspace.value
    if (!initialWorkspace) return

    importError.value = ''
    clearImportReview()
    const epoch: ImportEpoch = {
      workspaceId: initialWorkspace.id,
      clusterId: initialWorkspace.cluster.id,
      operation: ++operationCounter,
    }
    currentImportEpoch = epoch
    try {
      if (!epochIsCurrent(epoch)) {
        abandonStaleImport(epoch)
        return
      }
      if (!await beforeWorkspaceOperation()) {
        if (importOperationIsCurrent(epoch)) clearImportReview()
        return
      }
      if (!epochIsCurrent(epoch)) {
        abandonStaleImport(epoch)
        return
      }

      let content: unknown
      try {
        content = freezeJson(JSON.parse(await file.text()))
      } catch (error) {
        throw new Error(`The selected file is not valid JSON: ${errorText(error)}`, { cause: error })
      }
      if (!epochIsCurrent(epoch)) {
        abandonStaleImport(epoch)
        return
      }
      if (!content || typeof content !== 'object' || !('type' in content) || content.type !== 'system') {
        throw new Error('Choose a standalone Zone JSON file. Use Restore Jump Cluster for a complete Cluster backup.')
      }
      if (!await beforeWorkspaceOperation()) {
        if (importOperationIsCurrent(epoch)) clearImportReview()
        return
      }
      if (!epochIsCurrent(epoch)) {
        abandonStaleImport(epoch)
        return
      }
      const preparingWorkspace = workspace.value
      if (!preparingWorkspace) {
        abandonStaleImport(epoch)
        return
      }
      let prepared = prepareJsonImport(preparingWorkspace, content)
      if (beforeStandalonePlacement && !await beforeStandalonePlacement(() => epochIsCurrent(epoch))) {
        if (epochIsCurrent(epoch)) clearImportReview()
        return
      }
      const currentWorkspace = workspace.value
      if (!epochIsCurrent(epoch) || !currentWorkspace) {
        abandonStaleImport(epoch)
        return
      }
      if (currentWorkspace !== preparingWorkspace) prepared = prepareJsonImport(currentWorkspace, content)
      const importedSystemId = prepared.addedSystemIds[0]
      const system = prepared.workspace.cluster.systems.find(candidate => candidate.id === importedSystemId)
      const anchor = importedSystemId
        ? prepared.workspace.layout.systemPositions[importedSystemId]
        : undefined
      if (!importedSystemId || !system || !anchor || !isFinitePoint(anchor)) {
        throw new Error('The imported Zone could not be prepared for placement.')
      }

      importContent = content
      importAnchor = { x: anchor.x, y: anchor.y }
      mutableStandaloneImportPlacement.value = {
        anchor: { ...importAnchor },
        system,
        geometry: importedSystemGeometry(prepared.workspace, system),
      }
    } catch (error) {
      if (epochIsCurrent(epoch)) {
        importError.value = errorText(error)
        clearImportReview()
      }
      else abandonStaleImport(epoch)
    }
  }

  /** Updates only the detached standalone-system placement preview; it never publishes workspace data. */
  function previewStandaloneImportAnchor(anchor: Point): boolean {
    const epoch = currentImportEpoch
    const placement = mutableStandaloneImportPlacement.value
    if (!epoch || !placement || !standaloneImportPlacementEnabled.value) {
      if (epoch && !epochIsCurrent(epoch)) abandonStaleImport(epoch)
      return false
    }
    if (!isFinitePoint(anchor)) return false

    const evaluatedAnchor = { x: anchor.x, y: anchor.y }
    importAnchor = evaluatedAnchor
    mutableStandaloneImportPlacement.value = { ...placement, anchor: evaluatedAnchor }
    return true
  }

  /** Moves a valid standalone placement into the existing effect review without committing it. */
  function reviewStandaloneImportPlacement(): void {
    const epoch = currentImportEpoch
    const content = importContent
    const anchor = importAnchor
    if (!epoch || content === undefined || !anchor || !mutableStandaloneImportPlacement.value) return
    if (!epochIsCurrent(epoch)) {
      abandonStaleImport(epoch)
      return
    }

    const currentWorkspace = workspace.value
    if (!currentWorkspace) {
      abandonStaleImport(epoch)
      return
    }

    try {
      const prepared = prepareJsonImport(currentWorkspace, content, anchor)
      const effects = jsonImportReviewEffects(currentWorkspace, content, prepared)
      if (!epochIsCurrent(epoch)) {
        abandonStaleImport(epoch)
        return
      }

      importReviewSignature = effects.signature
      mutableStandaloneImportPlacement.value = null
      mutableImportReview.value = {
        open: true,
        suspended: false,
        summary: prepared.summary,
        confirming: false,
        error: '',
        fieldConflict: null,
      }
    } catch (error) {
      if (epochIsCurrent(epoch)) {
        importError.value = errorText(error)
        clearImportReview()
      } else {
        abandonStaleImport(epoch)
      }
    }
  }

  /** Cancels the placement stage without changing the active Cluster or any retained draft. */
  function cancelStandaloneImportPlacement(): void {
    if (!mutableStandaloneImportPlacement.value) return
    clearImportReview()
    importError.value = ''
  }

  /**
   * Confirms the current import review against latest applied memory and publishes one independent copy.
   * Changed review effects are refreshed and require a second explicit confirmation.
   */
  async function confirmJsonImport(): Promise<void> {
    const epoch = currentImportEpoch
    const content = importContent
    const anchor = importAnchor
    if (!epoch || content === undefined || !mutableImportReview.value.open
      || mutableImportReview.value.confirming || !anchor) return
    if (!epochIsCurrent(epoch)) {
      clearImportReview()
      return
    }

    mutableImportReview.value.confirming = true
    mutableImportReview.value.error = ''
    mutableImportReview.value.fieldConflict = null

    try {
      if (!await beforeWorkspaceOperation()) return
      if (!epochIsCurrent(epoch)) {
        abandonStaleImport(epoch)
        return
      }
      const firstWorkspace = workspace.value
      if (!firstWorkspace) {
        abandonStaleImport(epoch)
        return
      }
      const firstPrepared = prepareJsonImport(firstWorkspace, content, anchor)
      const firstEffects = jsonImportReviewEffects(firstWorkspace, content, firstPrepared)
      const initialConflict = getFieldDefinitionImportConflict(firstPrepared.workspace)
      if (firstEffects.signature !== importReviewSignature) {
        refreshImportReview(
          firstPrepared.summary,
          firstEffects.signature,
          'The workspace changed while you reviewed this import. Review the updated effects before importing.',
          initialConflict,
        )
        return
      }

      if (initialConflict) {
        mutableImportReview.value.fieldConflict = initialConflict
        return
      }

      if (firstEffects.existingFieldIds.length) {
        const resolved = await resolveImportDefinitionChanges(firstEffects.existingFieldIds)
        if (!epochIsCurrent(epoch)) {
          abandonStaleImport(epoch)
          return
        }
        if (!resolved) return

        const latestWorkspace = workspace.value
        if (!latestWorkspace) {
          abandonStaleImport(epoch)
          return
        }
        const latestPrepared = prepareJsonImport(latestWorkspace, content, anchor)
        const latestEffects = jsonImportReviewEffects(latestWorkspace, content, latestPrepared)
        const latestConflict = getFieldDefinitionImportConflict(latestPrepared.workspace)
        if (latestEffects.signature !== importReviewSignature) {
          refreshImportReview(
            latestPrepared.summary,
            latestEffects.signature,
            'The workspace changed while resolving a draft. Review the updated effects before importing.',
            latestConflict,
          )
          return
        }
        if (latestConflict) {
          mutableImportReview.value.fieldConflict = latestConflict
          return
        }
      }

      if (!epochIsCurrent(epoch)) {
        abandonStaleImport(epoch)
        return
      }
      const finalWorkspace = workspace.value
      if (!finalWorkspace) {
        abandonStaleImport(epoch)
        return
      }
      const finalPrepared = prepareJsonImport(finalWorkspace, content, anchor)
      const finalEffects = jsonImportReviewEffects(finalWorkspace, content, finalPrepared)
      const finalConflict = getFieldDefinitionImportConflict(finalPrepared.workspace)
      if (finalEffects.signature !== importReviewSignature) {
        refreshImportReview(
          finalPrepared.summary,
          finalEffects.signature,
          'The workspace changed before this import could be applied. Review the updated effects before importing.',
          finalConflict,
        )
        return
      }
      if (finalConflict) {
        mutableImportReview.value.fieldConflict = finalConflict
        return
      }
      if (!epochIsCurrent(epoch)) {
        abandonStaleImport(epoch)
        return
      }

      const submittedSignature = finalEffects.signature
      const isSubmittedImportCurrent = (): boolean => importOperationIsCurrent(epoch)
        && epochIsCurrent(epoch)
        && importContent === content
        && importAnchor?.x === anchor.x
        && importAnchor?.y === anchor.y
        && importReviewSignature === submittedSignature
        && mutableImportReview.value.open
        && mutableImportReview.value.confirming
      const result = await mutations.execute({
        action: {
          kind: 'import',
          label: 'Import independent copy',
          target: { kind: 'cluster', id: finalWorkspace.cluster.id },
        },
        prepare: current => prepareJsonImport(current, content, anchor).workspace,
        isCurrent: isSubmittedImportCurrent,
      })
      if (result.status === 'applied') void result.durable.catch(() => undefined)
      if (!isSubmittedImportCurrent()) {
        abandonStaleImport(epoch)
        return
      }
      if (result.status === 'rejected') {
        if (result.reason === 'stale') {
          const latestWorkspace = workspace.value
          if (!latestWorkspace) {
            abandonStaleImport(epoch)
            return
          }
          const latestPrepared = prepareJsonImport(latestWorkspace, content, anchor)
          const latestEffects = jsonImportReviewEffects(latestWorkspace, content, latestPrepared)
          const latestConflict = getFieldDefinitionImportConflict(latestPrepared.workspace)
          if (latestEffects.signature !== submittedSignature) {
            refreshImportReview(
              latestPrepared.summary,
              latestEffects.signature,
              'The workspace changed before this import could be applied. Review the updated effects before importing.',
              latestConflict,
            )
            return
          }
        }
        mutableImportReview.value.error = result.message
        return
      }

      clearImportReview()
    } catch (error) {
      if (epochIsCurrent(epoch)) mutableImportReview.value.error = errorText(error)
      else abandonStaleImport(epoch)
    } finally {
      if (epochIsCurrent(epoch) && mutableImportReview.value.open) {
        mutableImportReview.value.confirming = false
      }
    }
  }

  /** Closes and invalidates the current review without applying its candidate. */
  function cancelJsonImport(): void {
    clearImportReview()
    importError.value = ''
  }

  /** Temporarily hides the review while an authoritative draft or guard is open. */
  function suspendImportReview(): void {
    if (mutableImportReview.value.open) mutableImportReview.value.suspended = true
  }

  /** Hides the review before the parent opens its authoritative Fields editor. */
  function reviewImportFields(): void {
    suspendImportReview()
  }

  /** Resumes a suspended review; confirmation rechecks any Fields conflict before publishing. */
  function resumeImportReview(): void {
    if (!mutableImportReview.value.open) return
    mutableImportReview.value.suspended = false
  }

  return {
    exportError,
    backupsDownloaded,
    importError,
    downloadClusterJson,
    downloadWorkspaceSnapshot,
    downloadSystemJson,
    downloadMapImage,
    importJsonFile,
    importReview,
    standaloneImportPlacement,
    standaloneImportPlacementEnabled,
    previewStandaloneImportAnchor,
    reviewStandaloneImportPlacement,
    cancelStandaloneImportPlacement,
    confirmJsonImport,
    cancelJsonImport,
    reviewImportFields,
    suspendImportReview,
    resumeImportReview,
  }
}
