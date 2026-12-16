import { expect, test } from '@playwright/test'
import { createLocalWorkspace, createOrbit, createSystemObject } from '../domain/workspace'
import { advanceTutorial, beginTutorial, positionTutorial } from '../utils/editor-tutorial'
import { tutorialCameraTarget, tutorialProgress } from '../utils/tutorial-guidance'

test('tutorial navigation follows chapters without changing map data or selecting entities @pure', () => {
  const workspace = createLocalWorkspace('Tutorial', 'First Zone')
  const zone = workspace.cluster.systems[0]!
  const initial = structuredClone(workspace)
  const run = beginTutorial(workspace, 'stellar-system', { zoneId: zone.id })
  expect(tutorialProgress(run)).toMatchObject({ label: 'Build', step: 1, total: 5 })
  expect(tutorialCameraTarget(run)).toEqual({ kind: 'system', systemId: zone.id })
  const manipulation = positionTutorial(run, workspace, run.steps.indexOf('resize-orbit'))
  expect(tutorialProgress(manipulation)).toMatchObject({ label: 'Manipulate', step: 1, total: 5 })
  const connection = positionTutorial(run, workspace, run.steps.indexOf('zone'))
  expect(tutorialProgress(connection)).toMatchObject({ label: 'Connect', step: 1, total: 5 })
  expect(tutorialCameraTarget(connection)).toEqual({ kind: 'cluster' })
  expect(workspace).toEqual(initial)
})

test('the final challenge accepts only a newly applied Planet on a stellar Orbit @pure', () => {
  const workspace = createLocalWorkspace('Practice', 'First Zone')
  const zone = workspace.cluster.systems[0]!
  const star = createSystemObject(zone, 'star')
  zone.objects.push(star)
  const stellarOrbit = createOrbit(zone, star.id)
  zone.orbits.push(stellarOrbit)
  const existing = createSystemObject(zone, 'planet', stellarOrbit.id)
  zone.objects.push(existing)
  const planetaryOrbit = createOrbit(zone, existing.id)
  zone.orbits.push(planetaryOrbit)
  const initial = beginTutorial(workspace, 'stellar-system', { zoneId: zone.id })
  const practice = positionTutorial(initial, workspace, initial.steps.indexOf('practice'))
  expect(advanceTutorial(practice, workspace)).toBe(practice)
  zone.objects.push(createSystemObject(zone, 'planet'), createSystemObject(zone, 'planet', planetaryOrbit.id))
  expect(advanceTutorial(practice, workspace)).toBe(practice)
  const newPlanet = createSystemObject(zone, 'planet', stellarOrbit.id)
  zone.objects.push(newPlanet)
  const completed = advanceTutorial(practice, workspace)
  expect(completed.steps[completed.index]).toBe('practice-complete')
  expect(completed.target).toEqual({ zoneId: zone.id, hostId: newPlanet.id })
  const replay = positionTutorial(completed, workspace, practice.index)
  expect(advanceTutorial(replay, workspace)).toBe(replay)
})

test('group selection, Zone moves and route objects complete their steps from editor and saved state @pure', () => {
  const workspace = createLocalWorkspace('Manipulate', 'First Zone')
  const zone = workspace.cluster.systems[0]!
  const run = beginTutorial(workspace, 'stellar-system', { zoneId: zone.id })

  const group = positionTutorial(run, workspace, run.steps.indexOf('select-group'), { selectedObjectCount: 1 })
  expect(advanceTutorial(group, workspace, { selectedObjectCount: 1 })).toBe(group)
  expect(advanceTutorial(group, workspace, { selectedObjectCount: 2 }).steps[group.index + 1]).toBe('resize-zone')
  expect(advanceTutorial(group, workspace, { selectedObjectCount: 2 }).index).toBe(group.index + 1)
  // Returning with Back while a group is still selected waits for a fresh selection or Next.
  const revisited = positionTutorial(group, workspace, group.index, { selectedObjectCount: 2 })
  expect(advanceTutorial(revisited, workspace, { selectedObjectCount: 2 })).toBe(revisited)

  const zoneMove = positionTutorial(run, workspace, run.steps.indexOf('move-zone'))
  expect(tutorialCameraTarget(zoneMove)).toEqual({ kind: 'cluster' })
  expect(advanceTutorial(zoneMove, workspace)).toBe(zoneMove)
  const position = workspace.layout.systemPositions[zone.id]!
  const moved = { ...workspace, layout: { ...workspace.layout, systemPositions: { [zone.id]: { ...position, x: position.x + 40 } } } }
  expect(advanceTutorial(zoneMove, moved).index).toBe(zoneMove.index + 1)

  const routeId = 'tutorial-route'
  const routed = { ...workspace, cluster: { ...workspace.cluster, routeContents: { [routeId]: { objects: [], orbits: [] } } } }
  const routeStep = positionTutorial({ ...run, createdRouteId: routeId }, routed, run.steps.indexOf('route-object'))
  expect(tutorialCameraTarget(routeStep)).toEqual({ kind: 'route', routeId })
  expect(advanceTutorial(routeStep, routed)).toBe(routeStep)
  const vessel = { ...createSystemObject(zone, 'vessel'), placement: { kind: 'route', routeId, offset: 0.5 } }
  const placed = { ...routed, cluster: { ...routed.cluster, routeContents: { [routeId]: { objects: [vessel], orbits: [] } } } } as unknown as typeof workspace
  const completed = advanceTutorial(routeStep, placed)
  expect(completed.index).toBe(routeStep.index + 1)
  expect(completed.target).toEqual(routeStep.target)
})
