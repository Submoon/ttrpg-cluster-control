/** Builds standalone map images from detached player documents, never from Warden map DOM or source records. */
import { playerClusterHasPublicFeatures, type CurrentPlayerMapScene } from '../domain/player-scene'
import type { PlayerClusterDocument, PlayerObjectMarker, PlayerSystemDocument, PlayerSystemMarker } from '../domain/player-projection'
import { playerClusterGeometry } from './player-cluster-geometry'
import { rasterizeMapSvg, type MapImageFormat, type MapImagePalette } from './map-image-export'
import { playerObjectPresentation } from './player-object-presentation'
import { playerSystemGeometry } from './player-system-geometry'
import type { PlayerRouteGeometry } from './player-cluster-geometry'
import { serializeContinuousPlayerMapImage, type ContinuousPlayerImageScope } from './continuous-player-image-export'
import { playerMapPaint, type PlayerMapPaint } from './player-map-image-paint'
import {
  PLAYER_CLUSTER_SYSTEM_CARD_NAME_POSITION,
  PLAYER_CLUSTER_SYSTEM_CARD,
  CLUSTER_SYSTEM_PRESENTATION_CLASSES,
  PLAYER_CLUSTER_SYSTEM_SEAL,
  PLAYER_CLUSTER_UNKNOWN_MARKER_RADIUS,
} from './cluster-system-presentation'
import { CLUSTER_ROUTE_PRESENTATION } from './cluster-route-presentation'

const svgNamespace = 'http://www.w3.org/2000/svg'
const scenePadding = 24
const titleBandHeight = 48
const titleFontSize = 20

interface SceneBounds {
  left: number
  top: number
  width: number
  height: number
}

export interface PlayerMapImageRequest {
  scene: CurrentPlayerMapScene
  format: MapImageFormat
  palette: MapImagePalette
  isCurrent: () => boolean
}

/** Serializes a safe public SVG scene and optionally rasterizes that same SVG within the GM PNG budget. */
export async function exportPlayerMapImage(request: PlayerMapImageRequest): Promise<Blob | null> {
  if (!request.isCurrent()) return null
  if (isFeatureless(request.scene)) {
    throw new Error('There are no player-visible map features to export.')
  }

  try {
    const { svg, width, height } = createPublicImage(request.scene, request.palette)
    if (!request.isCurrent()) return null

    const image = request.format === 'svg'
      ? svg
      : await rasterizeMapSvg(svg, width, height)
    return request.isCurrent() ? image : null
  } catch {
    if (!request.isCurrent()) return null
    throw new Error('The player map image could not be created.')
  }
}

function isFeatureless(scene: CurrentPlayerMapScene): boolean {
  return scene.kind === 'jump-cluster'
    ? !playerClusterHasPublicFeatures(scene.document)
    : scene.zone.map.objects.length === 0 && scene.zone.map.orbits.length === 0 && scene.zone.annotations.length === 0
}

function createPublicImage(
  scene: CurrentPlayerMapScene,
  palette: MapImagePalette,
): { svg: Blob; width: number; height: number } {
  const { document } = scene
  if (scene.kind === 'star-system' && scene.zone.annotations.length === 0) {
    return createSystemImage(scene.zone.map, scene.zone.label, playerMapPaint(palette))
  }
  if (scene.kind === 'jump-cluster' && document.routeBranches.length === 0 && document.annotations.length === 0) {
    return createClusterImage(document, playerMapPaint(palette))
  }

  const scope: ContinuousPlayerImageScope = scene.kind === 'star-system'
    ? { scope: 'system', systemId: scene.zone.id }
    : { scope: 'cluster' }
  const { svg, width, height } = serializeContinuousPlayerMapImage(document, scope, palette)
  return { svg: new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), width, height }
}

function createClusterImage(
  documentScene: PlayerClusterDocument,
  paint: PlayerMapPaint,
): { svg: Blob; width: number; height: number } {
  const geometry = playerClusterGeometry(documentScene)
  const bounds = withTitleBand({
    left: geometry.bounds.minX,
    top: geometry.bounds.minY,
    width: geometry.bounds.width,
    height: geometry.bounds.height,
  }, documentScene.title)
  const svg = createRootSvg(
    bounds,
    `${documentScene.title} player Jump Cluster map`,
    documentScene.title,
    paint,
  )

  const routesGroup = appendSvg(svg, 'g', { 'aria-label': 'Player-visible Jump Routes', role: 'group' })
  for (const route of geometry.routes) {
    if (route.foreground) continue
    appendClusterRoute(routesGroup, route, paint)
  }

  const systemsGroup = appendSvg(svg, 'g', { 'aria-label': 'Player-visible Zones', role: 'group' })
  for (const system of documentScene.systems) appendClusterSystem(systemsGroup, system, paint)

  const foregroundRoutes = geometry.routes.filter(route => route.foreground)
  if (foregroundRoutes.length) {
    const foregroundGroup = appendSvg(svg, 'g', {
      class: 'player-cluster-routes-foreground',
      'aria-label': 'Player-visible Jump Routes',
      role: 'group',
      'pointer-events': 'none',
    })
    for (const route of foregroundRoutes) appendClusterRoute(foregroundGroup, route, paint)
  }
  return finishSvg(svg, bounds)
}

function appendClusterRoute(parent: SVGElement, route: PlayerRouteGeometry, paint: PlayerMapPaint): void {
  const unresolved = Boolean(route.destination)
  const routeGroup = appendSvg(parent, 'g', {
    class: `cluster-route player-cluster-route${unresolved ? ' is-unresolved' : ''}${route.foreground ? ' player-cluster-route--foreground' : ''}`,
    ...(route.foreground ? { 'pointer-events': 'none' } : {}),
    role: 'group',
    'aria-label': route.accessibleLabel,
  })
  appendSvg(routeGroup, 'path', {
    class: 'cluster-route-line player-cluster-route-path',
    d: route.path,
    fill: 'none',
    stroke: unresolved ? paint.mapUnresolved : paint.mapRoute,
    'stroke-width': CLUSTER_ROUTE_PRESENTATION.line.width,
    ...(unresolved ? { 'stroke-dasharray': CLUSTER_ROUTE_PRESENTATION.line.unresolvedDashArray } : {}),
    'aria-hidden': true,
  })

  const badge = appendSvg(routeGroup, 'g', { class: 'cluster-route-level player-cluster-route-level' })
  appendSvg(badge, 'rect', {
    class: 'cluster-route-label-bg',
    x: route.labelX - route.labelWidth / 2,
    y: route.labelY + CLUSTER_ROUTE_PRESENTATION.badge.topOffset,
    width: route.labelWidth,
    height: CLUSTER_ROUTE_PRESENTATION.badge.height,
    rx: CLUSTER_ROUTE_PRESENTATION.badge.cornerRadius,
    fill: paint.mapLabelBackground,
    stroke: paint.mapLabelBorder,
    'stroke-width': 1,
  })
  appendText(badge, route.label, {
    class: 'cluster-route-label',
    x: route.labelX,
    y: route.labelY + CLUSTER_ROUTE_PRESENTATION.badge.textBaselineOffset,
    fill: paint.mapText,
    'font-family': 'Consolas, monospace',
    'font-size': CLUSTER_ROUTE_PRESENTATION.labelFontSize,
    'text-anchor': 'middle',
  })

  if (route.destination) {
    appendSvg(routeGroup, 'circle', {
      class: 'cluster-exit-mark player-cluster-route-unknown-destination',
      cx: route.destination.position.x,
      cy: route.destination.position.y,
      r: CLUSTER_ROUTE_PRESENTATION.endpoint.radius,
      fill: paint.mapCard,
      stroke: paint.mapUnresolved,
      'stroke-width': CLUSTER_ROUTE_PRESENTATION.endpoint.strokeWidth,
    })
    appendText(routeGroup, route.destination.label, {
      class: 'cluster-exit-label player-cluster-route-unknown-label',
      x: route.destination.labelX,
      y: route.destination.labelY,
      fill: paint.mapUnresolved,
      'font-family': 'Consolas, monospace',
      'font-size': CLUSTER_ROUTE_PRESENTATION.labelFontSize,
      'text-anchor': 'end',
    })
  }
}

function appendClusterSystem(parent: SVGElement, system: PlayerSystemMarker, paint: PlayerMapPaint): void {
  const marker = appendSvg(parent, 'g', {
    class: `player-cluster-map-marker player-cluster-map-marker--${system.disclosure}`,
    role: 'group',
    'aria-label': system.label,
  })
  const geometry = appendSvg(marker, 'g', {
    class: 'player-cluster-map-marker-geometry',
    transform: `translate(${system.position.x} ${system.position.y})`,
    'aria-hidden': true,
  })
  if (system.disclosure === 'unknown') {
    appendSvg(geometry, 'circle', {
      class: 'player-cluster-map-marker-unknown',
      r: PLAYER_CLUSTER_UNKNOWN_MARKER_RADIUS,
      fill: paint.mapBackground,
      stroke: paint.textMuted,
      'stroke-width': 3,
    })
    return
  }

  const knownType = system.disclosure === 'known-type'
  const cardStroke = knownType ? paint.mapLabelBorder : paint.mapInstallation
  appendSvg(geometry, 'rect', {
    class: CLUSTER_SYSTEM_PRESENTATION_CLASSES.card,
    x: PLAYER_CLUSTER_SYSTEM_CARD.x,
    y: PLAYER_CLUSTER_SYSTEM_CARD.y,
    width: PLAYER_CLUSTER_SYSTEM_CARD.width,
    height: PLAYER_CLUSTER_SYSTEM_CARD.height,
    rx: PLAYER_CLUSTER_SYSTEM_CARD.cornerRadius,
    fill: paint.mapCard,
    stroke: cardStroke,
    'stroke-width': 1.5,
  })
  appendSvg(geometry, 'circle', {
    class: CLUSTER_SYSTEM_PRESENTATION_CLASSES.seal,
    cx: PLAYER_CLUSTER_SYSTEM_SEAL.x,
    cy: PLAYER_CLUSTER_SYSTEM_SEAL.y,
    r: PLAYER_CLUSTER_SYSTEM_SEAL.radius,
    fill: knownType ? paint.textSecondary : paint.mapInstallation,
  })
  appendText(geometry, system.label, {
    class: CLUSTER_SYSTEM_PRESENTATION_CLASSES.name,
    x: PLAYER_CLUSTER_SYSTEM_CARD_NAME_POSITION.x,
    y: PLAYER_CLUSTER_SYSTEM_CARD_NAME_POSITION.y,
    fill: knownType ? paint.textSecondary : paint.textPrimary,
    'font-family': 'Georgia, serif',
    'font-size': 14,
    'text-anchor': 'middle',
  })
}

function createSystemImage(
  documentScene: PlayerSystemDocument,
  label: string,
  paint: PlayerMapPaint,
): { svg: Blob; width: number; height: number } {
  const geometry = playerSystemGeometry(documentScene)
  const bounds = withTitleBand(geometry.bounds, label)
  const svg = createRootSvg(bounds, `${label} player Zone map`, label, paint)

  const orbitsGroup = appendSvg(svg, 'g', {
    class: 'player-system-orbits',
    'aria-label': 'Visible Orbit geometry',
    role: 'group',
  })
  for (const orbit of documentScene.orbits) {
    appendSvg(orbitsGroup, 'ellipse', {
      cx: orbit.center.x,
      cy: orbit.center.y,
      rx: orbit.radii.horizontal,
      ry: orbit.radii.vertical,
      transform: `rotate(${orbit.rotation} ${orbit.center.x} ${orbit.center.y})`,
      fill: 'none',
      stroke: paint.lineSoft,
      'stroke-width': 2,
      'stroke-dasharray': '3 6',
    })
  }

  const objectsGroup = appendSvg(svg, 'g', { 'aria-label': 'Player-visible objects', role: 'group' })
  for (const object of documentScene.objects) appendSystemObject(objectsGroup, object, paint)
  for (const orbit of documentScene.orbits) {
    if (orbit.hostId !== null) continue
    appendSvg(svg, 'circle', {
      class: 'player-system-unoccupied-center',
      cx: orbit.center.x,
      cy: orbit.center.y,
      r: 3,
      fill: paint.textMuted,
      'aria-hidden': true,
    })
  }
  return finishSvg(svg, bounds)
}

function appendSystemObject(parent: SVGElement, object: PlayerObjectMarker, paint: PlayerMapPaint): void {
  const presentation = playerObjectPresentation(object)
  const marker = appendSvg(parent, 'g', {
    class: object.disclosure === 'unknown'
      ? 'player-system-object-marker'
      : `player-system-object-marker player-system-object-marker--${object.disclosure}`,
    role: 'group',
    'aria-label': presentation.label,
    transform: `translate(${object.position.x} ${object.position.y})`,
  })
  if (object.disclosure === 'unknown') {
    appendSvg(marker, 'circle', {
      class: 'player-system-object-marker-art',
      r: 10,
      fill: paint.mapBackground,
      stroke: paint.textMuted,
      'stroke-width': 3,
    })
  } else if (presentation.glyph !== null) {
    appendText(marker, presentation.glyph, {
      class: 'player-system-object-glyph',
      x: 0,
      y: 8,
      fill: object.markerColor ?? (object.disclosure === 'revealed' ? paint.accent : paint.textSecondary),
      'font-family': 'Consolas, monospace',
      'font-size': 20,
      'text-anchor': 'middle',
      'aria-hidden': true,
    })
  }
  appendText(marker, presentation.label, {
    class: 'player-system-object-label',
    x: 16,
    y: 6,
    fill: paint.textPrimary,
    'font-family': 'Georgia, serif',
    'font-size': 16,
  })
}

function withTitleBand(bounds: SceneBounds, title: string): SceneBounds {
  const left = Math.floor(bounds.left - scenePadding)
  const top = Math.floor(bounds.top - scenePadding - titleBandHeight)
  const right = Math.ceil(Math.max(
    bounds.left + bounds.width + scenePadding,
    left + scenePadding * 2 + estimatedTitleWidth(title),
  ))
  const bottom = Math.ceil(bounds.top + bounds.height + scenePadding)
  const width = right - left
  const height = bottom - top
  if (![left, top, right, bottom, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
    throw new Error('A public map has invalid rendered bounds.')
  }
  return { left, top, width, height }
}

function estimatedTitleWidth(title: string): number {
  return Array.from(title).length * titleFontSize
}

function createRootSvg(
  bounds: SceneBounds,
  accessibleName: string,
  title: string,
  paint: PlayerMapPaint,
): SVGSVGElement {
  const svg = document.createElementNS(svgNamespace, 'svg')
  setAttributes(svg, {
    xmlns: svgNamespace,
    version: '1.1',
    role: 'img',
    'aria-label': accessibleName,
    viewBox: `${bounds.left} ${bounds.top} ${bounds.width} ${bounds.height}`,
    width: bounds.width,
    height: bounds.height,
    preserveAspectRatio: 'xMidYMid meet',
  })
  appendText(svg, title, {}, 'title')
  appendSvg(svg, 'rect', {
    x: bounds.left,
    y: bounds.top,
    width: bounds.width,
    height: bounds.height,
    fill: paint.mapBackground,
    'aria-hidden': true,
  })
  appendText(svg, title, {
    x: bounds.left + scenePadding,
    y: bounds.top + scenePadding + titleBandHeight / 2 + titleFontSize / 2,
    fill: paint.textPrimary,
    'font-family': 'Georgia, serif',
    'font-size': titleFontSize,
    'font-weight': 600,
  })
  return svg
}

function appendSvg(
  parent: SVGElement,
  tagName: string,
  attributes: Record<string, string | number | boolean>,
): SVGElement {
  const element = document.createElementNS(svgNamespace, tagName)
  setAttributes(element, attributes)
  parent.append(element)
  return element
}

function appendText(
  parent: SVGElement,
  value: string,
  attributes: Record<string, string | number | boolean>,
  tagName = 'text',
): SVGElement {
  const element = document.createElementNS(svgNamespace, tagName)
  setAttributes(element, attributes)
  element.textContent = value
  parent.append(element)
  return element
}

function setAttributes(element: SVGElement, attributes: Record<string, string | number | boolean>): void {
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value))
}

function finishSvg(svg: SVGSVGElement, bounds: SceneBounds): { svg: Blob; width: number; height: number } {
  const serialized = new XMLSerializer().serializeToString(svg)
  return {
    svg: new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' }),
    width: bounds.width,
    height: bounds.height,
  }
}
