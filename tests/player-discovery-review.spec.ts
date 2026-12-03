import { expect, test } from '@playwright/test'
import { reviewPreparedDiscovery } from '../domain/player-discovery-review'
import { projectComparablePlayerCluster } from '../domain/player-projection'
import { comparePlayerProjections } from '../domain/player-projection-comparison'
import { addStarSystem, createJumpRoute, createLocalWorkspace, createSystemObject, projectPlayerCluster, replaceWorkspaceSystem } from '../domain/workspace'

test('revealing a prepared Zone shows indirect disclosures without treating renumbered public IDs as changes @pure', () => {
  const initial = createLocalWorkspace('Kestrel Reach', 'Vesper')
  const first = initial.cluster.systems[0]!
  const { workspace: expanded, system: second } = addStarSystem(initial, 'Harrow')
  const station = {
    ...createSystemObject(first, 'station'),
    publication: 'revealed' as const,
    name: 'Pilgrim Station',
    playerText: 'A docking beacon is active.',
    description: 'Private station orders',
    portClass: 'Class I',
  }
  const workspace = replaceWorkspaceSystem(replaceWorkspaceSystem(expanded, {
    ...first, publication: 'hidden', objects: [station],
  }), { ...second, publication: 'revealed' })
  workspace.objectFieldSettings.nativePlayerSharing.portClass = true

  const review = reviewPreparedDiscovery(workspace, {
    id: 'arrival',
    name: 'Arrival',
    changes: [{ kind: 'zone', id: first.id, publication: 'revealed' }],
  })

  expect(review.document.systems.map(marker => [marker.id, marker.label])).toEqual([
    ['system-1', 'Vesper'],
    ['system-2', 'Harrow'],
  ])
  expect(review.differences).toMatchObject([
    { kind: 'zone', status: 'added', after: { label: 'Vesper' } },
    {
      kind: 'object',
      status: 'added',
      after: {
        label: 'Pilgrim Station',
        playerText: 'A docking beacon is active.',
        fields: [{ name: 'Port class', value: 'Class I' }],
      },
    },
  ])
  expect(JSON.stringify(review.document)).not.toContain(station.id)
  expect(JSON.stringify(review.document)).not.toContain('Private station orders')
  expect(projectPlayerCluster(workspace).systems.map(marker => marker.label)).toEqual(['Harrow'])
})

test('a first review surfaces additions without a prior share and shows removals from the applied map @pure', () => {
  const workspace = createLocalWorkspace('Kestrel Reach', 'Vesper')
  const zone = workspace.cluster.systems[0]!
  zone.publication = 'hidden'
  const firstReview = reviewPreparedDiscovery(workspace, {
    id: 'arrival', name: 'Arrival', changes: [{ kind: 'zone', id: zone.id, publication: 'revealed' }],
  })
  expect(firstReview.differences).toEqual([{
    kind: 'zone', status: 'added', after: { label: 'Vesper', disclosure: 'revealed', location: { kind: 'zone', id: 'system-1' } },
  }])
  zone.publication = 'revealed'
  const secondReview = reviewPreparedDiscovery(workspace, {
    id: 'departure', name: 'Departure', changes: [{ kind: 'zone', id: zone.id, publication: 'hidden' }],
  })
  expect(secondReview.differences).toEqual([{
    kind: 'zone', status: 'removed', before: { label: 'Vesper', disclosure: 'revealed', location: { kind: 'zone', id: 'system-1' } },
  }])
  expect(secondReview.document.systems).toEqual([])

  const noChange = reviewPreparedDiscovery(workspace, {
    id: 'retain', name: 'Retain', changes: [{ kind: 'zone', id: zone.id, publication: 'revealed' }],
  })
  expect(noChange).toMatchObject({
    canApply: true,
    differences: [],
    unchangedSettings: [{ kind: 'zone', id: zone.id, publication: 'revealed' }],
  })
})

test('review reports configured objects still withheld by their Zones and identifies missing targets @pure', () => {
  const workspace = createLocalWorkspace('Kestrel Reach', 'Vesper')
  const zone = workspace.cluster.systems[0]!
  const station = { ...createSystemObject(zone, 'station'), name: 'Pilgrim Station', publication: 'hidden' as const }
  zone.publication = 'known-type'
  zone.objects.push(station)

  const review = reviewPreparedDiscovery(workspace, {
    id: 'arrival',
    name: 'Arrival',
    changes: [
      { kind: 'object', id: station.id, publication: 'revealed' },
      { kind: 'object', id: 'missing-object', publication: 'unknown', targetLabel: 'Missing Ship' },
      { kind: 'route', id: 'missing-route', playerShared: true, targetLabel: 'Missing Shortcut' },
    ],
  })

  expect(review).toMatchObject({
    canApply: true,
    unavailable: [{ kind: 'object', targetLabel: 'Missing Ship' }, { kind: 'route', targetLabel: 'Missing Shortcut' }],
    withheldObjects: [{ objectName: 'Pilgrim Station', zoneName: 'Vesper' }],
    differences: [],
  })
  expect(review.document.systems).toMatchObject([{ disclosure: 'known-type' }])
  expect(JSON.stringify(review.document)).not.toContain('Pilgrim Station')
})

test('review explains a shared route omitted by the proposed projection and keeps the setting applicable @pure', () => {
  const initial = createLocalWorkspace('Kestrel Reach', 'Vesper')
  const vesper = initial.cluster.systems[0]!
  const { workspace, system: harrow } = addStarSystem(initial, 'Harrow')
  workspace.cluster.systems.forEach(zone => { zone.publication = 'hidden' })
  const resolved = {
    ...createJumpRoute(workspace.cluster, {
      jumpLevel: 1, fromSystemId: vesper.id, fromPointId: null, toSystemId: harrow.id, toPointId: null,
    }),
    name: 'Pilgrim Passage',
  }
  const unresolved = {
    ...createJumpRoute(workspace.cluster, {
      jumpLevel: 2, fromSystemId: vesper.id, fromPointId: null, toSystemId: null, toPointId: null, unresolvedExit: 'Refuge',
    }),
    name: 'Survey Route',
  }
  workspace.cluster.routes.push(resolved, unresolved)
  const discovery = {
    id: 'travel',
    name: 'Travel',
    changes: [resolved, unresolved].map(route => ({ kind: 'route' as const, id: route.id, playerShared: true })),
  }
  const review = reviewPreparedDiscovery(workspace, discovery)
  expect(review).toMatchObject({
    canApply: true,
    document: { routes: [] },
    differences: [],
    withheldRoutes: [
      { routeName: 'Pilgrim Passage', hiddenZoneNames: ['Vesper', 'Harrow'] },
      { routeName: 'Survey Route', hiddenZoneNames: ['Vesper'] },
    ],
  })

  const withArrival = reviewPreparedDiscovery(workspace, {
    ...discovery,
    changes: [...discovery.changes, { kind: 'zone', id: harrow.id, publication: 'unknown' }],
  })
  expect(withArrival.document.routes).toHaveLength(1)
  expect(withArrival.withheldRoutes).toMatchObject([{ routeName: 'Survey Route', hiddenZoneNames: ['Vesper'] }])
})

test('comparison identifies changed public Jump Point attachments and Station associations by public labels @pure', () => {
  const initial = createLocalWorkspace('Kestrel Reach', 'Vesper')
  const vesper = initial.cluster.systems[0]!
  const { workspace, system: harrow } = addStarSystem(initial, 'Harrow')
  const station = { ...createSystemObject(vesper, 'station'), name: 'Pilgrim Station', publication: 'revealed' as const }
  const hiddenStation = { ...createSystemObject(vesper, 'station'), name: 'Private Station', publication: 'hidden' as const }
  const east = {
    ...createSystemObject(vesper, 'jump-point'),
    name: 'East Gate',
    publication: 'revealed' as const,
    jumpStationId: station.id,
  }
  const west = { ...createSystemObject(vesper, 'jump-point'), name: 'West Gate', publication: 'revealed' as const }
  const arrival = { ...createSystemObject(harrow, 'jump-point'), name: 'Harrow Beacon', publication: 'revealed' as const }
  const publishedVesper = { ...vesper, publication: 'revealed' as const, objects: [east, west, station, hiddenStation] }
  const before = replaceWorkspaceSystem(replaceWorkspaceSystem(workspace, publishedVesper), {
    ...harrow, publication: 'revealed', objects: [arrival],
  })
  const route = createJumpRoute(before.cluster, {
    jumpLevel: 1, fromSystemId: vesper.id, fromPointId: east.id, toSystemId: harrow.id, toPointId: arrival.id, playerShared: true,
  })
  before.cluster.routes.push(route)

  const after = replaceWorkspaceSystem(before, {
    ...publishedVesper, objects: [{ ...east, jumpStationId: hiddenStation.id }, west, station, hiddenStation],
  })
  after.cluster.routes = [{ ...route, fromPointId: west.id, toPointId: null }]
  const differences = comparePlayerProjections(projectComparablePlayerCluster(before), projectComparablePlayerCluster(after))

  expect(differences).toMatchObject([
    {
      kind: 'object',
      status: 'changed',
      before: { label: 'East Gate', associations: [{ label: 'Station', value: 'Pilgrim Station' }] },
      after: { label: 'East Gate', associations: [{ label: 'Station', value: 'None shown' }] },
    },
    {
      kind: 'route',
      status: 'changed',
      before: { associations: [
        { label: 'Origin Jump Point', value: 'East Gate' },
        { label: 'Destination Jump Point', value: 'Harrow Beacon' },
      ] },
      after: { associations: [
        { label: 'Origin Jump Point', value: 'West Gate' },
        { label: 'Destination Jump Point', value: 'None shown' },
      ] },
    },
  ])
  for (const privateValue of [east.id, west.id, station.id, arrival.id, hiddenStation.name]) {
    expect(JSON.stringify(differences)).not.toContain(privateValue)
  }

  const sameNamedPoint = replaceWorkspaceSystem(before, {
    ...publishedVesper, objects: [east, { ...west, name: east.name }, station, hiddenStation],
  })
  sameNamedPoint.cluster.routes = [{ ...route, fromPointId: west.id }]
  expect(comparePlayerProjections(projectComparablePlayerCluster(before), projectComparablePlayerCluster(sameNamedPoint)))
    .toContainEqual(expect.objectContaining({ kind: 'route', status: 'changed', reassigned: ['Origin Jump Point'] }))
})
