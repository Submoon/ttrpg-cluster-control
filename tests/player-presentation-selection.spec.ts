import { projectComparablePlayerCluster } from '../domain/player-projection'
import { createLocalWorkspace, createSystemObject, replaceWorkspaceSystem } from '../domain/workspace'
import { continuePresentationSelection, presentationSelectionChanges } from '../utils/player-presentation-selection'
import { expect, test } from './fixtures'

test('live inspection follows the same object when public IDs shift and closes instead of following a recycled ID @pure', () => {
  const workspace = createLocalWorkspace('Cluster', 'Zone')
  const zone = workspace.cluster.systems[0]!
  const first = { ...createSystemObject(zone, 'planet'), publication: 'revealed' as const }
  const second = { ...createSystemObject(zone, 'moon'), publication: 'revealed' as const }
  const third = { ...createSystemObject(zone, 'vessel'), publication: 'revealed' as const }
  const before = projectComparablePlayerCluster(replaceWorkspaceSystem(workspace, { ...zone, objects: [first, second, third] }))
  const after = projectComparablePlayerCluster(replaceWorkspaceSystem(workspace, { ...zone, objects: [second, third] }))
  const changes = presentationSelectionChanges(before.correspondence, after.correspondence)
  const selectedFirst = { kind: 'zone', id: 'system-1', target: { kind: 'object', id: 'object-1' } } as const
  const selectedSecond = { ...selectedFirst, target: { kind: 'object', id: 'object-2' } } as const

  expect(after.correspondence.zoneMaps['system-1']?.objects['object-1']).toBe(second.id)
  expect(continuePresentationSelection(selectedSecond, changes, after.document)).toEqual(selectedFirst)
  expect(continuePresentationSelection(selectedFirst, changes, after.document)).toBeNull()
  expect(JSON.stringify(changes)).not.toContain(first.id)
  expect(JSON.stringify(changes)).not.toContain(second.id)
  expect(JSON.stringify(changes)).not.toContain(third.id)
})
