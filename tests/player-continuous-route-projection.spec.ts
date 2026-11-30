import { expect, test } from './fixtures'
import type { PlayerClusterDocument } from '../domain/player-projection'
import { continuousMapRoundedRectBoundaryPoint } from '../utils/continuous-map-route-geometry'
import { continuousSystemFrames } from '../utils/continuous-system-frames'
import { projectPlayerContinuousMap } from '../utils/player-continuous-map-projection'
import { projectPlayerContinuousRouteEndpoints } from '../utils/player-continuous-route-projection'

function publicDocument(): PlayerClusterDocument {
  return {
    format: 'ttrpg-cluster-control-player',
    version: 4,
    annotations: [],
    routeBranches: [],
    title: 'Pilgrim Reach',
    systems: [
      {
        id: 'system-1',
        position: { x: 100, y: 200 },
        annotations: [],
        disclosure: 'revealed',
        type: 'star-system',
        label: 'Vesper',
        map: {
          objects: [{
            id: 'object-1',
            position: { x: 280, y: 200 },
            placement: { kind: 'system' },
            disclosure: 'revealed',
            family: 'JumpPoint',
            subtype: 'jump-point',
            label: 'North Aperture',
            playerText: '',
            fields: [],
          }],
          orbits: [],
        },
      },
      {
        id: 'system-2',
        position: { x: 700, y: 420 },
        annotations: [],
        disclosure: 'revealed',
        type: 'star-system',
        label: 'Morrow',
        map: {
          objects: [{
            id: 'object-2',
            position: { x: 680, y: 210 },
            placement: { kind: 'system' },
            disclosure: 'revealed',
            family: 'JumpPoint',
            subtype: 'jump-point',
            label: 'Sable Mouth',
            playerText: '',
            fields: [],
          }],
          orbits: [],
        },
      },
    ],
    routes: [
      {
        id: 'route-1',
        jumpLevel: 3,
        fromSystemId: 'system-1',
        fromPointId: 'object-1',
        destination: { kind: 'system', systemId: 'system-2', pointId: 'object-2' },
      },
      {
        id: 'route-2',
        jumpLevel: 2,
        fromSystemId: 'system-1',
        fromPointId: 'object-1',
        destination: { kind: 'unknown', position: { x: 340, y: 120 }, label: 'Unknown destination' },
      },
    ],
  }
}

test('public route endpoints attach only to independently Revealed Jump Points at detail @pure', () => {
  const document = publicDocument()
  const systems = projectPlayerContinuousMap(document).systems
  const frames = continuousSystemFrames(systems.flatMap(system => system.geometry ? [{
    id: system.id,
    anchor: system.anchor,
    envelope: system.geometry.envelope,
  }] : []))
  const origin = systems[0]!
  const destination = systems[1]!
  const originMarker = document.systems[0]!
  const destinationMarker = document.systems[1]!
  const originPoint = origin.geometry!.objects[0]!.scenePosition
  const destinationPoint = destination.geometry!.objects[0]!.scenePosition
  const originEdge = (toward: { x: number; y: number }) =>
    continuousMapRoundedRectBoundaryPoint(origin.anchor, frames.get(origin.id)!, toward)
  const destinationEdge = (toward: { x: number; y: number }) =>
    continuousMapRoundedRectBoundaryPoint(destination.anchor, frames.get(destination.id)!, toward)
  const overview = projectPlayerContinuousRouteEndpoints(document, systems, new Set())
  const originDetailed = projectPlayerContinuousRouteEndpoints(document, systems, new Set(['system-1']))
  const bothDetailed = projectPlayerContinuousRouteEndpoints(document, systems, new Set(['system-1', 'system-2']))

  expect(overview[0]).toMatchObject({
    start: originEdge(destinationMarker.position),
    end: destinationEdge(originMarker.position),
    originLabel: 'North Aperture (Vesper)',
    destinationLabel: 'Sable Mouth (Morrow)',
  })
  expect(originDetailed[0]?.start).toEqual(originPoint)
  expect(originDetailed[0]?.end).toEqual(destinationEdge(originPoint))
  expect(bothDetailed[0]).toMatchObject({
    start: originPoint,
    end: destinationPoint,
    originLabel: 'North Aperture (Vesper)',
    destinationLabel: 'Sable Mouth (Morrow)',
    accessibleLabel: 'Jump Level 3 from North Aperture (Vesper) to Sable Mouth (Morrow)',
  })

  const unassociatedDocument = publicDocument()
  unassociatedDocument.routes = [{
    id: 'unassociated',
    jumpLevel: 1,
    fromSystemId: 'system-1',
    destination: { kind: 'system', systemId: 'system-2' },
  }]
  const unassociated = projectPlayerContinuousRouteEndpoints(unassociatedDocument, systems, new Set())[0]
  expect(unassociated?.start).toEqual(originEdge(destination.anchor))
  expect(unassociated?.end).toEqual(destinationEdge(origin.anchor))
})

test('anonymous public destinations retain exact authorized geometry and generic labels @pure', () => {
  const document = publicDocument()
  const systems = projectPlayerContinuousMap(document).systems
  const origin = systems[0]!
  const originPoint = origin.geometry!.objects[0]!.scenePosition
  const unknownExit = document.routes[1]!.destination
  if (unknownExit.kind !== 'unknown') throw new Error('Fixture route must use an anonymous destination.')
  const overview = projectPlayerContinuousRouteEndpoints(
    document,
    systems,
    new Set(),
  )
  const originDetailed = projectPlayerContinuousRouteEndpoints(document, systems, new Set(['system-1']))

  expect(overview[1]).toMatchObject({
    start: continuousMapRoundedRectBoundaryPoint(
      origin.anchor,
      continuousSystemFrames([{
        id: origin.id,
        anchor: origin.anchor,
        envelope: origin.geometry!.envelope,
      }]).get(origin.id)!,
      { x: 340, y: 120 },
    ),
    end: { x: 340, y: 120 },
    originLabel: 'North Aperture (Vesper)',
    destinationLabel: 'Unknown destination',
    destinationCaption: 'Unknown destination',
    accessibleLabel: 'Jump Level 2 from North Aperture (Vesper) to Unknown destination',
    unresolved: true,
  })
  expect(originDetailed[1]).toMatchObject({
    start: originPoint,
    end: { x: 340, y: 120 },
    unresolved: true,
  })
  expect(JSON.stringify(originDetailed[1])).not.toContain('stationId')
})

test('invalid public endpoint references fall back to the revealed system frame edge @pure', () => {
  const document = publicDocument()
  const origin = document.systems[0]
  if (origin?.disclosure !== 'revealed') throw new Error('Fixture origin must be Revealed.')
  const marker = origin.map.objects[0]
  if (marker?.disclosure !== 'revealed') throw new Error('Fixture marker must be Revealed.')
  origin.map.objects[0] = { ...marker, family: 'CelestialBody', subtype: 'planet' }
  const descriptors = projectPlayerContinuousRouteEndpoints(
    document,
    projectPlayerContinuousMap(document).systems,
    new Set(['system-1', 'system-2']),
  )
  const systems = projectPlayerContinuousMap(document).systems
  const routeOrigin = document.systems[0]!
  const frames = continuousSystemFrames(systems.flatMap(system => system.geometry ? [{
    id: system.id,
    anchor: system.anchor,
    envelope: system.geometry.envelope,
  }] : []))
  const destinationPoint = systems[1]!.geometry!.objects[0]!.scenePosition

  expect(descriptors[0]?.start).toEqual(continuousMapRoundedRectBoundaryPoint(
    routeOrigin.position,
    frames.get(routeOrigin.id)!,
    destinationPoint,
  ))
  expect(descriptors[0]?.originLabel).toBe('Vesper')
})

test('generic public route endpoints meet the published marker edge without frame geometry @pure', () => {
  const document = publicDocument()
  const genericSystem = document.systems[1]
  if (!genericSystem) throw new Error('Fixture destination must exist.')
  document.systems[1] = {
    id: genericSystem.id,
    position: { ...genericSystem.position },
    disclosure: 'known-type',
    type: 'star-system',
    label: 'Zone',
  }
  document.routes = [
    {
      id: 'anonymous-endpoint',
      jumpLevel: 1,
      fromSystemId: 'system-1',
      destination: { kind: 'system', systemId: 'system-2' },
    },
  ]

  const systems = projectPlayerContinuousMap(document).systems
  const descriptor = projectPlayerContinuousRouteEndpoints(document, systems, new Set())[0]
  const marker = systems[1]!

  expect(marker).not.toHaveProperty('geometry')
  if (!descriptor) throw new Error('The public route needs a projected endpoint.')
  expect(Math.hypot(descriptor.end.x - marker.anchor.x, descriptor.end.y - marker.anchor.y)).toBeCloseTo(12)
  const origin = systems[0]!
  expect(descriptor?.start).toEqual(continuousMapRoundedRectBoundaryPoint(
    origin.anchor,
    continuousSystemFrames(systems.flatMap(system => system.geometry ? [{
      id: system.id,
      anchor: system.anchor,
      envelope: system.geometry.envelope,
    }] : [])).get(origin.id)!,
    marker.anchor,
  ))
})

test('unknown public markers keep the route endpoint on the visible marker edge @pure', () => {
  const document = publicDocument()
  const source = document.systems[1]!
  document.systems[1] = {
    id: source.id,
    position: { ...source.position },
    disclosure: 'unknown',
    label: 'Unknown presence',
  }
  document.routes = [{
    id: 'unknown-marker-edge',
    jumpLevel: 1,
    fromSystemId: 'system-1',
    destination: { kind: 'system', systemId: 'system-2' },
  }]

  const systems = projectPlayerContinuousMap(document).systems
  const descriptor = projectPlayerContinuousRouteEndpoints(document, systems, new Set())[0]
  const marker = systems[1]!

  expect(marker).not.toHaveProperty('geometry')
  if (!descriptor) throw new Error('The public route needs a projected endpoint.')
  expect(Math.hypot(descriptor.end.x - marker.anchor.x, descriptor.end.y - marker.anchor.y)).toBeCloseTo(18)
})

test('public opposite-direction routes split coincident overview frame fallbacks at screen scale @pure', () => {
  const document = publicDocument()
  const systemTemplate = document.systems[0]
  if (!systemTemplate || systemTemplate.disclosure !== 'revealed') {
    throw new Error('Fixture system must be revealed.')
  }
  document.systems = [
    {
      ...systemTemplate,
      id: 'west',
      position: { x: 50, y: 40 },
      label: 'West',
      map: { objects: [], orbits: [] },
    },
    {
      ...systemTemplate,
      id: 'east',
      position: { x: 170, y: 40 },
      label: 'East',
      map: { objects: [], orbits: [] },
    },
  ]
  document.routes = [
    { id: 'west-east', jumpLevel: 1, fromSystemId: 'west', destination: { kind: 'system', systemId: 'east' } },
    { id: 'east-west', jumpLevel: 1, fromSystemId: 'east', destination: { kind: 'system', systemId: 'west' } },
  ]

  const systems = projectPlayerContinuousMap(document).systems
  const [forward, reverse] = projectPlayerContinuousRouteEndpoints(document, systems, new Set(), 2)
  if (!forward || !reverse) throw new Error('Both public routes need projected endpoints.')

  expect(forward.start.x).toBe(110)
  expect(forward.end.x).toBe(110)
  expect(forward.start.y).toBeGreaterThanOrEqual(14)
  expect(forward.start.y).toBeLessThanOrEqual(66)
  expect(forward.end.y).toBeGreaterThanOrEqual(14)
  expect(forward.end.y).toBeLessThanOrEqual(66)
  expect(Math.hypot(forward.start.x - forward.end.x, forward.start.y - forward.end.y) * 2).toBeGreaterThanOrEqual(16)
  expect(reverse.start).toEqual(forward.end)
  expect(reverse.end).toEqual(forward.start)
})

test('generic public marker edge offsets scale with the scene-to-screen transform @pure', () => {
  const document = publicDocument()
  const system = document.systems[1]!
  document.systems[1] = {
    id: system.id,
    position: { ...system.position },
    disclosure: 'known-type',
    type: 'star-system',
    label: 'Zone',
  }
  document.routes = [{
    id: 'scaled-marker-edge',
    jumpLevel: 1,
    fromSystemId: 'system-1',
    destination: { kind: 'system', systemId: 'system-2' },
  }]

  const systems = projectPlayerContinuousMap(document).systems
  const descriptor = projectPlayerContinuousRouteEndpoints(document, systems, new Set(), 4)[0]
  const marker = systems[1]!

  expect(marker).not.toHaveProperty('geometry')
  if (!descriptor) throw new Error('The public route needs a projected endpoint.')
  expect(Math.hypot(descriptor.end.x - marker.anchor.x, descriptor.end.y - marker.anchor.y)).toBeCloseTo(3)
})
