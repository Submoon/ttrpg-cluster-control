import { annotationCircleRadius, annotationRectangleBounds, type AnnotationKind } from '../domain/map-annotations'
import type { Point } from '../domain/workspace'

/** The SVG geometry and label anchor shared by saved marks and the drawing preview. */
export function mapAnnotationShape(kind: AnnotationKind, points: readonly Point[], finished: boolean) {
  const [first, second] = points
  if (!first) return null
  if (kind === 'text') return { tag: null, label: first, bounds: { ...first, width: 0, height: 0 } } as const
  if (!second) return null
  switch (kind) {
    case 'rectangle': {
      const bounds = annotationRectangleBounds(first, second)
      return {
        tag: 'rect', paintClass: 'annotation-rectangle', attributes: bounds, closed: true, bounds,
        label: { x: bounds.x + bounds.width / 2, y: bounds.y },
      } as const
    }
    case 'circle': {
      const radius = annotationCircleRadius(first, second)
      return {
        tag: 'circle', paintClass: 'annotation-circle', attributes: { cx: first.x, cy: first.y, r: radius }, closed: true,
        bounds: { x: first.x - radius, y: first.y - radius, width: 2 * radius, height: 2 * radius },
        label: { x: first.x, y: first.y - radius },
      } as const
    }
    case 'line':
      return {
        tag: 'line', paintClass: 'annotation-line', attributes: { x1: first.x, y1: first.y, x2: second.x, y2: second.y },
        closed: false, bounds: annotationRectangleBounds(first, second), label: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
      } as const
    case 'polygon': {
      let left = first.x
      let right = first.x
      let top = first.y
      let bottom = first.y
      for (const point of points) {
        left = Math.min(left, point.x)
        right = Math.max(right, point.x)
        top = Math.min(top, point.y)
        bottom = Math.max(bottom, point.y)
      }
      return {
        tag: finished ? 'polygon' : 'polyline',
        paintClass: finished ? 'annotation-polygon' : 'annotation-polyline',
        attributes: { points: points.map(point => `${point.x},${point.y}`).join(' ') },
        closed: finished, bounds: { x: left, y: top, width: right - left, height: bottom - top },
        label: { x: (left + right) / 2, y: top },
      } as const
    }
  }
}

export type MapAnnotationShape = NonNullable<ReturnType<typeof mapAnnotationShape>>
