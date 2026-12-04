import type { CatalogueObject, LocalWorkspace, Point, RouteContents, StarSystem } from '../domain/workspace'
import { captureEffectiveObjectAngles } from '../domain/workspace-placement'
import type { ContinuousWardenSystemProjection } from './continuous-map-projection'
import { prepareOrbitalMotion, type OrbitalTrack } from './orbital-motion'
import { projectRouteObjects } from './route-object-geometry'
import { requiredPosition } from './system-map-geometry'

/** Warden playback considers the authored catalogue, including objects withheld from players. */
export function hasMobileOrbitOccupants(branch: { objects: readonly CatalogueObject[] }): boolean {
  return branch.objects.some(object => object.placement.kind === 'orbit' && object.isStatic !== true)
}

function prepareCatalogueMotion(
  workspace: LocalWorkspace,
  branch: { objects: readonly CatalogueObject[] },
  positions: ReadonlyMap<string, Point>,
  orbits: readonly OrbitalTrack[],
) {
  const angles = captureEffectiveObjectAngles(workspace, branch, orbits.map(orbit => orbit.id))
  return prepareOrbitalMotion({
    orbits,
    objects: branch.objects.map(object => ({
      id: object.id,
      position: requiredPosition(positions, object.id),
      placement: object.placement.kind === 'orbit' ? {
        kind: 'orbit', orbitId: object.placement.orbitId, angle: angles[object.id]!,
      } : { kind: 'system' },
      ...(object.isStatic !== true ? { orbitalMotion: true as const } : {}),
    })),
  })
}

export function prepareWardenZoneMotion(
  workspace: LocalWorkspace,
  system: StarSystem,
  geometry: ContinuousWardenSystemProjection,
) {
  const hosts = new Map(system.orbits.map(orbit => [orbit.id, orbit.hostId]))
  const positions = new Map(geometry.objects.map(object => [object.id, object.position]))
  const orbits = geometry.orbits.map(orbit => ({ ...orbit, hostId: hosts.get(orbit.id) ?? null }))
  return prepareCatalogueMotion(workspace, system, positions, orbits)
}

const origin = { x: 0, y: 0 }
const localRoute = { start: origin, control1: origin, control2: origin, end: origin }

/** Prepares hosted motion independently of where the camera paints the authored route anchor. */
export function prepareWardenRouteMotion(workspace: LocalWorkspace, contents: RouteContents) {
  const local = projectRouteObjects(contents, localRoute, workspace.layout)
  const hosts = new Map(contents.orbits.map(orbit => [orbit.id, orbit.hostId]))
  const orbits = local.orbits.map(({ id, center, horizontal, vertical, rotation }) => ({
    id, center, radii: { horizontal, vertical }, rotation, hostId: hosts.get(id) ?? null,
  }))
  const motion = prepareCatalogueMotion(workspace, contents, local.positions, orbits)
  if (!motion) return undefined
  const savedCenters = new Map(local.orbits.map(orbit => [orbit.id, orbit.center]))

  return (projected: ReturnType<typeof projectRouteObjects>, elapsedMs: number): typeof projected => {
    const frame = motion.frameAt(elapsedMs)
    function displaced(point: Point, before: Point | undefined, after: Point | undefined): Point {
      return before && after ? { x: point.x + (after.x - before.x), y: point.y + (after.y - before.y) } : point
    }
    return {
      positions: new Map([...projected.positions].map(([id, point]) => [
        id, displaced(point, local.positions.get(id), frame.positions.get(id)),
      ])),
      orbits: projected.orbits.map(orbit => ({
        ...orbit, center: displaced(orbit.center, savedCenters.get(orbit.id), frame.centers.get(orbit.id)),
      })),
    }
  }
}
