import { expect, test } from '@playwright/test'
import {
  addStarSystem, createLocalWorkspace, createSystemObject, exportJumpCluster, exportStarSystem,
  prepareJsonImport, restoreJumpClusterBackup, restoreLocalWorkspace,
} from '../domain/workspace'

test('version 5 maps open with duplicate legacy labels and their original object IDs and notes @pure', () => {
  const workspace = addStarSystem(createLocalWorkspace('Kestrel Reach', 'Vesper'), 'Harrow').workspace
  const notes = 'See PL-01 in the atlas.\n '
  const originalSystems = workspace.cluster.systems.map(system => ({
    ...system,
    objects: [{ ...createSystemObject(system, 'planet'), description: notes }],
  }))
  const legacyCluster = {
    ...workspace.cluster,
    systems: originalSystems.map(system => ({
      ...system,
      objects: system.objects.map(object => ({ ...object, locationKey: 'PL-01' })),
    })),
  }
  const hydrated = restoreLocalWorkspace({ ...workspace, version: 5, cluster: legacyCluster })
  const restored = restoreJumpClusterBackup({ ...exportJumpCluster(workspace), version: 5, cluster: legacyCluster })
  expect(hydrated?.cluster.systems).toEqual(originalSystems)
  expect(restored.cluster.systems).toEqual(originalSystems)
  expect(hydrated?.layout).toEqual(workspace.layout)
  expect(restored.layout).toEqual(workspace.layout)
})

test('a version 6 Zone imports with intact notes and remapped Station and Orbit relationships @pure', () => {
  const source = createLocalWorkspace('Incoming Reach', 'Iria')
  const zone = source.cluster.systems[0]!
  const orbitId = 'station-orbit'
  const notes = '  Approach ST-02 first.\n'
  const station = { ...createSystemObject(zone, 'station'), name: 'Relay' }
  const gate = {
    ...createSystemObject(zone, 'jump-point'),
    name: 'Gate',
    description: notes,
    jumpStationId: station.id,
    placement: { kind: 'orbit' as const, orbitId },
  }
  zone.objects = [station, gate]
  zone.orbits = [{ id: orbitId, order: 1, hostId: station.id }]
  source.layout.orbitRadii[orbitId] = { horizontal: 120, vertical: 84 }
  source.layout.orbitRotations[orbitId] = 45
  source.layout.objectAngles[gate.id] = 1.25
  const backup = {
    ...exportStarSystem(source, zone.id),
    version: 6,
    system: {
      ...zone,
      objects: [{ ...station, locationKey: 'ST-02' }, { ...gate, locationKey: 'JP-01' }],
    },
  }

  const destination = createLocalWorkspace('Destination', 'Iria')
  const prepared = prepareJsonImport(destination, backup)
  const copy = prepared.workspace.cluster.systems[1]!
  const [copiedStation, copiedGate] = copy.objects
  const copiedOrbit = copy.orbits[0]!
  expect(copy.id).not.toBe(zone.id)
  expect(copiedStation?.id).not.toBe(station.id)
  expect(copiedGate?.id).not.toBe(gate.id)
  expect(copiedOrbit.id).not.toBe(orbitId)
  expect(copiedGate).toMatchObject({ description: notes, jumpStationId: copiedStation?.id, placement: { kind: 'orbit', orbitId: copiedOrbit.id } })
  expect(copiedOrbit.hostId).toBe(copiedStation?.id)
  expect(prepared.workspace.layout.orbitRadii[copiedOrbit.id]).toEqual({ horizontal: 120, vertical: 84 })
  expect(prepared.workspace.layout.orbitRotations[copiedOrbit.id]).toBe(45)
  expect(prepared.workspace.layout.objectAngles[copiedGate!.id]).toBe(1.25)
  expect(copiedStation).not.toHaveProperty('locationKey')
  expect(copiedGate).not.toHaveProperty('locationKey')
})
