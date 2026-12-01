import type { Point } from './workspace-model'
import { isMarkerColor } from './marker-color'
import { isPoint, isRecord } from './workspace-validation'
import { isSafeClusterScenePoint } from '../utils/cluster-map-geometry'

export const DEFAULT_ANNOTATION_COLOR = '#b45309'
export const MAX_ANNOTATION_LABEL_LENGTH = 160

/** Opposite corners are retained in placement order, in the owning map's scene coordinates. */
export type RectangleAnnotationGeometry = {
  kind: 'rectangle'
  corners: [Point, Point]
}

export type AnnotationGeometry =
  | RectangleAnnotationGeometry
  | { kind: 'circle', center: Point, radiusPoint: Point }
  | { kind: 'line', endpoints: [Point, Point] }
  | { kind: 'polyline', vertices: Point[] }
  | { kind: 'polygon', vertices: Point[] }
  | { kind: 'text', anchor: Point }

export type AnnotationKind = AnnotationGeometry['kind']

export function annotationKindName(kind: AnnotationKind): string {
  return kind.charAt(0).toUpperCase() + kind.slice(1)
}

export type MapAnnotation = {
  id: string
  geometry: AnnotationGeometry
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

export function annotationCircleRadius(center: Point, radiusPoint: Point): number {
  return Math.hypot(radiusPoint.x - center.x, radiusPoint.y - center.y)
}

export function annotationGeometryPoints(geometry: AnnotationGeometry): readonly Point[] {
  switch (geometry.kind) {
    case 'rectangle': return geometry.corners
    case 'circle': return [geometry.center, geometry.radiusPoint]
    case 'line': return geometry.endpoints
    case 'polyline':
    case 'polygon': return geometry.vertices
    case 'text': return [geometry.anchor]
  }
}

export function translateAnnotationPoints(points: readonly Point[], from: Point, to: Point): Point[] {
  const dx = to.x - from.x
  const dy = to.y - from.y
  return points.map(({ x, y }) => ({ x: x + dx, y: y + dy }))
}

/** Copies only the defining coordinates and their order for an independent annotation. */
export function cloneAnnotationGeometry(geometry: AnnotationGeometry): AnnotationGeometry {
  const copyPoint = ({ x, y }: Point): Point => ({ x, y })
  switch (geometry.kind) {
    case 'rectangle':
      return { kind: 'rectangle', corners: [copyPoint(geometry.corners[0]), copyPoint(geometry.corners[1])] }
    case 'circle':
      return { kind: 'circle', center: copyPoint(geometry.center), radiusPoint: copyPoint(geometry.radiusPoint) }
    case 'line':
      return { kind: 'line', endpoints: [copyPoint(geometry.endpoints[0]), copyPoint(geometry.endpoints[1])] }
    case 'polyline':
    case 'polygon':
      return { kind: geometry.kind, vertices: geometry.vertices.map(copyPoint) }
    case 'text':
      return { kind: 'text', anchor: copyPoint(geometry.anchor) }
  }
}

export function annotationGeometryFromPoints(kind: AnnotationKind, points: readonly Point[]): AnnotationGeometry | null {
  if (kind === 'polygon') {
    return isValidPolygon(points) ? { kind, vertices: [...points] } : null
  }
  if (kind === 'polyline') {
    return isValidPolyline(points) ? { kind, vertices: [...points] } : null
  }
  if (kind === 'text') {
    const [anchor] = points
    return points.length === 1 && isAnnotationPoint(anchor) ? { kind, anchor } : null
  }
  if (!isAnnotationPointPair(points)) return null
  const [first, second] = points
  switch (kind) {
    case 'rectangle': return isValidRectangle(first, second) ? { kind, corners: [first, second] } : null
    case 'circle': return isValidCircle(first, second) ? { kind, center: first, radiusPoint: second } : null
    case 'line': return isValidLine(first, second) ? { kind, endpoints: [first, second] } : null
  }
}

export function isMapAnnotation(value: unknown): value is MapAnnotation {
  return isRecord(value)
    && typeof value.id === 'string' && value.id.trim().length > 0
    && isAnnotationGeometry(value.geometry)
    && isAnnotationLabel(value.geometry.kind, value.label)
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

export function isAnnotationLabel(kind: AnnotationKind, value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_ANNOTATION_LABEL_LENGTH
    && (kind !== 'text' || value.trim().length > 0)
}

function isAnnotationPoint(value: unknown): value is Point {
  return isPoint(value) && isSafeClusterScenePoint(value)
}

function isAnnotationPointPair(value: unknown): value is [Point, Point] {
  return Array.isArray(value) && value.length === 2 && isAnnotationPoint(value[0]) && isAnnotationPoint(value[1])
}

function isValidRectangle(first: Point, second: Point): boolean {
  return first.x !== second.x && first.y !== second.y
}

function isValidLine(first: Point, second: Point): boolean {
  return first.x !== second.x || first.y !== second.y
}

function isValidPolyline(vertices: unknown): vertices is Point[] {
  if (!Array.isArray(vertices) || vertices.length < 3) return false
  for (let index = 0; index < vertices.length; index += 1) {
    const vertex = vertices[index]
    if (!isAnnotationPoint(vertex) || (index > 0 && !isValidLine(vertices[index - 1], vertex))) return false
  }
  return true
}

function isValidCircle(center: Point, radiusPoint: Point): boolean {
  const radius = annotationCircleRadius(center, radiusPoint)
  return radius > 0
    && isSafeClusterScenePoint({ x: center.x - radius, y: center.y - radius })
    && isSafeClusterScenePoint({ x: center.x + radius, y: center.y + radius })
}

function isValidPolygon(vertices: unknown): vertices is Point[] {
  if (!Array.isArray(vertices) || vertices.length < 3) return false
  const unique = new Set<string>()
  let hasNonCollinearVertex = false
  const [first, second] = vertices
  if (!isAnnotationPoint(first) || !isAnnotationPoint(second)) return false
  for (const vertex of vertices) {
    if (!isAnnotationPoint(vertex)) return false
    const key = `${vertex.x},${vertex.y}`
    if (unique.has(key)) return false
    unique.add(key)
    if ((second.x - first.x) * (vertex.y - first.y) !== (second.y - first.y) * (vertex.x - first.x)) {
      hasNonCollinearVertex = true
    }
  }
  return hasNonCollinearVertex
}

export function isAnnotationGeometry(value: unknown): value is AnnotationGeometry {
  if (!isRecord(value)) return false
  switch (value.kind) {
    case 'rectangle':
      return isAnnotationPointPair(value.corners) && isValidRectangle(...value.corners)
    case 'circle':
      return isAnnotationPoint(value.center) && isAnnotationPoint(value.radiusPoint)
        && isValidCircle(value.center, value.radiusPoint)
    case 'line':
      return isAnnotationPointPair(value.endpoints) && isValidLine(...value.endpoints)
    case 'polyline':
      return isValidPolyline(value.vertices)
    case 'polygon':
      return isValidPolygon(value.vertices)
    case 'text':
      return isAnnotationPoint(value.anchor)
    default:
      return false
  }
}

export function annotationEditablePath(kind: AnnotationKind, points: readonly Point[]): { vertices: readonly Point[]; closed: boolean } | null {
  switch (kind) {
    case 'rectangle': {
      const [first, second] = points
      if (!first || !second) return null
      return { vertices: [first, { x: second.x, y: first.y }, second, { x: first.x, y: second.y }], closed: true }
    }
    case 'polygon':
      return { vertices: points, closed: true }
    case 'line':
    case 'polyline':
      return { vertices: points, closed: false }
    default:
      return null
  }
}

export function annotationEdgePoint(first: Point, second: Point, near?: Point): Point | null {
  const dx = second.x - first.x
  const dy = second.y - first.y
  const t = near ? ((near.x - first.x) * dx + (near.y - first.y) * dy) / (dx * dx + dy * dy) : 0.5
  return t > 0 && t < 1 ? { x: first.x + t * dx, y: first.y + t * dy } : null
}
