import { expect, test } from '@playwright/test'
import { createSystemObject, planMapEntityDeletion } from '../domain/workspace'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'

test('the selection cascade combines owners without counting a hosted object twice @pure', () => {
  const { workspace, root, route, occupant, orbit } = workspaceWithRouteObjects()
  const zone = workspace.cluster.systems[0]!
  const station = createSystemObject(zone, 'station')
  const point = { ...createSystemObject(zone, 'jump-point'), jumpStationId: station.id }
  zone.objects = [station, point]
  const plan = planMapEntityDeletion(workspace, { kind: 'objects', objectIds: [root.id, station.id, occupant.id] })

  expect(plan.removedObjectIds).toEqual([root.id, occupant.id, station.id])
  expect(plan.removedOrbitIds).toEqual([orbit.id])
  expect(plan.workspace.cluster.routeContents[route.id]).toBeUndefined()
  expect(plan.workspace.cluster.routes).toEqual([route])
  expect(plan.clearedStationLinks).toEqual([{ objectId: point.id, stationId: station.id }])
  expect(plan.workspace.cluster.systems[0]?.objects).toEqual([{ ...point, jumpStationId: null }])
  expect(workspace.cluster.routeContents[route.id]?.objects).toHaveLength(2)
})
