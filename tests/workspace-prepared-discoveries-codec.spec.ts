import { expect, test } from '@playwright/test'
import { createLocalWorkspace, exportJumpCluster, restoreJumpClusterBackup, restoreLocalWorkspace } from '../domain/workspace'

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
  expect(backup.version).toBe(8)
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
