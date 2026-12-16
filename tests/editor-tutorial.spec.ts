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
  expect(tutorialProgress(connection)).toMatchObject({ label: 'Connect', step: 1, total: 4 })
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

test('Share steps continue from the Warden action, not from Next alone @pure', () => {
  const workspace = createLocalWorkspace('Share', 'First Zone')
  const zone = workspace.cluster.systems[0]!
  const run = beginTutorial(workspace, 'editor-basics', { zoneId: zone.id }, { selectedObjectCount: 1, selectedObjectId: 'a' })
  expect(run.steps.at(-1)).toBe('chapter-complete')
  const at = (step: string, state = { selectedObjectCount: 1, selectedObjectId: 'a' }) =>
    positionTutorial(run, workspace, run.steps.indexOf(step as never), state)

  // Opening the edit does not complete it; applying or discarding it does.
  const inspect = at('inspect-object')
  const editing = advanceTutorial(inspect, workspace, { selectedObjectCount: 1, objectEditing: true })
  expect(editing.index).toBe(inspect.index)
  expect(advanceTutorial(inspect, workspace, { selectedObjectCount: 1 })).toBe(inspect)
  expect(advanceTutorial(editing, workspace, { selectedObjectCount: 1 }).steps[editing.index + 1]).toBe('hierarchy')
  expect(advanceTutorial(editing, workspace, { selectedObjectCount: 1 }).index).toBe(inspect.index + 1)

  const hierarchy = at('hierarchy')
  expect(advanceTutorial(hierarchy, workspace, { selectedObjectCount: 1, selectedObjectId: 'a', hierarchyOpen: true })).toBe(hierarchy)
  expect(advanceTutorial(hierarchy, workspace, { selectedObjectCount: 1, selectedObjectId: 'b' })).toBe(hierarchy)
  expect(advanceTutorial(hierarchy, workspace, { selectedObjectCount: 1, selectedObjectId: 'b', hierarchyOpen: true }).index).toBe(hierarchy.index + 1)

  for (const step of ['object-visibility', 'hierarchy-visibility']) {
    const visibility = at(step)
    expect(advanceTutorial(visibility, workspace)).toBe(visibility)
    const revealed = { ...workspace, cluster: { ...workspace.cluster, systems: [{ ...zone, publication: zone.publication === 'hidden' ? 'revealed' as const : 'hidden' as const }] } }
    expect(advanceTutorial(visibility, revealed).index).toBe(visibility.index + 1)
  }

  const backup = positionTutorial(run, workspace, run.steps.indexOf('backup'), { selectedObjectCount: 0, backups: 2 })
  expect(advanceTutorial(backup, workspace, { selectedObjectCount: 0, backups: 2 })).toBe(backup)
  expect(advanceTutorial(backup, workspace, { selectedObjectCount: 0, backups: 3 }).index).toBe(backup.index + 1)

  const preview = at('player-preview')
  const previewing = advanceTutorial(preview, workspace, { selectedObjectCount: 0, playerPreviewOpen: true })
  expect(previewing.index).toBe(preview.index)
  expect(advanceTutorial(previewing, workspace, { selectedObjectCount: 0 }).index).toBe(preview.index + 1)

  const link = at('player-link')
  expect(advanceTutorial(link, workspace, { selectedObjectCount: 0, playerLinks: 1 }).index).toBe(link.index + 1)

  const presentation = at('presentation')
  const presented = advanceTutorial(presentation, workspace, { selectedObjectCount: 0, presentationActive: true })
  expect(presented.steps[presented.index]).toBe('chapter-complete')
})
