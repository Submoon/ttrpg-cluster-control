import { restorePlayerDocument } from './player-codec'
import type { ComparablePlayerProjection, PlayerMapCorrespondence, PlayerSourceIds } from './player-correspondence'
import { samePlayerContent } from './player-projection-comparison'
import { PLAYER_DOCUMENT_VERSION, type PlayerSystemDocument } from './player-projection'
import { isRecord } from './workspace-validation'

/** Updates historical references while leaving their correspondence and strict content validation intact. */
export function migrateLegacyPlayerLinkReference(value: unknown): unknown {
  if (!isRecord(value) || !isRecord(value.document) || value.document.version !== 3
    || !Array.isArray(value.document.systems)) return value
  const document = value.document
  return {
    ...value,
    document: {
      annotations: [],
      ...document,
      version: PLAYER_DOCUMENT_VERSION,
      systems: value.document.systems.map(zone => isRecord(zone) && zone.disclosure === 'revealed'
        ? { annotations: [], ...zone }
        : zone),
    },
  }
}

function hasPublicIds(value: unknown, markers: { id: string }[]): value is Record<string, unknown> {
  return isRecord(value)
    && Object.keys(value).length === markers.length
    && markers.every(marker => Object.hasOwn(value, marker.id))
}

function isSourceMap(value: unknown, markers: { id: string }[], seen: Set<string>): value is PlayerSourceIds {
  return hasPublicIds(value, markers) && Object.values(value).every(id => {
    if (typeof id !== 'string' || !id || seen.has(id)) return false
    seen.add(id)
    return true
  })
}

function isMapCorrespondence(
  value: unknown,
  map: PlayerSystemDocument,
  seen: Set<string>,
): value is PlayerMapCorrespondence {
  return isRecord(value)
    && isSourceMap(value.objects, map.objects, seen)
    && isSourceMap(value.orbits, map.orbits, seen)
}

/** Validates correspondence against the historical document, whose source entities may have since been removed. */
export function isPlayerLinkReference(value: unknown): value is ComparablePlayerProjection {
  if (!isRecord(value) || !isRecord(value.correspondence)) return false
  const { correspondence } = value
  let document
  try {
    document = restorePlayerDocument(value.document)
  } catch {
    return false
  }
  if (!samePlayerContent(document, value.document)) return false

  const revealedZones = document.systems.filter(zone => zone.disclosure === 'revealed')
  const branchRoots = correspondence.branchRoots
  const zoneMaps = correspondence.zoneMaps
  const branchMaps = correspondence.branchMaps
  const seen = new Set<string>()
  return isSourceMap(correspondence.zones, document.systems, seen)
    && isSourceMap(correspondence.routes, document.routes, seen)
    && isSourceMap(branchRoots, document.routeBranches, new Set())
    && hasPublicIds(zoneMaps, revealedZones)
    && hasPublicIds(branchMaps, document.routeBranches)
    && revealedZones.every(zone => isMapCorrespondence(zoneMaps[zone.id], zone.map, seen))
    && document.routeBranches.every(branch => {
      const map = branchMaps[branch.id]
      const root = branch.map.objects.find(object => object.placement.kind === 'branch-root')
      return root !== undefined && isMapCorrespondence(map, branch.map, seen)
        && map.objects[root.id] === branchRoots[branch.id]
    })
}
