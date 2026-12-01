import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import {
  DEFAULT_ANNOTATION_COLOR,
  annotationGeometryFromPoints,
  annotationGeometryPoints,
  isMapAnnotation,
  translateAnnotationPoints,
  type AnnotationKind,
  type MapAnnotation,
} from '../../domain/map-annotations'
import { isMarkerColor } from '../../domain/marker-color'
import { annotationOwner, updateOwnerAnnotations, type AnnotationOwner } from '../../domain/map-annotation-owners'
import type { LocalWorkspace, Point } from '../../domain/workspace'
import { isSafeClusterScenePoint } from '../../utils/cluster-map-geometry'
import type { WorkspaceMutationExecutor, WorkspaceMutationRequest } from './workspace-mutations'

export interface AnnotationDraft {
  /** Points use this owner's coordinate space once the first point is set. */
  owner: AnnotationOwner | null
  kind: AnnotationKind
  points: readonly Point[]
  finished: boolean
  label: string
  color: string
  editingId?: string
  movingPoint: number | null
  translationOrigin?: Point
}

const invalidPointMessage: Record<AnnotationKind, string> = {
  rectangle: 'Choose a corner with a different horizontal and vertical position.',
  circle: 'Choose a different radius point within the map bounds.',
  line: 'Choose a different endpoint.',
  polygon: 'Choose a distinct vertex that keeps the polygon valid.',
  text: 'Choose an anchor within the map bounds.',
}

/** Owns transient annotation drafts and submits completed changes through workspace history. */
export function useMapAnnotations(
  workspace: Readonly<Ref<LocalWorkspace | null>>,
  mutations: WorkspaceMutationExecutor,
  isActive: () => boolean,
) {
  const draft = shallowRef<AnnotationDraft | null>(null)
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
  const canFinish = computed(() => {
    const drawing = draft.value
    return drawing?.kind === 'polygon' && !drawing.finished
      && annotationGeometryFromPoints('polygon', drawing.points) !== null
  })
  const canSave = computed(() => {
    const drawing = draft.value
    return !!drawing?.owner && drawing.finished && drawing.movingPoint === null && !drawing.translationOrigin && !busy.value
      && (drawing.kind !== 'text' || drawing.label.trim() !== '')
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

  function start(kind: AnnotationKind): void {
    if (!isActive() || !workspace.value || draft.value || busy.value) return
    error.value = ''
    draft.value = {
      owner: null,
      kind,
      points: [],
      finished: false,
      label: '',
      color: DEFAULT_ANNOTATION_COLOR,
      movingPoint: null,
    }
  }

  function editSelected(): AnnotationDraft | undefined {
    const current = workspace.value
    const annotation = saved.value.find(candidate => candidate.id === selectedId.value)
    if (!isActive() || !current || !annotation || draft.value || busy.value) return
    const owner = annotationOwner(current, annotation.id)
    if (!owner) return
    error.value = ''
    const editing: AnnotationDraft = {
      owner,
      kind: annotation.geometry.kind,
      points: annotationGeometryPoints(annotation.geometry),
      finished: true,
      label: annotation.label,
      color: annotation.color,
      editingId: annotation.id,
      movingPoint: null,
    }
    draft.value = editing
    return editing
  }

  function movePoint(index: number): void {
    const drawing = draft.value
    if (!isActive() || !drawing?.editingId || !drawing.points[index] || busy.value) return
    error.value = ''
    draft.value = { ...drawing, movingPoint: index, translationOrigin: undefined }
  }

  function startMove(anchor?: Point): void {
    const drawing = editSelected()
    const origin = anchor ?? drawing?.points[0]
    if (drawing && origin) draft.value = { ...drawing, translationOrigin: origin }
  }

  function placePoint(point: Point, zoneAtPointId?: string, ownerLocalPoint?: Point): void {
    const drawing = draft.value
    if (!isActive() || !drawing || busy.value || !isSafeClusterScenePoint(point)) return
    const owner: AnnotationOwner = drawing.owner ?? (zoneAtPointId ? { kind: 'system', id: zoneAtPointId } : { kind: 'cluster' })
    const placedPoint = owner.kind === 'system' ? ownerLocalPoint : point
    if (!placedPoint || !isSafeClusterScenePoint(placedPoint)) return
    error.value = ''
    if (drawing.translationOrigin) {
      const points = translateAnnotationPoints(drawing.points, drawing.translationOrigin, placedPoint)
      if (!annotationGeometryFromPoints(drawing.kind, points)) {
        error.value = 'Choose a position within the map bounds.'
        return
      }
      draft.value = { ...drawing, points, translationOrigin: undefined }
      return
    }
    if (drawing.movingPoint !== null) {
      const points = drawing.points.map((existing, index) => index === drawing.movingPoint ? placedPoint : existing)
      if (!annotationGeometryFromPoints(drawing.kind, points)) {
        error.value = invalidPointMessage[drawing.kind]
        return
      }
      draft.value = { ...drawing, points, movingPoint: null }
      return
    }
    if (drawing.finished) return
    const points = [...drawing.points, placedPoint]
    if (drawing.kind === 'polygon') {
      const [first] = drawing.points
      if (first?.x === placedPoint.x && first.y === placedPoint.y && canFinish.value) {
        finish()
        return
      }
      if (drawing.points.some(vertex => vertex.x === placedPoint.x && vertex.y === placedPoint.y)) {
        error.value = invalidPointMessage.polygon
        return
      }
      draft.value = { ...drawing, owner, points }
      return
    }
    const finished = annotationGeometryFromPoints(drawing.kind, points) !== null
    if (!finished && drawing.points.length > 0) {
      error.value = invalidPointMessage[drawing.kind]
      return
    }
    draft.value = { ...drawing, owner, points, finished }
  }

  function finish(): void {
    const drawing = draft.value
    if (!isActive() || !drawing || !canFinish.value || busy.value) return
    error.value = ''
    draft.value = { ...drawing, finished: true }
  }

  function setLabel(label: string): void {
    if (draft.value && !busy.value) draft.value = { ...draft.value, label }
  }

  function setColor(color: string): void {
    if (draft.value && !busy.value && isMarkerColor(color)) {
      draft.value = { ...draft.value, color }
    }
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
      return result.status !== 'rejected'
    } catch (cause) {
      if (isCurrent()) error.value = cause instanceof Error ? cause.message : String(cause)
      return false
    } finally {
      if (isCurrent()) busy.value = false
    }
  }

  async function save(onApplied?: () => void): Promise<boolean> {
    const current = workspace.value
    const drawing = draft.value
    const owner = drawing?.owner
    if (!isActive() || !current || !owner || !canSave.value) return false
    const geometry = annotationGeometryFromPoints(drawing.kind, drawing.points)
    if (!geometry) {
      error.value = invalidPointMessage[drawing.kind]
      return false
    }
    const existing = saved.value.find(annotation => annotation.id === drawing.editingId)
    if (drawing.editingId && !existing) {
      error.value = 'This annotation is no longer available.'
      return false
    }
    const label = drawing.label.trim()
    const annotation: MapAnnotation = {
      id: existing?.id ?? crypto.randomUUID(),
      geometry,
      label,
      color: drawing.color,
      playerShared: existing?.playerShared ?? false,
    }
    if (!isMapAnnotation(annotation)) {
      error.value = drawing.kind === 'text'
        ? (label ? 'Choose shorter text.' : 'Enter text for the annotation.')
        : 'Choose a shorter label.'
      return false
    }
    const completed = await commit({
      onApplied,
      action: {
        kind: existing ? 'update' : 'create',
        label: `${existing ? 'Edit' : 'Create'} ${drawing.kind} annotation`,
        target: { kind: 'annotation', id: annotation.id },
        parent: owner.kind === 'system' ? owner : { kind: 'cluster', id: current.cluster.id },
      },
      prepare: next => updateOwnerAnnotations(next, owner, annotations => existing
        ? annotations.map(candidate => candidate.id === existing.id
          ? { ...annotation, playerShared: candidate.playerShared }
          : candidate)
        : [...annotations, annotation]),
    })
    if (completed && draft.value === drawing) {
      draft.value = null
      selectedId.value = annotation.id
    }
    return completed
  }

  async function removeSelected(): Promise<void> {
    const current = workspace.value
    const id = selectedId.value
    if (!isActive() || !current || !id || draft.value || busy.value) return
    const annotation = saved.value.find(candidate => candidate.id === id)
    const owner = annotationOwner(current, id)
    if (!annotation || !owner) return
    await commit({
      action: {
        kind: 'delete',
        label: `Delete ${annotation.geometry.kind} annotation`,
        target: { kind: 'annotation', id },
        parent: owner.kind === 'system' ? owner : { kind: 'cluster', id: current.cluster.id },
      },
      prepare: next => updateOwnerAnnotations(next, owner, annotations => annotations.filter(annotation => annotation.id !== id)),
    })
  }

  async function setSelectedPublication(playerShared: boolean): Promise<void> {
    const current = workspace.value
    const id = selectedId.value
    if (!isActive() || !current || !id || draft.value || busy.value) return
    const annotation = saved.value.find(candidate => candidate.id === id)
    const owner = annotationOwner(current, id)
    if (!annotation || !owner || annotation.playerShared === playerShared) return
    await commit({
      action: {
        kind: 'update',
        label: playerShared ? 'Publish annotation' : 'Unpublish annotation',
        target: { kind: 'annotation', id },
        parent: owner.kind === 'system' ? owner : { kind: 'cluster', id: current.cluster.id },
      },
      prepare: next => updateOwnerAnnotations(next, owner, annotations => annotations.map(candidate =>
        candidate.id === id ? { ...candidate, playerShared } : candidate,
      )),
    })
  }

  return {
    draft, saved, selectedId, ownerName, error, busy, canFinish, canSave,
    start, editSelected, startMove, movePoint, placePoint, finish, setLabel, setColor, cancel, save, removeSelected, setSelectedPublication,
  }
}
