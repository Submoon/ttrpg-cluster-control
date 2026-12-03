import type { PlayerRouteBranch } from '../domain/player-projection'
import type { Point } from '../domain/workspace-model'
import type { ContinuousMapRouteGeometry } from './continuous-map-route-geometry'
import { rotatedEllipseBounds } from './continuous-map-history-reveal'
import { mapImageBounds } from './map-image-scope'
import { pointOnRoute } from './route-object-geometry'
import type { PlayerInspectionTarget } from './player-inspection'
import type { PlayerOrbitalFrame } from './player-orbital-motion'

const MARKER_MARGIN = 22

export function playerRouteBranchRoot(branch: PlayerRouteBranch) {
  return branch.map.objects.find(object => object.placement.kind === 'branch-root')!
}

/** Reads only public document geometry and the actual (possibly animated) public route curves. */
export function projectPlayerRouteBranch(
  branch: PlayerRouteBranch,
  routes: ReadonlyMap<string, ContinuousMapRouteGeometry>,
  frame?: PlayerOrbitalFrame,
) {
  let anchor: Point
  if (branch.anchor.kind === 'detached') {
    anchor = branch.anchor.position
  } else {
    const curve = routes.get(branch.anchor.routeId)
    if (!curve) return null
    anchor = pointOnRoute(curve, branch.anchor.progression)
  }
  const scenePoint = ({ x, y }: Point): Point => ({ x: x + anchor.x, y: y + anchor.y })
  const objects = branch.map.objects.map(object => ({ object, point: scenePoint(frame?.positions.get(object.id) ?? object.position) }))
  const orbits = branch.map.orbits.map(orbit => ({ ...orbit, center: scenePoint(frame?.centers.get(orbit.id) ?? orbit.center) }))
  return { anchor, objects, orbits }
}

/** Includes only retained public geometry; padding leaves room for screen-fixed object marks. */
export function playerRouteBranchBounds(projected: NonNullable<ReturnType<typeof projectPlayerRouteBranch>>) {
  return mapImageBounds([
    ...projected.objects.map(({ point }) => markerBounds(point)),
    ...projected.orbits.map(orbit => rotatedEllipseBounds(orbit.center, orbit.radii, orbit.rotation)),
  ])!
}

export function playerRouteBranchTargetBounds(
  projected: NonNullable<ReturnType<typeof projectPlayerRouteBranch>>,
  target: PlayerInspectionTarget,
) {
  if (target.kind === 'object') {
    const marker = projected.objects.find(({ object }) => object.id === target.id)
    return marker && markerBounds(marker.point)
  }
  const orbit = projected.orbits.find(orbit => orbit.id === target.id)
  return orbit && rotatedEllipseBounds(orbit.center, orbit.radii, orbit.rotation)
}

function markerBounds(point: Point) {
  return {
    x: point.x - MARKER_MARGIN,
    y: point.y - MARKER_MARGIN,
    width: MARKER_MARGIN * 2,
    height: MARKER_MARGIN * 2,
  }
}
