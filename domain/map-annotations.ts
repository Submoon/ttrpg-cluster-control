import type { Point } from './workspace-model'
import { isMarkerColor } from './marker-color'
import { isPoint, isRecord } from './workspace-validation'
import { isSafeClusterScenePoint } from '../utils/cluster-map-geometry'

export const DEFAULT_ANNOTATION_COLOR = '#b45309'
export const MAX_ANNOTATION_LABEL_LENGTH = 160

export const ANNOTATION_COLOR_PALETTE = [
  { label: 'Default', value: DEFAULT_ANNOTATION_COLOR },
  { label: 'Blue', value: '#157c9e' },
  { label: 'Green', value: '#287c56' },
  { label: 'Violet', value: '#8b54bf' },
  { label: 'Rose', value: '#c14062' },
]

/** Opposite corners are retained in placement order, in the owning map's scene coordinates. */
export type RectangleAnnotationGeometry = {
  kind: 'rectangle'
  corners: [Point, Point]
}

export type MapAnnotation = {
  id: string
  geometry: RectangleAnnotationGeometry
  label: string
  color: string
  playerShared: boolean
}

export function annotationRectangleBounds(first: Point, second: Point) {
  return {
    x: Math.min(first.x, second.x),
    y: Math.min(first.y, second.y),
    width: Math.abs(first.x - second.x),
    height: Math.abs(first.y - second.y),
  }
}

export function isMapAnnotation(value: unknown): value is MapAnnotation {
  return isRecord(value)
    && typeof value.id === 'string' && value.id.trim().length > 0
    && isRectangleAnnotationGeometry(value.geometry)
    && typeof value.label === 'string' && value.label.length <= MAX_ANNOTATION_LABEL_LENGTH
    && isMarkerColor(value.color)
    && typeof value.playerShared === 'boolean'
}

export function isMapAnnotationCollection(value: unknown): value is MapAnnotation[] {
  if (!Array.isArray(value)) return false
  for (const annotation of value) {
    if (!isMapAnnotation(annotation)) return false
  }
  return true
}

function isRectangleAnnotationGeometry(value: unknown): value is RectangleAnnotationGeometry {
  if (!isRecord(value) || value.kind !== 'rectangle' || !Array.isArray(value.corners) || value.corners.length !== 2) return false
  const [first, second] = value.corners
  return isPoint(first) && isPoint(second)
    && isSafeClusterScenePoint(first) && isSafeClusterScenePoint(second)
    && first.x !== second.x && first.y !== second.y
}
