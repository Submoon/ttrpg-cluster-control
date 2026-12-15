import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import {
  DEFAULT_ANNOTATION_COLOR,
  annotationEdgePoint,
  annotationEditablePath,
  annotationGeometryFromPoints,
  annotationGeometryPoints,
  isMapAnnotation,
  translateAnnotationPoints,
  type AnnotationKind,
  type MapAnnotation,
} from '../../domain/map-annotations'
import { isMarkerColor } from '../../domain/marker-color'
import { annotationOwner, removeAnnotationsById, updateAnnotationsById, updateOwnerAnnotations, type AnnotationOwner } from '../../domain/map-annotation-owners'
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
  selectedVertex: number | null
}

export interface AnnotationVertexMove {
  index: number
  point: Point
}

const pointInstructions: Record<Exclude<AnnotationKind, 'polygon' | 'polyline'>, readonly string[]> = {
  rectangle: ['Click the first corner.', 'Click the opposite corner.'],
  circle: ['Click the center of the circle.', 'Click its outer edge.'],
  line: ['Click the start of the line.', 'Click its endpoint.'],
  text: ['Click where the note should appear.'],
}

export function annotationVertexName(kind: AnnotationKind, index: number): string {
  if (kind === 'circle') return index === 0 ? 'Center' : 'Radius point'
  if (kind === 'text') return 'Anchor'
  return `Vertex ${index + 1}`
}

const invalidPointMessage: Record<AnnotationKind, string> = {
  rectangle: 'Choose a corner with a different horizontal and vertical position.',
  circle: 'Choose a different radius point within the map bounds.',
  line: 'Choose a different endpoint.',
  polyline: 'Choose a vertex distinct from its neighbors.',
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
  const selectedIds = shallowRef<readonly string[]>([])
  const selectedId = computed({
    get: () => selectedIds.value.length === 1 ? selectedIds.value[0] : undefined,
    set: (id: string | undefined) => { selectedIds.value = id === undefined ? [] : [id] },
  })
  const error = ref('')
  const busy = ref(false)
  const ownerName = computed(() => {
    const cluster = workspace.value?.cluster
    if (!cluster) return ''
    const owner = draft.value ? draft.value.owner
      : selectedId.value && workspace.value ? annotationOwner(workspace.value, selectedId.value) : null
    if (!owner) return ''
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
  const savedById = computed(() => new Map(saved.value.map(annotation => [annotation.id, annotation])))
  const selectedAnnotation = computed(() => selectedId.value === undefined ? undefined : savedById.value.get(selectedId.value))
  const selectedPublication = computed(() => {
    const ids = selectedIds.value
    const lookup = savedById.value
    const value = ids[0] === undefined ? undefined : lookup.get(ids[0])?.playerShared
    return ids.every(id => lookup.get(id)?.playerShared === value) ? value : undefined
  })
  const canFinish = computed(() => {
    const drawing = draft.value
    return drawing?.kind === 'polygon' && !drawing.finished
      && annotationGeometryFromPoints('polygon', drawing.points) !== null
  })
  const canSave = computed(() => {
    const drawing = draft.value
    return !!drawing?.owner && drawing.finished && !busy.value
      && (drawing.kind !== 'text' || drawing.label.trim() !== '')
  })
  const placementInstruction = computed(() => {
    const drawing = draft.value
    if (!drawing || drawing.finished) return ''
    const index = drawing.points.length
    if (drawing.kind !== 'polygon' && drawing.kind !== 'polyline') return pointInstructions[drawing.kind][index] ?? ''
    if (canFinish.value) return 'Add a vertex, or click the first vertex to close.'
    return ['Click the first vertex.', 'Click the next vertex.', 'Click a third vertex.'][index] ?? 'Click a vertex off the line to enclose an area.'
  })
  const canRemoveVertex = computed(() => {
    const drawing = draft.value
    return !!drawing?.editingId && drawing.selectedVertex !== null && !busy.value
      && (drawing.kind === 'polygon' && drawing.points.length > 3 || drawing.kind === 'polyline')
  })
  let contextGeneration = 0

  watch([() => workspace.value?.id, () => workspace.value?.cluster.id, isActive], () => {
    contextGeneration += 1
    draft.value = null
    selectedId.value = undefined
    error.value = ''
    busy.value = false
  }, { flush: 'sync' })
  watch(savedById, available => {
    const remaining = selectedIds.value.filter(id => available.has(id))
    if (remaining.length !== selectedIds.value.length) selectedIds.value = remaining
  })

  function replaceSelection(ids: readonly string[]): void {
    if (!isActive() || draft.value || busy.value) return
    const available = savedById.value
    selectedIds.value = [...new Set(ids)].filter(id => available.has(id))
    error.value = ''
  }

  function toggleSelection(id: string): void {
    const selection = selectedIds.value
    replaceSelection(selection.includes(id) ? selection.filter(selected => selected !== id) : [...selection, id])
  }

  function start(kind: Exclude<AnnotationKind, 'polyline'>): void {
    if (!isActive() || !workspace.value || draft.value || busy.value) return
    error.value = ''
    draft.value = {
      owner: null,
      kind,
      points: [],
      finished: false,
      label: '',
      color: DEFAULT_ANNOTATION_COLOR,
      selectedVertex: null,
    }
  }

  function editSelected(): AnnotationDraft | undefined {
    const current = workspace.value
    const annotation = selectedAnnotation.value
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
      selectedVertex: null,
    }
    draft.value = editing
    return editing
  }

  function moveVertex({ index, point }: AnnotationVertexMove): void {
    const drawing = draft.value
    if (!isActive() || !drawing?.editingId || drawing.selectedVertex !== index || !drawing.points[index] || busy.value) return
    const points = drawing.points.map((existing, vertex) => vertex === index ? point : existing)
    if (!annotationGeometryFromPoints(drawing.kind, points)) {
      error.value = invalidPointMessage[drawing.kind]
      return
    }
    error.value = ''
    draft.value = { ...drawing, points }
  }

  function selectVertex(index: number): void {
    const drawing = draft.value
    if (!isActive() || !drawing?.editingId || !drawing.points[index] || busy.value) return
    error.value = ''
    draft.value = { ...drawing, selectedVertex: index }
  }

  function addVertex(edgeIndex: number, near?: Point): void {
    const drawing = draft.value
    if (!isActive() || !drawing?.editingId || busy.value) return
    const path = annotationEditablePath(drawing.kind, drawing.points)
    if (!path) return
    const first = path.vertices[edgeIndex]
    const second = path.vertices[edgeIndex + 1] ?? (path.closed ? path.vertices[0] : undefined)
    const point = first && second && annotationEdgePoint(first, second, near)
    if (!point) return
    const points = [...path.vertices]
    const selectedVertex = edgeIndex + 1
    points.splice(selectedVertex, 0, point)
    const kind = path.closed ? 'polygon' : 'polyline'
    if (!annotationGeometryFromPoints(kind, points)) {
      error.value = invalidPointMessage[kind]
      return
    }
    error.value = ''
    draft.value = { ...drawing, kind, points, selectedVertex }
  }

  function removeVertex(): void {
    const drawing = draft.value
    const index = drawing?.selectedVertex
    if (!isActive() || !drawing || index == null || !canRemoveVertex.value) return
    const points = drawing.points.filter((_, candidate) => candidate !== index)
    const kind = drawing.kind === 'polyline' && points.length === 2 ? 'line' : drawing.kind
    if (!annotationGeometryFromPoints(kind, points)) {
      error.value = kind === 'polygon' ? 'Removing this vertex would leave a straight line.' : 'Removing this vertex would join identical points.'
      return
    }
    error.value = ''
    draft.value = { ...drawing, kind, points, selectedVertex: Math.max(0, index - 1) }
  }

  async function move(translations: ReadonlyMap<string, Point>): Promise<void> {
    const current = workspace.value
    if (!isActive() || !current || draft.value || busy.value || !translations.size
      || [...translations.values()].every(offset => !offset.x && !offset.y)) return
    const moved = new Map<string, MapAnnotation['geometry']>()
    const lookup = savedById.value
    for (const [id, offset] of translations) {
      const annotation = lookup.get(id)
      if (!annotation) return
      const points = translateAnnotationPoints(annotationGeometryPoints(annotation.geometry), offset)
      const geometry = annotationGeometryFromPoints(annotation.geometry.kind, points)
      if (!geometry) {
        error.value = 'Drop the selection within the map bounds.'
        return
      }
      moved.set(annotation.id, geometry)
    }
    replaceSelection([...translations.keys()])
    const [first] = translations.keys()
    const single = translations.size === 1 && first !== undefined ? lookup.get(first) : undefined
    const owner = single ? annotationOwner(current, single.id) : null
    const clusterTarget = { kind: 'cluster' as const, id: current.cluster.id }
    await commit({
      isCurrent: () => workspace.value === current,
      action: {
        kind: 'move',
        label: single ? `Move ${single.geometry.kind} annotation` : `Move ${moved.size} annotations`,
        target: single ? { kind: 'annotation', id: single.id } : clusterTarget,
        parent: single ? (owner?.kind === 'system' ? owner : clusterTarget) : undefined,
      },
      prepare: next => updateAnnotationsById(next, moved, mark => ({ ...mark, geometry: moved.get(mark.id)! })),
    })
  }

  function placePoint(point: Point, zoneAtPointId?: string, ownerLocalPoint?: Point): void {
    const drawing = draft.value
    if (!isActive() || !drawing || drawing.finished || busy.value || !isSafeClusterScenePoint(point)) return
    const owner: AnnotationOwner = drawing.owner ?? (zoneAtPointId ? { kind: 'system', id: zoneAtPointId } : { kind: 'cluster' })
    const placedPoint = owner.kind === 'system' ? ownerLocalPoint : point
    if (!placedPoint || !isSafeClusterScenePoint(placedPoint)) return
    error.value = ''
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

  function undoPoint(): void {
    const drawing = draft.value
    if (!isActive() || drawing?.kind !== 'polygon' || drawing.finished || !drawing.points.length || busy.value) return
    const points = drawing.points.slice(0, -1)
    error.value = ''
    draft.value = { ...drawing, points, owner: points.length ? drawing.owner : null }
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
      const result = await mutations.execute({ ...request, isCurrent: () => isCurrent() && (request.isCurrent?.() ?? true) })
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
    const existing = drawing.editingId ? savedById.value.get(drawing.editingId) : undefined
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
    const selection = selectedIds.value
    const id = selection[0]
    if (!isActive() || !current || !id || draft.value || busy.value) return
    const annotation = selectedAnnotation.value
    const owner = selection.length === 1 ? annotationOwner(current, id) : null
    const ids = new Set(selection)
    await commit({
      isCurrent: () => selectedIds.value === selection && workspace.value === current,
      action: {
        kind: 'delete',
        label: annotation ? `Delete ${annotation.geometry.kind} annotation` : `Delete ${selection.length} annotations`,
        target: { kind: 'annotation', id },
        parent: owner?.kind === 'system' ? owner : { kind: 'cluster', id: current.cluster.id },
      },
      prepare: next => removeAnnotationsById(next, ids),
    })
  }

  async function setSelectedPublication(playerShared: boolean): Promise<void> {
    const current = workspace.value
    const ids = new Set(selectedIds.value)
    if (!isActive() || !current || !ids.size || draft.value || busy.value || selectedPublication.value === playerShared) return
    const id = selectedId.value
    const owner = id ? annotationOwner(current, id) : null
    const clusterTarget = { kind: 'cluster' as const, id: current.cluster.id }
    await commit({
      isCurrent: () => workspace.value === current,
      action: {
        kind: 'update',
        label: `${playerShared ? 'Publish' : 'Unpublish'} ${id ? 'annotation' : `${ids.size} annotations`}`,
        target: id ? { kind: 'annotation', id } : clusterTarget,
        parent: id ? (owner?.kind === 'system' ? owner : clusterTarget) : undefined,
      },
      prepare: next => updateAnnotationsById(next, ids, mark => mark.playerShared === playerShared ? mark : { ...mark, playerShared }),
    })
  }

  return {
    draft, saved, selectedId, selectedIds, selectedAnnotation, selectedPublication, ownerName, error, busy, canFinish, canSave, canRemoveVertex, placementInstruction,
    replaceSelection, toggleSelection, start, editSelected, move, moveVertex, selectVertex, addVertex, removeVertex, placePoint, undoPoint, finish,
    setLabel, setColor, cancel, save, removeSelected, setSelectedPublication,
  }
}
