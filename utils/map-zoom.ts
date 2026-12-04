/**
 * Shared zoom bounds keep both map renderers and their navigation controls in sync.
 */
export const MAP_ZOOM_MIN_SCALE = 0.25
export const MAP_ZOOM_MAX_SCALE = 16

/** D3's serializable translate/scale state for a map viewport. */
export interface MapViewport {
  x: number
  y: number
  k: number
}

/** A drawable rectangle in SVG viewport user coordinates. */
export interface SvgViewportRect {
  x: number
  y: number
  width: number
  height: number
}

/** Returns the world-space area seen through an SVG viewport at the supplied camera. */
export function mapViewBounds(camera: MapViewport, viewport: SvgViewportRect): SvgViewportRect | undefined {
  if (!Number.isFinite(camera.k) || camera.k <= 0) return undefined
  return normalizeSvgViewportRect({
    x: (viewport.x - camera.x) / camera.k,
    y: (viewport.y - camera.y) / camera.k,
    width: viewport.width / camera.k,
    height: viewport.height / camera.k,
  })
}

export function projectMapPoint(point: { x: number; y: number }, camera: MapViewport) {
  return { x: camera.x + point.x * camera.k, y: camera.y + point.y * camera.k }
}

export function projectMapEllipse(
  center: { x: number; y: number },
  radii: { horizontal: number; vertical: number },
  rotation: number,
  camera: MapViewport,
) {
  const { x, y } = projectMapPoint(center, camera)
  return {
    cx: x,
    cy: y,
    rx: radii.horizontal * camera.k,
    ry: radii.vertical * camera.k,
    transform: `rotate(${rotation} ${x} ${y})`,
  }
}

const DEFAULT_VIEWBOX: SvgViewportRect = { x: 0, y: 0, width: 960, height: 560 }
const FIT_PADDING = 40

/** Returns a finite transform and clamps its scale to the map's supported range. */
export function clampMapViewport(
  viewport: MapViewport,
  minimumScale = MAP_ZOOM_MIN_SCALE,
): MapViewport | undefined {
  if (!Number.isFinite(viewport.x) || !Number.isFinite(viewport.y) || !Number.isFinite(viewport.k)) {
    return undefined
  }
  if (!Number.isFinite(minimumScale) || minimumScale <= 0 || minimumScale > MAP_ZOOM_MAX_SCALE) {
    return undefined
  }

  return {
    x: viewport.x,
    y: viewport.y,
    k: Math.max(minimumScale, Math.min(MAP_ZOOM_MAX_SCALE, viewport.k)),
  }
}

/** Returns a usable positive-size SVG rectangle when all of its values are finite. */
export function normalizeSvgViewportRect(rect: SvgViewportRect): SvgViewportRect | undefined {
  if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y)
    || !Number.isFinite(rect.width) || !Number.isFinite(rect.height)
    || rect.width <= 0 || rect.height <= 0
    || !Number.isFinite(rect.x + rect.width) || !Number.isFinite(rect.y + rect.height)) {
    return undefined
  }

  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
}

/** Converts measured client-space bounds through the SVG's inverse screen CTM. */
export function clientRectToSvgViewportRect(
  element: SVGSVGElement,
  screenRect: { left: number; top: number; right: number; bottom: number },
): SvgViewportRect | undefined {
  if (![screenRect.left, screenRect.top, screenRect.right, screenRect.bottom].every(Number.isFinite)
    || screenRect.right <= screenRect.left || screenRect.bottom <= screenRect.top) return undefined
  const matrix = element.getScreenCTM()
  if (!matrix) return undefined
  try {
    const inverse = matrix.inverse()
    const corners = [
      [screenRect.left, screenRect.top],
      [screenRect.right, screenRect.top],
      [screenRect.left, screenRect.bottom],
      [screenRect.right, screenRect.bottom],
    ].map(([x, y]) => ({
      x: inverse.a * x! + inverse.c * y! + inverse.e,
      y: inverse.b * x! + inverse.d * y! + inverse.f,
    }))
    const left = Math.min(...corners.map(point => point.x))
    const top = Math.min(...corners.map(point => point.y))
    const right = Math.max(...corners.map(point => point.x))
    const bottom = Math.max(...corners.map(point => point.y))
    return normalizeSvgViewportRect({ x: left, y: top, width: right - left, height: bottom - top })
  } catch {
    return undefined
  }
}

/** Converts a rectangle to the extent shape expected by D3 zoom. */
export function svgViewportExtent(rect: SvgViewportRect): [[number, number], [number, number]] {
  return [[rect.x, rect.y], [rect.x + rect.width, rect.y + rect.height]]
}

/**
 * Finds the drawable area of an SVG in its own user-coordinate space.
 * The inverse screen matrix accounts for CSS sizing and SVG viewBox letterboxing while retaining
 * the full client viewport as drawable space.
 */
export function getSvgViewportRect(element: SVGSVGElement): SvgViewportRect {
  const viewBox = element.viewBox?.baseVal
  const fallback = normalizeSvgViewportRect({
    x: viewBox?.x ?? DEFAULT_VIEWBOX.x,
    y: viewBox?.y ?? DEFAULT_VIEWBOX.y,
    width: viewBox?.width ?? DEFAULT_VIEWBOX.width,
    height: viewBox?.height ?? DEFAULT_VIEWBOX.height,
  }) ?? DEFAULT_VIEWBOX
  const clientRect = element.getBoundingClientRect()
  return clientRectToSvgViewportRect(element, clientRect) ?? fallback
}

/**
 * Centers scene bounds inside a usable SVG rectangle with the same padding used by legacy Fit.
 * Returns undefined when either rectangle is invalid so the caller can choose a safe fallback.
 */
export function fitMapViewport(
  bounds: SvgViewportRect,
  usableRect: SvgViewportRect,
  minimumScale = MAP_ZOOM_MIN_SCALE,
  fitPadding = FIT_PADDING,
): MapViewport | undefined {
  const viewport = normalizeSvgViewportRect(usableRect)
  if (!viewport || !Number.isFinite(bounds.x) || !Number.isFinite(bounds.y)
    || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)
    || !Number.isFinite(bounds.x + bounds.width) || !Number.isFinite(bounds.y + bounds.height)
    || !Number.isFinite(minimumScale) || minimumScale <= 0
    || bounds.width < 0 || bounds.height < 0 || (bounds.width === 0 && bounds.height === 0)) {
    return undefined
  }

  const padding = Math.min(fitPadding, viewport.width / 4, viewport.height / 4)
  const width = Math.max(1, bounds.width)
  const height = Math.max(1, bounds.height)
  const availableWidth = Math.max(1, viewport.width - padding * 2)
  const availableHeight = Math.max(1, viewport.height - padding * 2)
  const k = Math.max(minimumScale, Math.min(
    MAP_ZOOM_MAX_SCALE,
    availableWidth / width,
    availableHeight / height,
  ))

  const fittedViewport = {
    x: viewport.x + (viewport.width - width * k) / 2 - bounds.x * k,
    y: viewport.y + (viewport.height - height * k) / 2 - bounds.y * k,
    k,
  }
  return Number.isFinite(fittedViewport.x) && Number.isFinite(fittedViewport.y)
    ? fittedViewport
    : undefined
}
