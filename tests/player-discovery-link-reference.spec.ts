import { expect, test } from '@playwright/test'
import { reviewPreparedDiscovery } from '../domain/player-discovery-review'
import { projectComparablePlayerCluster } from '../domain/player-projection'
import {
  addStarSystem,
  createLocalWorkspace,
  exportJumpCluster,
  replaceWorkspaceSystem,
  restoreJumpClusterBackup,
  restoreLocalWorkspace,
} from '../domain/workspace'
import type { PreparedDiscovery } from '../domain/workspace-model'

test('a complete backup keeps the exact comparison for last-link additions, renames, and removed source entities @pure', () => {
  const initial = createLocalWorkspace('Kestrel Reach', 'Vesper')
  const vesper = initial.cluster.systems[0]!
  vesper.publication = 'hidden'
  const { workspace: withHarrow, system: harrow } = addStarSystem(initial, 'Harrow')
  const { workspace: full, system: outrider } = addStarSystem(withHarrow, 'Outrider')
  const published = replaceWorkspaceSystem(replaceWorkspaceSystem(full, {
    ...harrow, publication: 'revealed',
  }), { ...outrider, publication: 'revealed' })
  const reference = projectComparablePlayerCluster(published)
  expect(reference.document.systems.map(marker => [marker.id, marker.label])).toEqual([
    ['system-1', 'Harrow'], ['system-2', 'Outrider'],
  ])
  const discovery: PreparedDiscovery = {
    id: 'arrival', name: 'Arrival', changes: [{ kind: 'zone', id: vesper.id, publication: 'revealed' }],
  }
  const workspace = replaceWorkspaceSystem(published, { ...harrow, name: 'New Harrow', publication: 'revealed' })
  workspace.cluster.systems = workspace.cluster.systems.filter(system => system.id !== outrider.id)
  delete workspace.layout.systemPositions[outrider.id]
  workspace.cluster.preparedDiscoveries = [discovery]
  workspace.cluster.lastGeneratedPlayer = reference

  const reopened = restoreLocalWorkspace(JSON.parse(JSON.stringify(workspace)))
  const restored = restoreJumpClusterBackup(JSON.parse(JSON.stringify(exportJumpCluster(workspace))))
  expect(reopened?.cluster.lastGeneratedPlayer).toEqual(reference)
  expect(restored.id).not.toBe(workspace.id)
  expect(restored.cluster.lastGeneratedPlayer).toEqual(reference)
  const review = reviewPreparedDiscovery(restored, restored.cluster.preparedDiscoveries[0]!)
  expect(review.document.systems.map(marker => [marker.id, marker.label])).toEqual([
    ['system-1', 'Vesper'], ['system-2', 'New Harrow'],
  ])
  expect(review.differences).toMatchObject([
    { kind: 'zone', status: 'added', after: { label: 'Vesper', disclosure: 'revealed' } },
  ])
  expect(review.sinceLastLink).toMatchObject([
    { kind: 'zone', status: 'added', after: { label: 'Vesper', disclosure: 'revealed' } },
    {
      kind: 'zone', status: 'changed',
      before: { label: 'Harrow', disclosure: 'revealed' },
      after: { label: 'New Harrow', disclosure: 'revealed' },
    },
    { kind: 'zone', status: 'removed', before: { label: 'Outrider', disclosure: 'revealed' } },
  ])

  const damaged = structuredClone(workspace)
  delete damaged.cluster.lastGeneratedPlayer!.correspondence.zones['system-2']
  expect(restoreLocalWorkspace(damaged)).toBeNull()
  expect(() => restoreJumpClusterBackup(exportJumpCluster(damaged))).toThrow(/valid version/)
})
