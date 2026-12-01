import { expect, test } from '@playwright/test'
import { reviewPreparedDiscovery } from '../domain/player-discovery-review'
import { addStarSystem, createLocalWorkspace, createSystemObject, projectPlayerCluster, replaceWorkspaceSystem } from '../domain/workspace'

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
  expect(firstReview.differences).toEqual([{ kind: 'zone', status: 'added', after: { label: 'Vesper', disclosure: 'revealed' } }])
  zone.publication = 'revealed'
  const secondReview = reviewPreparedDiscovery(workspace, {
    id: 'departure', name: 'Departure', changes: [{ kind: 'zone', id: zone.id, publication: 'hidden' }],
  })
  expect(secondReview.differences).toEqual([{ kind: 'zone', status: 'removed', before: { label: 'Vesper', disclosure: 'revealed' } }])
  expect(secondReview.document.systems).toEqual([])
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
