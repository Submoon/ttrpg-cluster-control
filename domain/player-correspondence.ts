import type { PlayerClusterDocument } from './player-projection'

/** Document-local marker IDs mapped to the source entities they represent. */
export type PlayerSourceIds = Record<string, string>

export interface PlayerMapCorrespondence {
  objects: PlayerSourceIds
  orbits: PlayerSourceIds
}

/** Private metadata kept alongside a projection for cross-snapshot comparison. */
export interface PlayerCorrespondence {
  zones: PlayerSourceIds
  routes: PlayerSourceIds
  branchRoots: PlayerSourceIds
  zoneMaps: Record<string, PlayerMapCorrespondence>
  branchMaps: Record<string, PlayerMapCorrespondence>
}

export interface ComparablePlayerProjection {
  document: PlayerClusterDocument
  correspondence: PlayerCorrespondence
}
