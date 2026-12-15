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
  expect(tutorialProgress(manipulation)).toMatchObject({ label: 'Manipulate', step: 1, total: 3 })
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
