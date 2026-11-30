import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import {
  DEFAULT_ANNOTATION_COLOR,
  isMapAnnotation,
  type MapAnnotation,
} from '../../domain/map-annotations'
import { annotationOwner, updateOwnerAnnotations, type AnnotationOwner } from '../../domain/map-annotation-owners'
import type { LocalWorkspace, Point } from '../../domain/workspace'
import { isSafeClusterScenePoint } from '../../utils/cluster-map-geometry'
import type { WorkspaceMutationExecutor, WorkspaceMutationRequest } from './workspace-mutations'

export interface RectangleAnnotationDraft {
  firstCorner: Point | null
  oppositeCorner: Point | null
  label: string
  owner: AnnotationOwner | null
}

/** Owns the transient drawing. Only accepted completion and deletion reach workspace history. */
export function useMapAnnotations(
  workspace: Readonly<Ref<LocalWorkspace | null>>,
  mutations: WorkspaceMutationExecutor,
  isActive: () => boolean,
) {
  const draft = shallowRef<RectangleAnnotationDraft | null>(null)
  const selectedId = ref<string>()
  const error = ref('')
  const busy = ref(false)
  const ownerName = computed(() => {
    const cluster = workspace.value?.cluster
    if (!cluster) return ''
    const owner = draft.value?.owner
    if (owner?.kind === 'system') {
      const system = cluster.systems.find(candidate => candidate.id === owner.id)
      return system ? `Zone · ${system.name}` : 'Zone'
    }
    return `Jump Cluster · ${cluster.name}`
  })
  const saved = computed(() => {
    const cluster = workspace.value?.cluster
    return cluster ? [...cluster.annotations, ...cluster.systems.flatMap(system => system.annotations)] : []
  })
  let contextGeneration = 0

  watch([() => workspace.value?.id, () => workspace.value?.cluster.id, isActive], () => {
    contextGeneration += 1
    draft.value = null
    selectedId.value = undefined
    error.value = ''
    busy.value = false
  }, { flush: 'sync' })
  watch(saved, annotations => {
    if (!annotations.some(annotation => annotation.id === selectedId.value)) selectedId.value = undefined
  })

  function startRectangle(): void {
    if (!isActive() || !workspace.value || busy.value) return
    error.value = ''
    draft.value = { firstCorner: null, oppositeCorner: null, label: '', owner: null }
  }

  function placePoint(point: Point, zoneAtPointId?: string, ownerLocalPoint?: Point): void {
    const drawing = draft.value
    if (!isActive() || !drawing || drawing.oppositeCorner !== null || !isSafeClusterScenePoint(point)) return
    const owner: AnnotationOwner = drawing.owner ?? (zoneAtPointId ? { kind: 'system', id: zoneAtPointId } : { kind: 'cluster' })
    const corner = owner.kind === 'system' ? ownerLocalPoint : point
    if (!corner || !isSafeClusterScenePoint(corner)) return
    error.value = ''
    if (drawing.firstCorner === null) {
      draft.value = { ...drawing, owner, firstCorner: corner }
    } else if (drawing.firstCorner.x !== corner.x && drawing.firstCorner.y !== corner.y) {
      draft.value = { ...drawing, oppositeCorner: corner }
    } else {
      error.value = 'Choose a corner with a different horizontal and vertical position.'
    }
  }

  function setLabel(label: string): void {
    if (draft.value && !busy.value) draft.value = { ...draft.value, label }
  }

  function cancel(): void {
    if (busy.value) return
    draft.value = null
    error.value = ''
  }

  async function commit(request: WorkspaceMutationRequest): Promise<boolean> {
    const generation = contextGeneration
    const isCurrent = () => contextGeneration === generation && isActive()
    busy.value = true
    error.value = ''
    try {
      const result = await mutations.execute({ ...request, isCurrent })
      // The workspace writer owns durable error feedback for accepted changes.
      if (result.status === 'applied') void result.durable.catch(() => undefined)
      if (!isCurrent()) return false
      if (result.status === 'rejected') error.value = result.message
      return result.status === 'applied'
    } catch (cause) {
      if (isCurrent()) error.value = cause instanceof Error ? cause.message : String(cause)
      return false
    } finally {
      if (isCurrent()) busy.value = false
    }
  }

  async function save(): Promise<void> {
    const current = workspace.value
    const drawing = draft.value
    const owner = drawing?.owner
    if (!isActive() || !current || !drawing || !owner || !drawing.firstCorner || !drawing.oppositeCorner || busy.value) return
    const annotation: MapAnnotation = {
      id: crypto.randomUUID(),
      geometry: { kind: 'rectangle', corners: [drawing.firstCorner, drawing.oppositeCorner] },
      label: drawing.label.trim(),
      color: DEFAULT_ANNOTATION_COLOR,
      playerShared: false,
    }
    if (!isMapAnnotation(annotation)) {
      error.value = 'Choose two valid opposite corners and a shorter label.'
      return
    }
    const applied = await commit({
      action: {
        kind: 'create',
        label: 'Create rectangle annotation',
        target: { kind: 'annotation', id: annotation.id },
        parent: owner.kind === 'system' ? owner : { kind: 'cluster', id: current.cluster.id },
      },
      prepare: next => updateOwnerAnnotations(next, owner, annotations => [...annotations, annotation]),
    })
    if (applied && draft.value === drawing) {
      draft.value = null
      selectedId.value = annotation.id
    }
  }

  async function removeSelected(): Promise<void> {
    const current = workspace.value
    const id = selectedId.value
    if (!isActive() || !current || !id || draft.value || busy.value) return
    const owner = annotationOwner(current, id)
    if (!owner) return
    await commit({
      action: {
        kind: 'delete',
        label: 'Delete rectangle annotation',
        target: { kind: 'annotation', id },
        parent: owner.kind === 'system' ? owner : { kind: 'cluster', id: current.cluster.id },
      },
      prepare: next => updateOwnerAnnotations(next, owner, annotations => annotations.filter(annotation => annotation.id !== id)),
    })
  }

  return { draft, saved, selectedId, ownerName, error, busy, startRectangle, placePoint, setLabel, cancel, save, removeSelected }
}
