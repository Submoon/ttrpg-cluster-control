import { expect, test } from '@playwright/test'
import { encounterForRoll, withDefaultEncounterRanges } from '../domain/encounter-ranges'
import { encounterTablesFor } from '../domain/encounter-tables'
import { replaceEncounterTable } from '../domain/workspace-encounters'
import { projectPlayerCluster } from '../domain/player-projection'
import { exportJumpCluster, restoreJumpClusterBackup, updateJumpRoute, type LocalWorkspace } from '../domain/workspace'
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

test('complete backups reject overlapping d100 ranges and keep inclusive valid ranges @pure', () => {
  const { workspace, route } = workspaceWithRouteObjects()
  const backup = exportJumpCluster(workspace)
  const encounterTable = [
    { title: 'Patrol', notes: '', rangeStart: 0, rangeEnd: 24 },
    { title: 'Debris', notes: '', rangeStart: 25, rangeEnd: 99 },
  ]
  const clusterWithTable = (table: typeof encounterTable) => ({
    ...backup,
    cluster: { ...backup.cluster, routes: [{ ...route, encounterTable: table }] },
  })

  expect(restoreJumpClusterBackup(clusterWithTable(encounterTable)).cluster.routes[0]?.encounterTable).toEqual(encounterTable)
  const [patrol, debris] = encounterTable
  for (const invalid of [
    { ...debris!, rangeStart: 24 },
    { ...debris!, rangeEnd: 100 },
    { ...debris!, rangeStart: 67, rangeEnd: 66 },
  ]) {
    expect(() => restoreJumpClusterBackup(clusterWithTable([patrol!, invalid]))).toThrow(/valid version/)
  }
})

test('a d100 roll resolves inclusive boundaries and leaves gaps empty @pure', () => {
  const patrol = { title: 'Patrol', notes: '', rangeStart: 0, rangeEnd: 24 }
  const debris = { title: 'Debris', notes: '', rangeStart: 30, rangeEnd: 99 }
  const table = [patrol, debris]
  expect([0, 24, 25, 29, 30, 99].map(roll => encounterForRoll(table, roll)?.title)).toEqual([
    'Patrol', 'Patrol', undefined, undefined, 'Debris', 'Debris',
  ])
})

test('legacy encounter tables get balanced ranges spanning the whole die @pure', () => {
  const legacy = ['Patrol', 'Debris', 'Signals'].map(title => ({ title, notes: '' }))
  const table = withDefaultEncounterRanges(legacy)
  expect(table.map(entry => [entry.rangeStart, entry.rangeEnd])).toEqual([[0, 32], [33, 65], [66, 99]])
  expect(legacy[0]).toEqual({ title: 'Patrol', notes: '' })
})

test('adding a named table retains the legacy table through restore and keeps the two independently editable @pure', () => {
  const { workspace, route, branch, root } = workspaceWithRouteObjects()
  const legacy = [{ title: 'Patrol', notes: '', rangeStart: 0, rangeEnd: 99 }]
  branch.objects = [{ ...root, encounterTable: legacy }, ...branch.objects.slice(1)]
  const target = { kind: 'object', id: root.id } as const
  const emergency = [{ title: 'Lockdown', notes: '', rangeStart: 0, rangeEnd: 99 }]
  const saved = replaceEncounterTable(workspace, target, 'emergency', { name: 'Emergency', entries: emergency })
  const roundTrip = restoreJumpClusterBackup(JSON.parse(JSON.stringify(exportJumpCluster(saved))))
  const object = (candidate: LocalWorkspace) => candidate.cluster.routeContents[route.id]!.objects[0]!
  const [original, added] = encounterTablesFor(object(roundTrip))
  expect(original).toMatchObject({ name: 'Encounters', entries: legacy })
  expect(added).toMatchObject({ name: 'Emergency', entries: emergency })

  const renamed = replaceEncounterTable(roundTrip, target, original!.id, { name: 'Routine patrol', entries: legacy })
  const removed = replaceEncounterTable(renamed, target, 'emergency', undefined)
  expect(encounterTablesFor(object(removed))).toEqual([{ id: original!.id, name: 'Routine patrol', entries: legacy }])
})

test('complete backups reject duplicate table identities on an owner @pure', () => {
  const { workspace, route } = workspaceWithRouteObjects()
  const tables = [{ id: 'same-table', name: 'Arrival', entries: [] }, { id: 'same-table', name: 'Departure', entries: [] }]
  const backup = exportJumpCluster(workspace)
  expect(() => restoreJumpClusterBackup({
    ...backup,
    cluster: { ...backup.cluster, routes: [{ ...route, encounterTables: tables }] },
  })).toThrow(/valid version/)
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
