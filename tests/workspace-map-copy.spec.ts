import { expect, test } from '@playwright/test'
import type { MapAnnotation } from '../domain/map-annotations'
import { addStarSystem, createLocalWorkspace, createSystemObject, restoreLocalWorkspace, setWorkspaceSystemFrame, type SystemObject } from '../domain/workspace'
import { buildContinuousWardenRouteGeometries } from '../utils/continuous-warden-routes'
import { projectWardenSystem } from '../utils/continuous-map-projection'
import { captureMapCopy, prepareMapPaste, readMapCopyText, writeMapCopyText } from '../utils/workspace-map-copy'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'

function planet(id: string, placement: SystemObject['placement']): SystemObject {
  return {
    id, name: id, family: 'CelestialBody', subtype: 'planet',
    publication: 'revealed', description: 'Private preparation', playerText: '', playerFieldMasks: [], placement,
  }
}

test('pasting a legacy copy keeps its hosted branch and notes with new identities @pure', () => {
  const workspace = createLocalWorkspace('Reach', 'Origin')
  const zone = workspace.cluster.systems[0]!
  zone.objects = [planet('PL-01', { kind: 'system', x: 0.5, y: 0.5 }), planet('PL-02', { kind: 'orbit', orbitId: 'ring' })]
  zone.orbits = [{ id: 'ring', hostId: 'PL-01', order: 1 }]
  workspace.layout.orbitRadii.ring = { horizontal: 54, vertical: 42 }

  const copy = captureMapCopy(workspace, { kind: 'objects', ids: ['PL-01', 'PL-02'] })
  if (copy.kind !== 'objects') throw new Error('Expected copied objects.')
  expect(copy.data.version).toBe(7)
  const legacy = {
    ...copy,
    data: {
      ...copy.data,
      version: 6,
      system: {
        ...copy.data.system,
        objects: copy.data.system.objects.map(object => ({ ...object, locationKey: object.id })),
      },
    },
  }
  const result = prepareMapPaste(workspace, readMapCopyText(`TTRPG Cluster Control map copy 1 ${JSON.stringify(legacy)}`), {
    point: { x: 252, y: 225 }, systemId: zone.id,
  })
  const pasted = result.workspace.cluster.systems[0]!
  const [host, member] = pasted.objects.slice(2)
  const orbit = pasted.orbits[1]!

  expect(result.workspace.cluster.systems).toHaveLength(1)
  expect(pasted.objects).toHaveLength(4)
  expect(zone.objects).toHaveLength(2)
  expect(host).toMatchObject({ name: 'PL-01', description: 'Private preparation', publication: 'revealed' })
  expect(host?.id).not.toBe('PL-01')
  expect(orbit).toMatchObject({ hostId: host?.id, order: 1 })
  expect(member?.placement).toEqual({ kind: 'orbit', orbitId: orbit.id })
  expect(result.workspace.layout.orbitRadii[orbit.id]).toEqual({ horizontal: 54, vertical: 42 })
  expect(host).not.toHaveProperty('locationKey')
  expect(member).not.toHaveProperty('locationKey')
})

test('a group copied across Zones preserves its scene offsets in one destination Zone @pure', () => {
  const initial = createLocalWorkspace('Source', 'Origin')
  const { workspace, system: neighbor } = addStarSystem(initial, 'Neighbor')
  const origin = workspace.cluster.systems[0]!
  origin.objects = [planet('PL-01', { kind: 'system', x: 0.5, y: 0.5 })]
  neighbor.objects = [planet('PL-02', { kind: 'system', x: 0.5, y: 0.5 })]
  workspace.layout.systemPositions[origin.id] = { x: 0.18, y: 0.35 }
  workspace.layout.systemPositions[neighbor.id] = { x: 0.28, y: 0.40 }

  const copy = captureMapCopy(workspace, { kind: 'objects', ids: ['PL-01', 'PL-02'] })
  const destination = createLocalWorkspace('Destination', 'Landing')
  const zone = destination.cluster.systems[0]!
  const result = prepareMapPaste(destination, copy, { systemId: zone.id, point: { x: 245, y: 225 } })
  const projection = projectWardenSystem(result.workspace.cluster.systems[0]!, { x: 0.18, y: 0.35 }, result.workspace.layout)
  const first = projection.objects[0]!.scenePosition
  const second = projection.objects[1]!.scenePosition
  expect(first).toEqual({ x: 245, y: 225 })
  expect(second.x - first.x).toBeCloseTo(73.6)
  expect(second.y - first.y).toBeCloseTo(18.4)
  expect(() => prepareMapPaste(workspace, copy, { systemId: origin.id, point: { x: 245, y: 225 } })).toThrow(/destination Zone/)
  expect(origin.objects).toHaveLength(1)
})

test('copying a route object can place its branch on another point of a route @pure', () => {
  const { workspace, root, route } = workspaceWithRouteObjects()
  const encounterTables = [
    { id: 'boarding', name: 'Boarding', entries: [{ title: 'Boarding party', notes: 'Warden preparation', rangeStart: 10, rangeEnd: 29 }] },
    { id: 'distress', name: 'Distress', entries: [{ title: 'Signal', notes: 'Relay channel', rangeStart: 0, rangeEnd: 99 }] },
  ]
  const contentsWithTable = workspace.cluster.routeContents[route.id]!
  contentsWithTable.objects = [{ ...root, encounterTables }, ...contentsWithTable.objects.slice(1)]
  const projections = workspace.cluster.systems.map(zone => projectWardenSystem(zone, workspace.layout.systemPositions[zone.id]!, workspace.layout))
  const routes = buildContinuousWardenRouteGeometries({ routes: [route], projections, detailSystemIds: new Set() })
  const copy = captureMapCopy(workspace, { kind: 'objects', ids: [root.id] }, routes)
  const result = prepareMapPaste(workspace, copy, { point: { x: 340, y: 225 }, route: { id: route.id, progression: 0.75 } })
  const contents = result.workspace.cluster.routeContents[route.id]!
  const [copiedHost, copiedOccupant] = contents.objects.slice(2)
  const copiedOrbit = contents.orbits[1]!
  expect(copiedHost?.placement).toEqual({ kind: 'route', progression: 0.75 })
  expect(copiedHost?.encounterTables).toEqual(encounterTables)
  expect(copiedOccupant?.placement).toEqual({ kind: 'orbit', orbitId: copiedOrbit.id })
  expect(copiedOrbit.hostId).toBe(copiedHost?.id)
  expect(workspace.cluster.routeContents[route.id]?.objects).toHaveLength(2)
})

test('a copied Jump Point drops its external Station link even in the same Zone @pure', () => {
  const workspace = createLocalWorkspace('Reach', 'Origin')
  const zone = workspace.cluster.systems[0]!
  const station = createSystemObject(zone, 'station')
  zone.objects = [station]
  const point = { ...createSystemObject(zone, 'jump-point'), jumpStationId: station.id }
  zone.objects.push(point)
  const copy = captureMapCopy(workspace, { kind: 'objects', ids: [point.id] })
  const result = prepareMapPaste(workspace, copy, { systemId: zone.id, point: { x: 245, y: 225 } })
  const pasted = result.workspace.cluster.systems[0]!.objects.at(-1)
  expect(result.detached).toEqual([`${point.name}: Station link to ${station.name}`])
  expect(pasted?.jumpStationId).toBeNull()
  expect(point.jumpStationId).toBe(station.id)
})

test('a clipboard Zone reuses local annotations and frame geometry in a different Cluster @pure', () => {
  const { workspace, route } = workspaceWithRouteObjects()
  const zone = workspace.cluster.systems[0]!
  const annotation = { id: 'keep-out', geometry: { kind: 'text' as const, anchor: { x: 470, y: 190 } },
    label: 'Keep out', color: '#b45309', playerShared: true }
  const frame = { top: 50, right: 80, bottom: 60, left: 80 }
  zone.annotations = [annotation]
  zone.encounterTable = [{ title: 'Local patrol', notes: 'Call on approach', rangeStart: 0, rangeEnd: 49 }]
  const station = createSystemObject(zone, 'station')
  station.encounterTable = [{ title: 'Inspection', notes: 'Use docking channel', rangeStart: 80, rangeEnd: 99 }]
  zone.objects = [station]
  const source = setWorkspaceSystemFrame(workspace, zone.id, frame)
  const target = createLocalWorkspace('Other Reach', 'Home')
  const text = writeMapCopyText(captureMapCopy(source, { kind: 'zone', id: zone.id }))
  const result = prepareMapPaste(target, readMapCopyText(text), { point: { x: 530, y: 230 } })
  const copy = result.workspace.cluster.systems[1]!
  expect(copy.id).not.toBe(zone.id)
  expect(copy.annotations[0]).toEqual({ ...annotation, id: expect.any(String) })
  expect(copy.annotations[0]?.id).not.toBe(annotation.id)
  expect(copy.encounterTable).toEqual(zone.encounterTable)
  expect(copy.objects[0]).toMatchObject({ encounterTable: station.encounterTable })
  expect(copy.objects[0]?.id).not.toBe(station.id)
  expect(result.workspace.layout.systemFrames?.[copy.id]).toEqual(frame)
  expect(result.workspace.cluster.routes).toEqual([])
  expect(result.detached).toEqual([`Jump Route: Jump-${route.jumpLevel}`])
})

test('an incompatible Field prevents a cross-Cluster paste without changing the destination @pure', () => {
  const source = createLocalWorkspace('Source', 'Origin')
  const zone = source.cluster.systems[0]!
  zone.objects = [{ ...planet('PL-01', { kind: 'system', x: 0.5, y: 0.5 }), customFieldValues: { survey: 14 } }]
  source.objectFieldSettings.customFields = [{ id: 'survey', name: 'Survey', type: 'number', playerShared: false }]
  const target = createLocalWorkspace('Destination', 'Landing')
  target.objectFieldSettings.customFields = [{ id: 'target-survey', name: 'Survey', type: 'text', playerShared: false }]
  const before = structuredClone(target)
  const clipboard = captureMapCopy(source, { kind: 'objects', ids: ['PL-01'] })
  expect(() => prepareMapPaste(target, clipboard, { systemId: target.cluster.systems[0]!.id, point: { x: 245, y: 225 } }))
    .toThrow('Custom field "Survey" conflicts with an existing field definition.')
  expect(target).toEqual(before)
})

test('pasting a Zone with retained legacy positions grows the copied frame around those positions @pure', () => {
  const initial = createLocalWorkspace('Legacy Cluster', 'Relay')
  const zone = initial.cluster.systems[0]!
  const placement = { kind: 'system', x: 1.35, y: 0.5 } as const
  zone.objects = [{ ...createSystemObject(zone, 'vessel'), placement }]
  initial.layout.systemFrames = { [zone.id]: { left: 60, right: 60, top: 44, bottom: 44 } }
  const source = restoreLocalWorkspace({ ...initial, version: 5 })
  if (!source) throw new Error('The supported legacy workspace should hydrate.')
  expect(source.cluster.systems[0]?.objects[0]?.legacyZonePlacement).toBeDefined()

  const target = createLocalWorkspace('Destination', 'Home')
  const copy = captureMapCopy(source, { kind: 'zone', id: zone.id })
  const result = prepareMapPaste(target, copy, { point: { x: 610, y: 260 } })
  const pasted = result.workspace.cluster.systems[1]!
  expect(pasted.objects[0]?.placement).toEqual(placement)
  expect(pasted.objects[0]?.legacyZonePlacement).toBeUndefined()
  expect(result.workspace.layout.systemFrames?.[pasted.id]?.right).toBeGreaterThan(141)
})

test('cross-Cluster paste reviews affected Fields and leaves unused options in the source @pure', () => {
  const source = createLocalWorkspace('Source', 'Origin')
  const zone = source.cluster.systems[0]!
  source.objectFieldSettings.atmosphereOptions.push('Unrelated option')
  source.objectFieldSettings.nativePlayerSharing.atmosphere = true
  source.objectFieldSettings.customFields = [{ id: 'survey', name: 'Survey', type: 'number', playerShared: false }]
  zone.objects = [{ ...planet('PL-01', { kind: 'system', x: 0.5, y: 0.5 }), customFieldValues: { survey: 14 } }]

  const target = createLocalWorkspace('Destination', 'Home')
  const clipboard = captureMapCopy(source, { kind: 'objects', ids: ['PL-01'] })
  const result = prepareMapPaste(target, clipboard, { systemId: target.cluster.systems[0]!.id, point: { x: 245, y: 225 } })
  expect(result.fieldChanges).toEqual(['New custom Field: Survey'])
  expect(result.workspace.objectFieldSettings.atmosphereOptions).toEqual(target.objectFieldSettings.atmosphereOptions)
  expect(result.workspace.objectFieldSettings.nativePlayerSharing).toEqual(target.objectFieldSettings.nativePlayerSharing)
})

test('copied native Field values use the retained spelling of equivalent destination choices @pure', () => {
  const source = createLocalWorkspace('Source', 'Origin')
  const zone = source.cluster.systems[0]!
  source.objectFieldSettings.atmosphereOptions = ['Thin atmosphere']
  source.objectFieldSettings.portClassOptions = ['Local port']
  zone.objects = [
    { ...planet('PL-01', { kind: 'system', x: 0.5, y: 0.5 }), atmosphere: 'Thin atmosphere' },
    { ...createSystemObject(zone, 'station'), portClass: 'Local port' },
  ]
  const target = createLocalWorkspace('Destination', 'Home')
  target.objectFieldSettings.atmosphereOptions = ['Thin Atmosphere']
  target.objectFieldSettings.portClassOptions = ['Local Port']

  const clipboard = captureMapCopy(source, { kind: 'zone', id: zone.id })
  const result = prepareMapPaste(target, clipboard, { point: { x: 520, y: 265 } })
  const copied = result.workspace.cluster.systems[1]!
  expect(copied.objects[0]?.atmosphere).toBe('Thin Atmosphere')
  expect(copied.objects[1]?.portClass).toBe('Local Port')
  expect(result.fieldChanges).toEqual([])
})

test('pasting mixed-owner annotations preserves their positions and scale in the destination layer @pure', () => {
  const workspace = createLocalWorkspace('Reach', 'Origin')
  const zone = workspace.cluster.systems[0]!
  const local: MapAnnotation = {
    id: 'local', geometry: { kind: 'rectangle', corners: [{ x: 480, y: 280 }, { x: 580, y: 330 }] },
    label: 'Danger', color: '#b45309', playerShared: true,
  }
  const cluster = { id: 'cluster-mark', geometry: { kind: 'text' as const, anchor: { x: 274.48, y: 234.8 } },
    label: 'Signal', color: '#b45309', playerShared: false }
  zone.annotations = [local]
  workspace.cluster.annotations = [cluster]

  const copy = captureMapCopy(workspace, { kind: 'annotations', ids: [local.id, cluster.id] })
  const result = prepareMapPaste(workspace, readMapCopyText(writeMapCopyText(copy)), {
    point: { x: 450, y: 250 }, annotationSystemId: null,
  })
  const [rectangle, signal] = result.workspace.cluster.annotations.slice(1)
  expect(rectangle).toMatchObject({ label: 'Danger', playerShared: true,
    geometry: { kind: 'rectangle', corners: [{ x: 450, y: 250 }, { x: 470, y: 260 }] } })
  expect(signal?.geometry).toEqual({ kind: 'text', anchor: { x: 480, y: 260 } })
  expect(rectangle?.id).not.toBe(local.id)
  expect(signal?.id).not.toBe(cluster.id)
  expect(result.workspace.cluster.systems[0]?.annotations).toEqual([local])
})
