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
      expect(playback.speed.value).toBe(1)
      playback.play()
      advance(2000)
      expect(playback.elapsedMs.value).toBe(2000)

      time += 100
      playback.setSpeed(4)
      expect(playback.elapsedMs.value).toBe(2000)
      advance(1000)
      expect(playback.elapsedMs.value).toBe(6100)

      playback.pause()
      playback.setSpeed(0.25)
      advance(2000)
      expect(playback.elapsedMs.value).toBe(6100)
      playback.play()
      advance(1000)
      expect(playback.elapsedMs.value).toBe(6350)

      playback.reset()
      expect(playback.elapsedMs.value).toBe(0)
      expect(playback.speed.value).toBe(0.25)
    } finally {
      owner.unmount()
    }
  })
})

test('a short Orbit makes visibly more progress than a long one at the reference speed @pure', () => {
  const radii = [46, 112]
  const center = { x: 0, y: 0 }
  const motion = prepareOrbitalMotion({
    orbits: radii.map((radius, index) => ({
      id: `orbit-${index}`, hostId: null, center, radii: { horizontal: radius, vertical: radius }, rotation: 0,
    })),
    objects: radii.map((radius, index) => ({
      id: `object-${index}`, position: { x: radius, y: 0 },
      placement: { kind: 'orbit', orbitId: `orbit-${index}`, angle: 0 }, orbitalMotion: true,
    })),
  })!
  const positions = motion.frameAt(5_000).positions
  const short = positions.get('object-0')!
  const long = positions.get('object-1')!
  const shortAngle = Math.atan2(short.y, short.x)
  const longAngle = Math.atan2(long.y, long.x)
  expect(shortAngle).toBeLessThan(Math.PI / 8)
  expect(shortAngle).toBeGreaterThan(longAngle * 2.5)
  expect(Math.hypot(short.x - radii[0]!, short.y)).toBeGreaterThan(Math.hypot(long.x - radii[1]!, long.y))
})

test('playback includes moving branches and keeps stationary geometry out of the frame @pure', () => {
  const map: PlayerSystemDocument = {
    orbits: [
      { id: 'orbit-1', center: { x: 0, y: 0 }, hostId: null, radii: { horizontal: 100, vertical: 100 }, rotation: 0 },
      { id: 'orbit-2', center: { x: 100, y: 0 }, hostId: 'object-1', radii: { horizontal: 25, vertical: 25 }, rotation: 90 },
      { id: 'orbit-3', center: { x: 100, y: 25 }, hostId: 'object-2', radii: { horizontal: 10, vertical: 10 }, rotation: 0 },
    ],
    objects: [
      { id: 'object-2', position: { x: 100, y: 25 }, placement: { kind: 'orbit', orbitId: 'orbit-2', angle: 0 },
        disclosure: 'unknown', label: 'Unknown presence' },
      { id: 'object-1', position: { x: 100, y: 0 }, placement: { kind: 'orbit', orbitId: 'orbit-1', angle: 0 },
        disclosure: 'unknown', label: 'Unknown presence', orbitalMotion: true },
      { id: 'object-3', position: { x: 100, y: -25 }, placement: { kind: 'orbit', orbitId: 'orbit-2', angle: Math.PI },
        disclosure: 'unknown', label: 'Unknown presence', orbitalMotion: true },
      { id: 'object-4', position: { x: 110, y: 25 }, placement: { kind: 'orbit', orbitId: 'orbit-3', angle: 0 },
        disclosure: 'unknown', label: 'Unknown presence' },
      { id: 'fixed', position: { x: -100, y: 0 }, placement: { kind: 'orbit', orbitId: 'orbit-1', angle: Math.PI },
        disclosure: 'unknown', label: 'Unknown presence' },
    ],
  }
  const published = structuredClone(map)
  const motion = prepareOrbitalMotion(map)!
  expect(motion.frameAt(0)).toEqual({ positions: new Map(), centers: new Map() })
  const { positions, centers } = motion.frameAt(40_000)
  const host = positions.get('object-1')!
  expect(Math.hypot(host.x, host.y)).toBeCloseTo(100)
  expect(host.y).toBeGreaterThan(0)
  expect(centers.get('orbit-2')).toEqual(host)
  expect(positions.get('object-2')).toEqual({ x: host.x, y: host.y + 25 })
  expect(centers.get('orbit-3')).toEqual(positions.get('object-2'))
  expect(positions.get('object-4')).toEqual({ x: host.x + 10, y: host.y + 25 })
  expect(centers.has('orbit-1')).toBe(false)
  expect(positions.has('fixed')).toBe(false)
  const moon = positions.get('object-3')!
  expect(Math.hypot(moon.x - host.x, moon.y - host.y)).toBeCloseTo(25)
  expect(moon.x).not.toBeCloseTo(host.x)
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
  const frame = prepareOrbitalMotion(branch.map)!.frameAt(40_000)
  const live = projectPlayerRouteBranch(branch, routes, frame)!
  const published = projectPlayerRouteBranch(branch, routes)!
  expect(live.objects[0]!.point).toEqual({ x: expect.closeTo(30), y: 0 })
  const occupant = live.objects[1]!.point
  expect(Math.hypot(occupant.x - 30, occupant.y)).toBeCloseTo(100)
  expect(occupant.y).toBeGreaterThan(0)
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
