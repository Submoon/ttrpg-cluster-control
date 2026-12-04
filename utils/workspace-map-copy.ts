import { initialClusterSystemPosition } from '../domain/workspace-cluster'
import { annotationGeometryFromPoints, annotationGeometryPoints, isMapAnnotationCollection, type MapAnnotation } from '../domain/map-annotations'
import { updateOwnerAnnotations } from '../domain/map-annotation-owners'
import { exportStarSystem } from '../domain/workspace-codec'
import { prepareJsonImport } from '../domain/workspace-json-import'
import { resolveSystemObjectBranch } from '../domain/workspace-object-branch'
import { captureEffectiveObjectAngles } from '../domain/workspace-placement'
import { routeContentsFor } from '../domain/workspace-route-objects'
import { isLocalWorkspace } from '../domain/workspace-schema'
import { isSystemFrameInsets, setWorkspaceSystemFrame, workspaceSystemFrame } from '../domain/workspace-system-frames'
import { isPoint, isRecord } from '../domain/workspace-validation'
import type { JsonImportSummary, LocalWorkspace, ObjectFieldSettings, Orbit, Point, RouteObject, StarSystem, StarSystemExport, SystemFrameInsets, SystemObject } from '../domain/workspace-model'
import { isSafeClusterScenePoint } from './cluster-map-geometry'
import { CONTINUOUS_MAP_LOCAL_ORIGIN, CONTINUOUS_MAP_SYSTEM_SCALE, projectWardenSystem, systemFrameInsetsFromRect, unprojectWardenClusterAnchor, unprojectWardenSystemMapPoint } from './continuous-map-projection'
import type { ContinuousMapRouteGeometry } from './continuous-map-route-geometry'
import { projectRouteObjects } from './route-object-geometry'
import { orbitRadii, orbitRotation, fromNormalizedMapPoint, toNormalizedMapPoint } from './system-map-geometry'
import { fitZoneObjectLanding } from './zone-object-branch'

export type MapCopySelection = { kind: 'zone'; id: string } | { kind: 'objects' | 'annotations'; ids: readonly string[] }

export interface MapPasteDestination {
  /** Position in the continuous Cluster scene, before the camera transform. */
  point: Point
  systemId?: string
  route?: { id: string; progression: number }
  /** Null means the Cluster layer. Absent means the Objects tool owns the paste. */
  annotationSystemId?: string | null
}

interface CatalogueMapCopy {
  kind: 'zone' | 'objects'
  /** A Zone or a group in a shared local frame, using the existing validated import format. */
  data: StarSystemExport
  detached: string[]
  frame?: SystemFrameInsets
}

type MapCopy = CatalogueMapCopy | { kind: 'annotations'; annotations: MapAnnotation[] }

export interface MapPasteProposal {
  workspace: LocalWorkspace
  target: { kind: 'zone' | 'objects' | 'route'; id: string; objectIds: string[]; name: string }
    | { kind: 'annotations'; annotationIds: string[]; systemId: string | null }
  detached: string[]
  keyChanges: JsonImportSummary['locationKeyReplacements']
  fieldChanges: string[]
}

// Keep the envelope on one line so native clipboard conversion cannot rewrite its delimiter.
const clipboardPrefix = 'TTRPG Cluster Control map copy 1 '
const maxClipboardLength = 16 * 1024 * 1024
const invalidCopy = 'The clipboard does not contain a valid map copy.'

export function writeMapCopyText(copy: MapCopy): string {
  const text = clipboardPrefix + JSON.stringify(copy)
  if (text.length > maxClipboardLength) throw new Error('This map copy is too large for the clipboard.')
  return text
}

export function readMapCopyText(text: string): unknown {
  if (!text.startsWith(clipboardPrefix) || text.length > maxClipboardLength) throw new Error(invalidCopy)
  try {
    return JSON.parse(text.slice(clipboardPrefix.length))
  } catch {
    throw new Error(invalidCopy)
  }
}

function projectionFor(workspace: LocalWorkspace, system: StarSystem, index: number) {
  return projectWardenSystem(system, workspace.layout.systemPositions[system.id] ?? initialClusterSystemPosition(index),
    workspace.layout, undefined, workspaceSystemFrame(workspace, system.id))
}

function transformAnnotation(annotation: MapAnnotation, transform: (point: Point) => Point): MapAnnotation {
  const { geometry } = annotation
  const translated = annotationGeometryFromPoints(geometry.kind, annotationGeometryPoints(geometry).map(transform))
  if (!translated) throw new Error('The annotation geometry does not fit at this map position.')
  return { ...annotation, geometry: translated }
}

/** Projects the selected marks into one Cluster scene so a mixed-owner group can move as a unit. */
function captureAnnotations(workspace: LocalWorkspace, ids: readonly string[]): MapAnnotation[] {
  const requested = new Set(ids)
  const copied = new Map(workspace.cluster.annotations.filter(mark => requested.has(mark.id))
    .map(mark => [mark.id, transformAnnotation(mark, point => ({ ...point }))]))
  workspace.cluster.systems.forEach((system, index) => {
    const selected = system.annotations.filter(mark => requested.has(mark.id))
    if (!selected.length) return
    const projection = projectionFor(workspace, system, index)
    for (const mark of selected) copied.set(mark.id, transformAnnotation(mark, projection.projectLocalPoint))
  })
  if (!requested.size || copied.size !== requested.size) throw new Error('The selected annotations are no longer available.')
  return [...requested].map(id => copied.get(id)!)
}

function prepareAnnotationPaste(workspace: LocalWorkspace, annotations: unknown, destination: MapPasteDestination): MapPasteProposal {
  const systemId = destination.annotationSystemId
  if (systemId === undefined) throw new Error('Switch to the Annotations tool to paste these annotations.')
  if (!isMapAnnotationCollection(annotations) || !annotations.length
    || new Set(annotations.map(mark => mark.id)).size !== annotations.length) throw new Error(invalidCopy)
  const firstPoint = annotationGeometryPoints(annotations[0]!.geometry)[0]!
  const index = workspace.cluster.systems.findIndex(system => system.id === systemId)
  const system = workspace.cluster.systems[index]
  if (systemId !== null && !system) throw new Error('The destination Zone is no longer available.')
  const projection = system ? projectionFor(workspace, system, index) : null
  const marks = annotations.map(annotation => ({
    ...transformAnnotation(annotation, point => {
      const translated = { x: destination.point.x + (point.x - firstPoint.x), y: destination.point.y + (point.y - firstPoint.y) }
      return projection ? projection.unprojectLocalPoint(translated) : translated
    }),
    id: crypto.randomUUID(),
  }))
  const next = updateOwnerAnnotations(workspace, systemId === null ? { kind: 'cluster' } : { kind: 'system', id: systemId },
    existing => [...existing, ...marks])
  if (!isLocalWorkspace(next)) throw new Error('The annotations could not be placed safely.')
  return {
    workspace: next, target: { kind: 'annotations', annotationIds: marks.map(mark => mark.id), systemId },
    detached: [], keyChanges: [], fieldChanges: [],
  }
}

function omittedRoutes(workspace: LocalWorkspace, systemId: string | null, pointIds: ReadonlySet<string>): string[] {
  return workspace.cluster.routes.filter(route => (systemId !== null && (route.fromSystemId === systemId || route.toSystemId === systemId))
    || (route.fromPointId !== null && pointIds.has(route.fromPointId))
    || (route.toPointId !== null && pointIds.has(route.toPointId)))
    .map(route => `Jump Route: ${route.name ?? `Jump-${route.jumpLevel}`}`)
}

function copiedFields(settings: ObjectFieldSettings, objects: readonly SystemObject[]): ObjectFieldSettings {
  const fieldIds = new Set(objects.flatMap(object => [...Object.keys(object.customFieldValues ?? {}), ...object.playerFieldMasks]))
  return {
    ...settings,
    atmosphereOptions: settings.atmosphereOptions.filter(option => objects.some(object => object.atmosphere === option)),
    portClassOptions: settings.portClassOptions.filter(option => objects.some(object => object.portClass === option)),
    customFields: settings.customFields.filter(field => fieldIds.has(field.id)),
  }
}

function copiedZoneFrame(workspace: LocalWorkspace, systemId: string): SystemFrameInsets | undefined {
  const frame = workspaceSystemFrame(workspace, systemId)
  if (!frame) return undefined
  const index = workspace.cluster.systems.findIndex(system => system.id === systemId)
  const system = workspace.cluster.systems[index]!
  if (!system.objects.some(object => object.legacyZonePlacement)) return frame
  // A new copy keeps the old positions by growing its frame, without relying on migration exceptions.
  const projection = projectionFor(workspace, system, index)
  const content = systemFrameInsetsFromRect(projection.anchor, projection.envelope)
  return {
    left: Math.max(frame.left, content.left), right: Math.max(frame.right, content.right),
    top: Math.max(frame.top, content.top), bottom: Math.max(frame.bottom, content.bottom),
  }
}

function pastedFieldChanges(before: ObjectFieldSettings, after: ObjectFieldSettings): string[] {
  const oldFields = new Map(before.customFields.map(field => [field.id, field]))
  const changes = after.customFields.flatMap(field => {
    const old = oldFields.get(field.id)
    if (!old) return [`New custom Field: ${field.name}`]
    return JSON.stringify(old.applicability) === JSON.stringify(field.applicability)
      ? [] : [`Expanded applicability: ${field.name}`]
  })
  for (const [label, previous, next] of [
    ['Atmosphere', before.atmosphereOptions, after.atmosphereOptions],
    ['Port class', before.portClassOptions, after.portClassOptions],
  ] as const) {
    const added = next.filter(option => !previous.includes(option))
    if (added.length) changes.push(`${label} choices added: ${added.join(', ')}`)
  }
  return changes
}

/** Captures the committed data, including effective geometry for roots detached from their former parent. */
export function captureMapCopy(
  workspace: LocalWorkspace,
  selection: MapCopySelection,
  routes?: ReadonlyMap<string, ContinuousMapRouteGeometry>,
): MapCopy {
  if (selection.kind === 'annotations') return { kind: 'annotations', annotations: captureAnnotations(workspace, selection.ids) }
  if (selection.kind === 'zone') {
    const data = exportStarSystem(workspace, selection.id)
    const frame = copiedZoneFrame(workspace, selection.id)
    return {
      kind: 'zone', data: { ...data, objectFieldSettings: copiedFields(data.objectFieldSettings, data.system.objects) },
      detached: omittedRoutes(workspace, selection.id, new Set()), ...(frame && { frame }),
    }
  }

  const requested = new Set(selection.ids)
  const objects: SystemObject[] = []
  const orbits: Orbit[] = []
  const detached: string[] = []
  const layout: StarSystemExport['layout'] = { version: 1, orbitRadii: {}, orbitRotations: {}, objectAngles: {} }
  let origin: Point | undefined
  const selectedIds = new Set<string>()
  const branches = [
    ...workspace.cluster.systems.map((system, index) => ({
      contents: system,
      positions: () => new Map(projectionFor(workspace, system, index).objects.map(object => [object.id, object.scenePosition])),
    })),
    ...workspace.cluster.routes.flatMap(route => {
      const contents = routeContentsFor(workspace.cluster, route.id)
      if (!contents) return []
      return [{ contents, positions: () => {
        const curve = routes?.get(route.id)
        if (!curve) throw new Error('Show the selected object’s Jump Route on the map before copying it.')
        return projectRouteObjects(contents, curve, workspace.layout).positions
      } }]
    }),
  ]
  for (const { contents, positions } of branches) {
    const objectIds = new Set<string>()
    const orbitIds = new Set<string>()
    for (const object of contents.objects) {
      if (!requested.has(object.id)) continue
      selectedIds.add(object.id)
      if (objectIds.has(object.id)) continue
      const branch = resolveSystemObjectBranch(contents, object.id)!
      for (const id of branch.objectIds) objectIds.add(id)
      for (const id of branch.orbitIds) orbitIds.add(id)
    }
    if (!objectIds.size) continue
    const points = positions()
    for (const object of contents.objects) {
      if (!objectIds.has(object.id)) continue
      let placement: SystemObject['placement']
      if (object.placement.kind === 'orbit' && orbitIds.has(object.placement.orbitId)) {
        placement = { ...object.placement }
      } else {
        const point = points.get(object.id)
        if (!point) throw new Error('A selected object has no map position.')
        origin ??= point
        placement = { kind: 'system', ...toNormalizedMapPoint({
          x: CONTINUOUS_MAP_LOCAL_ORIGIN.x + (point.x - origin.x) / CONTINUOUS_MAP_SYSTEM_SCALE,
          y: CONTINUOUS_MAP_LOCAL_ORIGIN.y + (point.y - origin.y) / CONTINUOUS_MAP_SYSTEM_SCALE,
        }) }
        if (object.placement.kind === 'orbit') detached.push(`${object.name}: parent Orbit`)
      }
      const copy: SystemObject = { ...object, placement }
      delete copy.legacyZonePlacement
      if (copy.jumpStationId && !objectIds.has(copy.jumpStationId)) {
        const station = contents.objects.find(candidate => candidate.id === copy.jumpStationId)
        detached.push(`${copy.name}: Station link${station ? ` to ${station.name}` : ''}`)
        copy.jumpStationId = null
      }
      objects.push(copy)
    }
    for (const orbit of contents.orbits) {
      if (!orbitIds.has(orbit.id)) continue
      orbits.push(orbit)
      layout.orbitRadii[orbit.id] = orbitRadii(contents, orbit, workspace.layout)
      layout.orbitRotations![orbit.id] = orbitRotation(orbit, workspace.layout)
    }
    Object.assign(layout.objectAngles, captureEffectiveObjectAngles(workspace, contents, orbitIds))
  }
  if (!objects.length || selectedIds.size !== requested.size) throw new Error('The selected map objects are no longer available.')
  detached.push(...omittedRoutes(workspace, null, new Set(objects.map(object => object.id))))

  const data: StarSystemExport = {
    format: 'ttrpg-cluster-control-map', version: 6, type: 'system',
    system: { id: crypto.randomUUID(), name: 'Copied objects', publication: 'hidden', objects, orbits, annotations: [] },
    objectFieldSettings: copiedFields(workspace.objectFieldSettings, objects),
    layout,
  }
  return { kind: 'objects', data, detached }
}

/** Prepares one detached candidate through the same identity, key and Field rules as Zone import. */
export function prepareMapPaste(workspace: LocalWorkspace, value: unknown, destination: MapPasteDestination): MapPasteProposal {
  if (!isPoint(destination.point) || !isSafeClusterScenePoint(destination.point)) {
    throw new Error('Choose a valid position on the map.')
  }
  if (isRecord(value) && value.kind === 'annotations') return prepareAnnotationPaste(workspace, value.annotations, destination)
  if (!isRecord(value) || (value.kind !== 'zone' && value.kind !== 'objects')
    || !isRecord(value.data) || value.data.type !== 'system' || value.data.version !== 6
    || (value.frame !== undefined && (value.kind !== 'zone' || !isSystemFrameInsets(value.frame)))
    || !Array.isArray(value.detached) || !value.detached.every(item => typeof item === 'string')) throw new Error(invalidCopy)
  if (destination.annotationSystemId !== undefined) throw new Error('Switch to the Objects tool to paste this map copy.')
  const inserted = prepareJsonImport(workspace, value.data, unprojectWardenClusterAnchor(destination.point), 'copied-values')
  let next = inserted.workspace
  const copy = next.cluster.systems.at(-1)!
  const objectIds = copy.objects.map(object => object.id)
  const common = {
    detached: value.detached, keyChanges: inserted.summary.locationKeyReplacements,
    fieldChanges: pastedFieldChanges(workspace.objectFieldSettings, next.objectFieldSettings),
  }
  if (value.kind === 'zone') {
    if (value.frame) next = setWorkspaceSystemFrame(next, copy.id, value.frame)
    if (!isLocalWorkspace(next)) throw new Error('The Zone frame does not fit at this position.')
    return { ...common, workspace: next, target: { kind: 'zone', id: copy.id, objectIds, name: copy.name } }
  }

  const roots = copy.objects.filter(object => object.placement.kind === 'system')
  if (!roots.length || copy.annotations.length || copy.orbits.some(orbit => orbit.hostId === null)) throw new Error(invalidCopy)
  const root = roots[0]!
  const systemIndex = workspace.cluster.systems.findIndex(system => system.id === destination.systemId)
  const system = workspace.cluster.systems[systemIndex]
  const systems = next.cluster.systems.slice(0, -1)
  const systemPositions = { ...next.layout.systemPositions }
  delete systemPositions[copy.id]
  next = { ...next, cluster: { ...next.cluster, systems }, layout: { ...next.layout, systemPositions } }
  if (system) {
    const projection = projectionFor(workspace, system, systemIndex)
    const objects = copy.objects.map(object => placeCopiedObject(object, projection, destination.point))
    systems[systemIndex] = { ...system, objects: [...system.objects, ...objects], orbits: [...system.orbits, ...copy.orbits] }
    const fitted = fitZoneObjectLanding(workspace, next, system.id, root.id, { movedObjectIds: objectIds })
    next = fitted.workspace
    if (!isLocalWorkspace(next)) throw new Error('The copy could not be placed safely in this Zone.')
    return { ...common, workspace: next, target: { kind: 'objects', id: system.id, objectIds, name: root.name } }
  }

  const route = destination.route
  if (!route || !workspace.cluster.routes.some(candidate => candidate.id === route.id)) {
    throw new Error('Choose a destination inside a Zone or on a Jump Route.')
  }
  if (roots.length !== 1) throw new Error('Choose a Zone to paste this group and preserve its arrangement.')
  const hostedOrbits = copy.orbits.filter((orbit): orbit is Extract<Orbit, { hostId: string }> => orbit.hostId !== null)
  const contents = routeContentsFor(workspace.cluster, route.id) ?? { objects: [], orbits: [] }
  const objects: RouteObject[] = copy.objects.map(object => ({
    ...object,
    placement: object.placement.kind === 'orbit' ? object.placement : { kind: 'route', progression: route.progression },
  }))
  next.cluster = { ...next.cluster, routeContents: { ...next.cluster.routeContents, [route.id]: {
    objects: [...contents.objects, ...objects], orbits: [...contents.orbits, ...hostedOrbits],
  } } }
  if (!isLocalWorkspace(next)) throw new Error('This branch is incompatible with the destination Jump Route.')
  return { ...common, workspace: next, target: { kind: 'route', id: route.id, objectIds, name: root.name } }
}

function placeCopiedObject(object: SystemObject, projection: ReturnType<typeof projectionFor>, point: Point): SystemObject {
  if (object.placement.kind === 'orbit') return object
  const local = fromNormalizedMapPoint(object.placement)
  return { ...object, placement: { kind: 'system', ...unprojectWardenSystemMapPoint(projection, {
    x: point.x + (local.x - CONTINUOUS_MAP_LOCAL_ORIGIN.x) * projection.scale,
    y: point.y + (local.y - CONTINUOUS_MAP_LOCAL_ORIGIN.y) * projection.scale,
  }) } }
}
