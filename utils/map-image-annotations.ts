import { annotationGeometryPoints, type MapAnnotation } from '../domain/map-annotations'
import type { Point } from '../domain/workspace'
import { mapAnnotationShape, type MapAnnotationShape } from './map-annotation-geometry'
import type { MapImageBounds } from './map-image-scope'
import { annotationLabelBaselinePixels, annotationLabelFontFamily, annotationLabelFontPixels, annotationOutlinePixels } from './map-annotation-paint'
import { xmlSafeText } from './xml-text'

const annotationOutlineExtentPixels = 2 * annotationOutlinePixels // A miter join can extend beyond the stroke.

type AnnotationContent = Pick<MapAnnotation, 'id' | 'geometry' | 'label' | 'color'>

export type MapImageAnnotation = Pick<AnnotationContent, 'id' | 'label' | 'color'> & {
  shape: MapAnnotationShape
  labelMetrics?: { fontSize: number; width: number }
}

/** Project paintable marks without depending on the owner's storage or publication policy. */
export function projectMapImageAnnotations(
  annotations: readonly AnnotationContent[],
  textWidth: (text: string, size: number, family: string) => number,
  maximumLabelWidth: number,
  projectLocalPoint?: (point: Point) => Point,
): MapImageAnnotation[] {
  return annotations.flatMap(({ id, geometry, label: rawLabel, color }) => {
    const label = xmlSafeText(rawLabel)
    const points = annotationGeometryPoints(geometry)
    const shape = mapAnnotationShape(geometry.kind, projectLocalPoint ? points.map(projectLocalPoint) : points, true)
    if (!shape) return []
    if (!label.trim()) return [{ id, label, color, shape }]
    const width = textWidth(label, annotationLabelFontPixels, annotationLabelFontFamily)
    const labelScale = Math.min(1, maximumLabelWidth / Math.max(1, width))
    return [{
      id, label, color, shape,
      labelMetrics: { fontSize: annotationLabelFontPixels * labelScale, width: width * labelScale },
    }]
  })
}

/** Include stroke and label paint, even if the source geometry has a zero-width or zero-height axis. */
export function annotationPaintBounds(annotations: readonly MapImageAnnotation[], scale: number): MapImageBounds[] {
  const extent = annotationOutlineExtentPixels / scale
  return annotations.flatMap(({ shape, labelMetrics }) => {
    const { x, y, width, height } = shape.bounds
    const bounds = shape.tag === null ? [] : [
      { x: x - extent, y: y - extent, width: width + 2 * extent, height: height + 2 * extent },
    ]
    if (labelMetrics) {
      const { fontSize, width: textWidth } = labelMetrics
      const left = shape.tag === null ? 0 : textWidth / 2
      bounds.push({
        x: shape.label.x - (left + 4) / scale,
        y: shape.label.y + (annotationLabelBaselinePixels - fontSize * 1.2 - 2) / scale,
        width: (textWidth + 8) / scale,
        height: (fontSize * 1.6 + 4) / scale,
      })
    }
    return bounds
  })
}
