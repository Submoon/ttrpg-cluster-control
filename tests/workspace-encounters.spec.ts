import { expect, test } from '@playwright/test'
import { projectPlayerCluster } from '../domain/player-projection'
import { exportJumpCluster, restoreJumpClusterBackup, updateJumpRoute } from '../domain/workspace'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'

test('complete backups reject malformed encounter tables on owners @pure', () => {
  const { workspace, route, root } = workspaceWithRouteObjects()
  const backup = exportJumpCluster(workspace)
  const malformed = [{ title: '   ', notes: 'An entry must have a title.' }]
  const zone = workspace.cluster.systems[0]!
  const contents = workspace.cluster.routeContents[route.id]!

  for (const cluster of [
    { ...backup.cluster, systems: [{ ...zone, encounterTable: malformed }, ...backup.cluster.systems.slice(1)] },
    { ...backup.cluster, routes: [{ ...route, encounterTable: malformed }] },
    {
      ...backup.cluster,
      routeContents: { [route.id]: { ...contents, objects: [{ ...root, encounterTable: malformed }, ...contents.objects.slice(1)] } },
    },
  ]) {
    expect(() => restoreJumpClusterBackup({ ...backup, cluster })).toThrow(/valid version/)
  }
})

test('private tables survive a route edit and complete backup, including on published owners @pure', () => {
  const { workspace, route, branch, root } = workspaceWithRouteObjects()
  const zone = workspace.cluster.systems[0]!
  zone.publication = 'revealed'
  zone.encounterTable = [{ title: 'Private Zone arrival', notes: 'Zone clues' }]
  workspace.cluster.routes = [{ ...route, playerShared: true, encounterTable: [{ title: 'Private interception', notes: 'Route clues' }] }]
  branch.objects = [{ ...root, publication: 'revealed', encounterTable: [{ title: 'Private boarding', notes: 'Object clues' }] }, ...branch.objects.slice(1)]

  workspace.cluster.routes = [updateJumpRoute(workspace.cluster, route.id, { ...route, jumpLevel: 4, playerShared: true })]
  const restored = restoreJumpClusterBackup(JSON.parse(JSON.stringify(exportJumpCluster(workspace))))

  expect(restored.cluster.systems[0]).toMatchObject({ id: zone.id, encounterTable: zone.encounterTable })
  expect(restored.cluster.routes[0]).toMatchObject({ id: route.id, jumpLevel: 4, encounterTable: [{ title: 'Private interception', notes: 'Route clues' }] })
  expect(restored.cluster.routeContents[route.id]?.objects[0]).toMatchObject({ id: root.id, encounterTable: [{ title: 'Private boarding', notes: 'Object clues' }] })

  const document = projectPlayerCluster(restored)
  expect(document.routes).toHaveLength(1)
  expect(document.routeBranches).toHaveLength(1)
  expect(JSON.stringify(document)).not.toMatch(/encounterTable|Private (Zone arrival|interception|boarding)| (Zone|Route|Object) clues/)
})
