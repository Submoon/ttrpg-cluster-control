import { expect, test } from '@playwright/test'
import { reviewPreparedDiscovery } from '../domain/player-discovery-review'
import { createLocalWorkspace, exportJumpCluster, restoreJumpClusterBackup, restoreLocalWorkspace } from '../domain/workspace'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'

test('private Zone discoveries survive local persistence and complete backup restoration @pure', () => {
  const workspace = createLocalWorkspace('Kestrel Reach', 'Vesper')
  const zoneId = workspace.cluster.systems[0]!.id
  const discoveries = [
    { id: 'arrival', name: 'Arrival', changes: [{ kind: 'zone', id: zoneId, publication: 'revealed' }] },
    { id: 'departure', name: 'Departure', changes: [{ kind: 'zone', id: 'removed-zone', publication: 'hidden' }] },
  ] as const
  const prepared = {
    ...workspace,
    cluster: { ...workspace.cluster, preparedDiscoveries: discoveries.map(entry => ({ ...entry, changes: [...entry.changes] })) },
  }

  expect(restoreLocalWorkspace(JSON.parse(JSON.stringify(prepared)))?.cluster.preparedDiscoveries).toEqual(discoveries)
  const backup = exportJumpCluster(prepared)
  expect(backup.version).toBe(10)
  const restored = restoreJumpClusterBackup(JSON.parse(JSON.stringify(backup)))
  expect(restored.id).not.toBe(workspace.id)
  expect(restored.cluster.preparedDiscoveries).toEqual(discoveries)

  const legacyCluster = { ...workspace.cluster }
  delete (legacyCluster as Partial<typeof legacyCluster>).preparedDiscoveries
  expect(restoreLocalWorkspace({ ...workspace, cluster: legacyCluster, version: 7 })?.cluster.preparedDiscoveries).toEqual([])
  expect(restoreJumpClusterBackup({ ...backup, cluster: legacyCluster, version: 7 }).cluster.preparedDiscoveries).toEqual([])
  expect(restoreLocalWorkspace({ ...prepared, cluster: legacyCluster })).toBeNull()
  expect(() => restoreJumpClusterBackup({ ...backup, cluster: legacyCluster })).toThrow(/valid version/)
})

test('a reopened or restored mixed discovery still targets its Zone, Route object and Jump Route @pure', () => {
  const { workspace, route, root, occupant, branch } = workspaceWithRouteObjects()
  const origin = workspace.cluster.systems[0]!
  origin.publication = 'hidden'
  branch.objects = [
    { ...root, publication: 'hidden' },
    { ...occupant, publication: 'hidden' },
  ]
  workspace.cluster.preparedDiscoveries = [{
    id: 'survey',
    name: 'Survey arrival',
    changes: [
      { kind: 'zone', id: origin.id, publication: 'revealed' },
      { kind: 'object', id: root.id, publication: 'revealed' },
      { kind: 'route', id: route.id, playerShared: true },
    ],
  }]

  const reopened = restoreLocalWorkspace(JSON.parse(JSON.stringify(workspace)))
  const restored = restoreJumpClusterBackup(JSON.parse(JSON.stringify(exportJumpCluster(workspace))))
  for (const candidate of [reopened!, restored]) {
    const discovery = candidate.cluster.preparedDiscoveries[0]!
    expect(discovery).toEqual(workspace.cluster.preparedDiscoveries[0])
    const review = reviewPreparedDiscovery(candidate, discovery)
    expect(review.canApply).toBe(true)
    expect(review.unavailable).toEqual([])
    expect(review.document.systems).toContainEqual(expect.objectContaining({ label: 'Vesper', disclosure: 'revealed' }))
    expect(review.document.routes).toMatchObject([{ jumpLevel: 3 }])
    expect(review.document.routeBranches[0]).toMatchObject({
      anchor: { kind: 'route', progression: 0.25 },
      map: { objects: [{ label: 'Survey vessel', playerText: 'Survey in progress' }] },
    })
  }
})
