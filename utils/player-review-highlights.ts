import type { PlayerDifference } from '../domain/player-projection-comparison'
import { publicationModes } from './publication-presentation'

export interface PlayerReviewHighlights {
  zones: ReadonlySet<string>
  routes: ReadonlySet<string>
  objects: ReadonlyMap<string, ReadonlySet<string>>
}

/** Uses the compared snapshot's public IDs for newly visible marks and increased disclosure. */
export function playerReviewHighlights(differences: readonly PlayerDifference[]): PlayerReviewHighlights {
  const zones = new Set<string>()
  const routes = new Set<string>()
  const objects = new Map<string, Set<string>>()
  for (const difference of differences) {
    if (difference.status === 'removed') continue
    const location = difference.after.location
    if (!location) continue
    if (difference.status === 'changed') {
      const { before, after } = difference
      if (!before.disclosure || !after.disclosure
        || publicationModes.indexOf(before.disclosure) >= publicationModes.indexOf(after.disclosure)) continue
    }
    if (difference.kind === 'zone') zones.add(location.id)
    if (difference.kind === 'route') routes.add(location.id)
    if (location.kind !== 'route' && location.detail?.kind === 'object') {
      const ids = objects.get(location.id) ?? new Set<string>()
      ids.add(location.detail.id)
      objects.set(location.id, ids)
    }
  }
  return { zones, routes, objects }
}
