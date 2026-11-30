import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import {
  ANNOTATION_COLOR_PALETTE,
  DEFAULT_ANNOTATION_COLOR,
  isMapAnnotation,
  type MapAnnotation,
} from '../../domain/map-annotations'
import type { LocalWorkspace, Point } from '../../domain/workspace'
import { isSafeClusterScenePoint } from '../../utils/cluster-map-geometry'
import type { WorkspaceMutationExecutor, WorkspaceMutationRequest } from './workspace-mutations'

export interface RectangleAnnotationDraft {
  firstCorner: Point | null
  oppositeCorner: Point | null
  label: string
  color: string
  editingId?: string
  movingCorner: RectangleCorner | null
}

export type RectangleCorner = 0 | 1

/** Owns transient annotation drafts and submits completed changes through workspace history. */
export function useMapAnnotations(
  workspace: Readonly<Ref<LocalWorkspace | null>>,
  mutations: WorkspaceMutationExecutor,
  isActive: () => boolean,
) {
  const draft = shallowRef<RectangleAnnotationDraft | null>(null)
  const selectedId = ref<string>()
  const error = ref('')
  const busy = ref(false)
  const ownerName = computed(() => workspace.value?.cluster.name ?? '')
  const saved = computed(() => workspace.value?.cluster.annotations ?? [])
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
    draft.value = { firstCorner: null, oppositeCorner: null, label: '', color: DEFAULT_ANNOTATION_COLOR, movingCorner: null }
  }

  function editSelected(): void {
    const annotation = saved.value.find(candidate => candidate.id === selectedId.value)
    if (!isActive() || !annotation || draft.value || busy.value) return
    error.value = ''
    draft.value = {
      firstCorner: annotation.geometry.corners[0],
      oppositeCorner: annotation.geometry.corners[1],
      label: annotation.label,
      color: annotation.color,
      editingId: annotation.id,
      movingCorner: null,
    }
  }

  function moveCorner(corner: RectangleCorner): void {
    const drawing = draft.value
    if (!isActive() || !drawing?.editingId || busy.value) return
    error.value = ''
    draft.value = { ...drawing, movingCorner: corner }
  }

  function placePoint(point: Point): void {
    const drawing = draft.value
    if (!isActive() || !drawing || busy.value || !isSafeClusterScenePoint(point)) return
    error.value = ''
    if (drawing.editingId) {
      const corner = drawing.movingCorner
      if (corner === null) return
      const fixed = corner === 0 ? drawing.oppositeCorner : drawing.firstCorner
      if (!fixed || fixed.x === point.x || fixed.y === point.y) {
        error.value = 'Choose a corner with a different horizontal and vertical position.'
        return
      }
      draft.value = corner === 0
        ? { ...drawing, firstCorner: point, movingCorner: null }
        : { ...drawing, oppositeCorner: point, movingCorner: null }
    } else if (drawing.oppositeCorner !== null) {
      return
    } else if (drawing.firstCorner === null) {
      draft.value = { ...drawing, firstCorner: point }
    } else if (drawing.firstCorner.x !== point.x && drawing.firstCorner.y !== point.y) {
      draft.value = { ...drawing, oppositeCorner: point }
    } else {
      error.value = 'Choose a corner with a different horizontal and vertical position.'
    }
  }

  function setLabel(label: string): void {
    if (draft.value && !busy.value) draft.value = { ...draft.value, label }
  }

  function setColor(color: string): void {
    if (draft.value && !busy.value && ANNOTATION_COLOR_PALETTE.some(choice => choice.value === color)) {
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

  async function save(): Promise<void> {
    const current = workspace.value
    const drawing = draft.value
    if (!isActive() || !current || !drawing?.firstCorner || !drawing.oppositeCorner
      || drawing.movingCorner !== null || busy.value) return
    const existing = current.cluster.annotations.find(annotation => annotation.id === drawing.editingId)
    if (drawing.editingId && !existing) {
      error.value = 'This annotation is no longer available.'
      return
    }
    const annotation: MapAnnotation = {
      id: existing?.id ?? crypto.randomUUID(),
      geometry: { kind: 'rectangle', corners: [drawing.firstCorner, drawing.oppositeCorner] },
      label: drawing.label.trim(),
      color: drawing.color,
      playerShared: existing?.playerShared ?? false,
    }
    if (!isMapAnnotation(annotation)) {
      error.value = 'Choose two valid opposite corners and a shorter label.'
      return
    }
    const completed = await commit({
      action: {
        kind: existing ? 'update' : 'create',
        label: existing ? 'Edit rectangle annotation' : 'Create rectangle annotation',
        target: { kind: 'annotation', id: annotation.id },
        parent: { kind: 'cluster', id: current.cluster.id },
      },
      prepare: next => ({
        ...next,
        cluster: {
          ...next.cluster,
          annotations: existing
            ? next.cluster.annotations.map(candidate => candidate.id === existing.id ? annotation : candidate)
            : [...next.cluster.annotations, annotation],
        },
      }),
    })
    if (completed && draft.value === drawing) {
      draft.value = null
      selectedId.value = annotation.id
    }
  }

  async function removeSelected(): Promise<void> {
    const current = workspace.value
    const id = selectedId.value
    if (!isActive() || !current || !id || draft.value || busy.value) return
    await commit({
      action: {
        kind: 'delete',
        label: 'Delete rectangle annotation',
        target: { kind: 'annotation', id },
        parent: { kind: 'cluster', id: current.cluster.id },
      },
      prepare: next => ({
        ...next,
        cluster: { ...next.cluster, annotations: next.cluster.annotations.filter(annotation => annotation.id !== id) },
      }),
    })
  }

  return {
    draft, saved, selectedId, ownerName, error, busy,
    startRectangle, editSelected, moveCorner, placePoint, setLabel, setColor, cancel, save, removeSelected,
  }
}
