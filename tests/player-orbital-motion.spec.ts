import { expect, test } from './fixtures'
import { useOrbitalPlayback } from '../composables/useOrbitalPlayback'
import type { PlayerRouteBranch, PlayerSystemDocument } from '../domain/player-projection'
import { prepareOrbitalMotion } from '../utils/orbital-motion'
import { projectPlayerRouteBranch } from '../utils/player-route-branch-geometry'
import { continuousMapRouteCurve } from '../utils/continuous-map-route-geometry'
import { projectRouteObjects } from '../utils/route-object-geometry'
import { prepareWardenRouteMotion } from '../utils/warden-orbital-motion'
import { workspaceWithRouteObjects } from './support/route-objects-fixture'
import { mountController, withControlledBrowserEnvironment } from './support/mounted-controller'

test('playback applies speed changes to future motion and keeps the selected speed after reset @pure', async () => {
  await withControlledBrowserEnvironment(browser => {
    let time = 100
    Object.defineProperties(window, {
      document: { value: document },
      performance: { value: { now: () => time } },
    })
    const owner = mountController(() => useOrbitalPlayback(() => 'map', () => true, () => true))
    const playback = owner.value
    const advance = (ms: number) => {
      time += ms
      browser.runAnimationFrames(time)
    }

    try {
      expect(playback.speed.value).toBe(0.5)
      playback.play()
      advance(2000)
      expect(playback.elapsedMs.value).toBe(1000)

      time += 100
      playback.setSpeed(2)
      expect(playback.elapsedMs.value).toBe(1000)
      advance(1000)
      expect(playback.elapsedMs.value).toBe(3050)

      playback.pause()
      playback.setSpeed(0.25)
      advance(2000)
      expect(playback.elapsedMs.value).toBe(3050)
      playback.play()
      advance(1000)
      expect(playback.elapsedMs.value).toBe(3300)

      playback.reset()
      expect(playback.elapsedMs.value).toBe(0)
      expect(playback.speed.value).toBe(0.25)
    } finally {
      owner.unmount()
    }
  })
})

test('playback advances a generic host while its Static occupant follows the hosted Orbit @pure', () => {
  const map: PlayerSystemDocument = {
    orbits: [
      { id: 'orbit-1', center: { x: 0, y: 0 }, hostId: null, radii: { horizontal: 100, vertical: 100 }, rotation: 0 },
      { id: 'orbit-2', center: { x: 100, y: 0 }, hostId: 'object-1', radii: { horizontal: 25, vertical: 25 }, rotation: 90 },
    ],
    objects: [
      { id: 'object-2', position: { x: 100, y: 25 }, placement: { kind: 'orbit', orbitId: 'orbit-2', angle: 0 },
        disclosure: 'unknown', label: 'Unknown presence' },
      { id: 'object-1', position: { x: 100, y: 0 }, placement: { kind: 'orbit', orbitId: 'orbit-1', angle: 0 },
        disclosure: 'unknown', label: 'Unknown presence', orbitalMotion: true },
      { id: 'object-3', position: { x: 100, y: -25 }, placement: { kind: 'orbit', orbitId: 'orbit-2', angle: Math.PI },
        disclosure: 'unknown', label: 'Unknown presence', orbitalMotion: true },
    ],
  }
  const published = structuredClone(map)
  const motion = prepareOrbitalMotion(map)!
  expect(motion.frameAt(0)).toEqual({ positions: new Map(), centers: new Map() })
  const { positions, centers } = motion.frameAt(10_000)
  expect(positions.get('object-1')).toEqual({ x: expect.closeTo(0), y: expect.closeTo(100) })
  expect(centers.get('orbit-2')).toEqual({ x: expect.closeTo(0), y: expect.closeTo(100) })
  expect(positions.get('object-2')).toEqual({ x: expect.closeTo(0), y: expect.closeTo(125) })
  const moon = positions.get('object-3')!
  expect(Math.hypot(moon.x, moon.y - 100)).toBeCloseTo(25)
  expect(moon.x).toBeGreaterThan(0)
  expect(map).toEqual(published)
})

test('a route branch moves its orbital occupant around the fixed route position @pure', () => {
  const branch: PlayerRouteBranch = {
    id: 'branch-1',
    anchor: { kind: 'route', routeId: 'route-1', progression: 0.25 },
    map: {
      objects: [
        { id: 'object-1', position: { x: 0, y: 0 }, placement: { kind: 'branch-root' },
          disclosure: 'unknown', label: 'Unknown presence' },
        { id: 'object-2', position: { x: 100, y: 0 }, placement: { kind: 'orbit', orbitId: 'orbit-1', angle: 0 },
          disclosure: 'unknown', label: 'Unknown presence', orbitalMotion: true },
      ],
      orbits: [{ id: 'orbit-1', hostId: 'object-1', center: { x: 0, y: 0 }, radii: { horizontal: 100, vertical: 100 }, rotation: 0 }],
    },
  }
  const route = continuousMapRouteCurve({ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 80, y: 0 }, { x: 120, y: 0 })
  const routes = new Map([['route-1', route]])
  const frame = prepareOrbitalMotion(branch.map)!.frameAt(10_000)
  const live = projectPlayerRouteBranch(branch, routes, frame)!
  const published = projectPlayerRouteBranch(branch, routes)!
  expect(live.objects.map(({ point }) => point)).toEqual([
    { x: expect.closeTo(30), y: 0 },
    { x: expect.closeTo(30), y: expect.closeTo(100) },
  ])
  expect(live.orbits[0]!.center).toEqual(published.orbits[0]!.center)
  expect(published.objects[1]!.point).toEqual({ x: expect.closeTo(130), y: 0 })
})

test('Warden playback moves a private route occupant around its saved route root @pure', () => {
  const { workspace, branch, root, occupant } = workspaceWithRouteObjects()
  const route = continuousMapRouteCurve({ x: 80, y: 40 }, { x: 120, y: 40 }, { x: 160, y: 40 }, { x: 200, y: 40 })
  const baseline = projectRouteObjects(branch, route, workspace.layout)
  const pose = prepareWardenRouteMotion(workspace, branch)!(baseline, 5_000)
  expect(pose.positions.get(root.id)).toEqual({ x: 110, y: 40 })
  expect(pose.orbits[0]!.center).toEqual({ x: 110, y: 40 })
  const point = pose.positions.get(occupant.id)!
  expect(point).not.toEqual(baseline.positions.get(occupant.id))
  const ellipse = ((point.x - 110) / 9) ** 2 + ((point.y - 40) / 18.4) ** 2
  expect(ellipse).toBeCloseTo(1)
})
