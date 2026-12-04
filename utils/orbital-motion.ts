import type { OrbitRadii, Point } from '../domain/workspace-model'
import { orbitPointAtAngle } from './system-map-geometry'

const turn = 2 * Math.PI
const segments = 128
const angleStep = turn / segments

/** Only moving geometry is present. Renderers keep the saved pose for other IDs. */
export interface OrbitalFrame {
  positions: ReadonlyMap<string, Point>
  centers: ReadonlyMap<string, Point>
}

interface OrbitalObject {
  id: string
  position: Point
  placement: { kind: 'orbit'; orbitId: string; angle: number } | { kind: 'system' | 'branch-root' }
  orbitalMotion?: true
}

export interface OrbitalTrack {
  id: string
  hostId: string | null
  center: Point
  radii: OrbitRadii
  rotation: number
}

function prepareOrbitTrack({ radii }: OrbitalTrack) {
  const radius = Math.max(radii.horizontal, radii.vertical)
  // Sample normalized arc length once. Equal progress keeps occupants spaced even on narrow ellipses.
  const distances = [0]
  for (let index = 0; index < segments; index++) {
    const midpoint = (index + 0.5) * angleStep
    const tangent = Math.hypot(Math.sin(midpoint) * (radii.horizontal / radius),
      Math.cos(midpoint) * (radii.vertical / radius))
    distances.push(distances[index]! + tangent * angleStep)
  }
  const length = distances[segments]!
  // Use the full path length, scaled against a 100-unit circle. Soften the extremes so
  // tiny Orbits do not rush and giant Orbits still move at the reference speed.
  const relativeLength = (radius / 100) * (length / turn)
  const size = relativeLength / Math.hypot(1, relativeLength / 3)
  const periodMs = Math.hypot(75_000, 220_000 * size ** 1.75)

  function advanceFrom(angle: number) {
    const index = ((angle % turn + turn) % turn) / angleStep
    const start = Math.min(segments - 1, Math.floor(index))
    const offset = distances[start]! + (distances[start + 1]! - distances[start]!) * (index - start)
    return (elapsedMs: number): number => {
      const distance = (offset + ((elapsedMs % periodMs) / periodMs) * length) % length
      let lower = 0
      let upper = segments
      while (upper - lower > 1) {
        const middle = Math.floor((lower + upper) / 2)
        if (distances[middle]! <= distance) lower = middle
        else upper = middle
      }
      const fraction = (distance - distances[lower]!) / (distances[upper]! - distances[lower]!)
      return (lower + fraction) * angleStep
    }
  }
  return advanceFrom
}

/** Prepare motion from one set of resolved map coordinates without modifying those coordinates. */
export function prepareOrbitalMotion(map: { objects: readonly OrbitalObject[]; orbits: readonly OrbitalTrack[] }) {
  const orbits = new Map(map.orbits.map(orbit => [orbit.id, orbit]))
  const objects = new Map(map.objects.map(object => [object.id, object]))
  const tracks = new Map<string, ReturnType<typeof prepareOrbitTrack>>()
  const advances = new Map<string, (elapsedMs: number) => number>()
  for (const object of map.objects) {
    if (!object.orbitalMotion || object.placement.kind !== 'orbit') continue
    const orbit = orbits.get(object.placement.orbitId)
    if (!orbit) continue
    let advanceFrom = tracks.get(orbit.id)
    if (!advanceFrom) {
      advanceFrom = prepareOrbitTrack(orbit)
      tracks.set(orbit.id, advanceFrom)
    }
    advances.set(object.id, advanceFrom(object.placement.angle))
  }
  if (!advances.size) return undefined

  // Resolve which hosted branches can shift once, before sampling playback frames.
  const movingCenters = new Map<string, boolean>()
  function centerMoves(orbit: OrbitalTrack): boolean {
    const known = movingCenters.get(orbit.id)
    if (known !== undefined) return known
    const host = orbit.hostId === null ? undefined : objects.get(orbit.hostId)
    const moves = !!host && objectMoves(host)
    movingCenters.set(orbit.id, moves)
    return moves
  }

  function objectMoves(object: OrbitalObject): boolean {
    if (advances.has(object.id)) return true
    const orbit = object.placement.kind === 'orbit' && orbits.get(object.placement.orbitId)
    return !!orbit && centerMoves(orbit)
  }

  const animatedObjects = map.objects.filter(objectMoves)
  const animatedOrbits = map.orbits.filter(centerMoves)

  function frameAt(elapsedMs: number): OrbitalFrame {
    const positions = new Map<string, Point>()
    const centers = new Map<string, Point>()
    if (!(elapsedMs > 0) || !Number.isFinite(elapsedMs)) return { positions, centers }

    function centerOf(orbit: OrbitalTrack): Point {
      if (!movingCenters.get(orbit.id)) return orbit.center
      const cached = centers.get(orbit.id)
      if (cached) return cached
      const host = orbit.hostId === null ? undefined : objects.get(orbit.hostId)
      const position = host && positionOf(host)
      const center = host && position ? {
        x: orbit.center.x + (position.x - host.position.x),
        y: orbit.center.y + (position.y - host.position.y),
      } : orbit.center
      centers.set(orbit.id, center)
      return center
    }

    function positionOf(object: OrbitalObject): Point {
      const cached = positions.get(object.id)
      if (cached) return cached
      let point = object.position
      const orbit = object.placement.kind === 'orbit' && orbits.get(object.placement.orbitId)
      if (orbit) {
        const center = centerOf(orbit)
        const advance = advances.get(object.id)
        point = advance ? orbitPointAtAngle(center, orbit.radii, advance(elapsedMs), orbit.rotation) : {
          x: point.x + (center.x - orbit.center.x),
          y: point.y + (center.y - orbit.center.y),
        }
      }
      positions.set(object.id, point)
      return point
    }

    for (const object of animatedObjects) positionOf(object)
    for (const orbit of animatedOrbits) centerOf(orbit)
    return { positions, centers }
  }

  return { frameAt }
}
