/**
 * Domain contracts separate stable entity identity and placement from durable schematic layout.
 */
import type { MapAnnotation } from './map-annotations'
import type { ComparablePlayerProjection } from './player-correspondence'

export interface Point {
  x: number
  y: number
}

/** Distances from a system anchor to the four edges of its saved preferred frame, in Cluster scene units. */
export interface SystemFrameInsets {
  left: number
  top: number
  right: number
  bottom: number
}

export const catalogueTypes = [
  { value: 'star', family: 'CelestialBody', label: 'Star', keyPrefix: 'STAR' },
  { value: 'planet', family: 'CelestialBody', label: 'Planet', keyPrefix: 'PL' },
  { value: 'moon', family: 'CelestialBody', label: 'Moon', keyPrefix: 'MO' },
  { value: 'asteroid', family: 'SmallBody/Field', label: 'Asteroid', keyPrefix: 'AST' },
  { value: 'belt', family: 'SmallBody/Field', label: 'Belt', keyPrefix: 'BELT' },
  { value: 'station', family: 'Installation', label: 'Station', keyPrefix: 'ST' },
  { value: 'base', family: 'Installation', label: 'Base', keyPrefix: 'BASE' },
  { value: 'colony', family: 'Installation', label: 'Colony', keyPrefix: 'COL' },
  { value: 'vessel', family: 'Vessel', label: 'Vessel', keyPrefix: 'VES' },
  { value: 'derelict', family: 'Vessel', label: 'Derelict', keyPrefix: 'DER' },
  { value: 'jump-point', family: 'JumpPoint', label: 'Jump Point', keyPrefix: 'JP' },
  { value: 'anomaly', family: 'Phenomenon', label: 'Anomaly', keyPrefix: 'AN' },
  { value: 'nebula', family: 'Phenomenon', label: 'Nebula', keyPrefix: 'NEB' },
  { value: 'hazard', family: 'Phenomenon', label: 'Hazard', keyPrefix: 'HZ' },
  { value: 'other', family: 'Other', label: 'Other', keyPrefix: 'OTH' },
] as const

export type CatalogueSubtype = typeof catalogueTypes[number]['value']
export type ObjectFamily = typeof catalogueTypes[number]['family']

export type CustomFieldType = 'text' | 'number' | 'boolean' | 'single-select'
export type CustomFieldValue = string | number | boolean
export const nativePlayerFieldIds = {
  atmosphere: 'native:atmosphere',
  portClass: 'native:port-class',
} as const
export type NativePlayerFieldId = typeof nativePlayerFieldIds[keyof typeof nativePlayerFieldIds]

export type CustomFieldApplicabilityTarget =
  | { kind: 'category'; family: ObjectFamily }
  | { kind: 'subtype'; family: ObjectFamily; subtype: string }

export type CustomFieldDefinition = {
  id: string
  name: string
  playerShared: boolean
  /** Undefined applies to every object; an empty scope applies to none. */
  applicability?: CustomFieldApplicabilityTarget[]
} & (
  | { type: 'text' | 'number' | 'boolean' }
  | { type: 'single-select'; options: string[] }
)

/**
 * Builds a stable key for comparing category/subtype targets independent of object identity.
 * @param target Explicit applicability target.
 * @returns Canonical key unique to its target kind and family/subtype.
 */
export function customFieldApplicabilityTargetKey(target: CustomFieldApplicabilityTarget): string {
  if (target.kind === 'category') return `category:${target.family}`
  return `subtype:${target.family}:${target.subtype}`
}

export interface ObjectFieldSettings {
  atmosphereOptions: string[]
  portClassOptions: string[]
  nativePlayerSharing: {
    atmosphere: boolean
    portClass: boolean
  }
  customFields: CustomFieldDefinition[]
}

/**
 * Valid system placements use finite normalized coordinates mapped into the initial scene body.
 * Values may extend beyond [0, 1] as the schematic scene grows.
 */
export type ObjectPlacement =
  | { kind: 'system'; x: number; y: number }
  | { kind: 'orbit'; orbitId: string }

export interface EncounterEntry {
  title: string
  notes: string
  rangeStart?: number
  rangeEnd?: number
}

export interface EncounterTable {
  id: string
  name: string
  entries: EncounterEntry[]
}

export interface EncounterTableData {
  /** Single-table shape accepted from earlier Warden files. */
  encounterTable?: EncounterEntry[]
  encounterTables?: EncounterTable[]
}

/**
 * Catalogue entity with stable ID/key, domain values, and either system-level or Orbit placement.
 * A Jump Point's optional physical Station link is separate from logical route endpoints.
 */
export interface SystemObject<P extends CataloguePlacement = ObjectPlacement> extends EncounterTableData {
  id: string
  publication: PublicationMode
  /** Only true keeps the object's orbital placement fixed during player playback. */
  isStatic?: boolean
  /** Optional per-object glyph fill; absence retains the map's current theme and type styling. */
  markerColor?: string
  family: ObjectFamily
  subtype: string
  locationKey: string
  /** Exact assignment kept from a campaign that admitted the same key on several objects. */
  legacyLocationKey?: { objectId: string; key: string }
  name: string
  description: string
  playerText: string
  playerFieldMasks: string[]
  placement: P
  /** Exact effective position retained from an older Zone frame. */
  legacyZonePlacement?: { systemId: string; orbitId: string | null; x: number; y: number }
  atmosphere?: string
  portClass?: string
  customFieldValues?: Record<string, CustomFieldValue>
  jumpStationId?: string | null
}

/** Horizontal and vertical Orbit extents, measured in SVG scene units. */
export interface OrbitRadii {
  horizontal: number
  vertical: number
}

/**
 * Hosted Orbits use a stable object ID; unoccupied centers store normalized map coordinates.
 */
export type Orbit = {
  id: string
  order: number
} & (
  | { hostId: string; center?: never }
  | { hostId: null; center: Point }
)

/** A selected Jump Point is optional at either known system endpoint. */
export type JumpRouteEndpoint = {
  systemId: string
  pointId: string | null
}

/**
 * A route connects distinct known systems, optionally through local Jump Points, or ends at an unresolved exit.
 */
export type JumpRoute = EncounterTableData & {
  id: string
  name?: string
  jumpLevel: number
  fromSystemId: string
  fromPointId: string | null
  playerShared: boolean
} & (
  | { toSystemId: string; toPointId: string | null; unresolvedExit?: never }
  | { toSystemId: null; toPointId: null; unresolvedExit: string }
)

/** New route values accepted by the domain create and update operations. */
export type JumpRouteInput = {
  jumpLevel: number
  fromSystemId: string
  fromPointId: string | null
  playerShared?: boolean
} & (
  | { toSystemId: string; toPointId: string | null; unresolvedExit?: never }
  | { toSystemId: null; toPointId: null; unresolvedExit: string }
)

export interface StarSystem extends EncounterTableData {
  id: string
  name: string
  publication: PublicationMode
  objects: SystemObject[]
  orbits: Orbit[]
  annotations: MapAnnotation[]
}

/** Controls the name and type information available in the Warden's player-facing preview. */
export type PublicationMode = 'hidden' | 'unknown' | 'known-type' | 'revealed'

/** Validated values that update private and player-facing chart labels plus one system's publication. */
export interface ChartDetailsChanges {
  clusterName: string
  systemName: string
  playerTitle: string
  publication: PublicationMode
}

/** A route root's owner is the route containing this branch; Orbit occupants inherit that owner. */
export type RouteObjectPlacement =
  | { kind: 'route'; progression: number }
  | Extract<ObjectPlacement, { kind: 'orbit' }>

export type CataloguePlacement = ObjectPlacement | RouteObjectPlacement
export type RouteObject = Omit<SystemObject<RouteObjectPlacement>, 'legacyZonePlacement'>
export type CatalogueObject = SystemObject<CataloguePlacement>

export interface RouteContents {
  objects: RouteObject[]
  orbits: Array<Extract<Orbit, { hostId: string }>>
}

export type PreparedDiscoveryChange = { id: string; targetLabel?: string } & (
  | { kind: 'zone' | 'object'; publication: PublicationMode }
  | { kind: 'route'; playerShared: boolean }
)

export type PreparedDiscoveryTarget = Pick<PreparedDiscoveryChange, 'kind' | 'id'>

export interface PreparedDiscovery {
  id: string
  name: string
  changes: PreparedDiscoveryChange[]
}

export interface JumpCluster {
  id: string
  name: string
  /** Player-facing title, independent from the private Jump Cluster name. */
  playerTitle: string
  systems: StarSystem[]
  preparedDiscoveries: PreparedDiscovery[]
  /** Private comparison reference advanced by successful link generation, independently of edit history. */
  lastGeneratedPlayer?: ComparablePlayerProjection
  routes: JumpRoute[]
  annotations: MapAnnotation[]
  /** Sparse contents indexed by Jump Route ID. */
  routeContents: Record<string, RouteContents>
}

export interface JumpPointReference {
  point: SystemObject
  system: StarSystem
}

/**
 * Durable local campaign map; temporary view/zoom state is intentionally kept outside this shape.
 */
export interface LocalWorkspace {
  version: 10
  id: string
  cluster: JumpCluster
  layout: {
    /** Normalized cluster positions; interactive system drags clamp each axis to [0, 1]. */
    systemPositions: Record<string, Point>
    /** Optional Warden-authored preferred frame sizes relative to each system anchor. */
    systemFrames?: Record<string, SystemFrameInsets>
    /** Manually placed unresolved-exit targets in absolute SVG scene coordinates, keyed by route ID. */
    unresolvedExitPositions?: Record<string, Point>
    /** Orbit radii in SVG scene units. */
    orbitRadii: Record<string, OrbitRadii>
    /** Orbit rotations in degrees. */
    orbitRotations: Record<string, number>
    /** Object positions around Orbits in radians; missing entries use sibling-order defaults. */
    objectAngles: Record<string, number>
  }
  objectFieldSettings: ObjectFieldSettings
}

/** Versioned portable layout; numeric radii and separate ellipse radii are accepted for legacy exports. */
export interface ExportedLayout {
  version: 1
  orbitRadii: Record<string, OrbitRadii | number>
  orbitEllipseRadii?: Record<string, OrbitRadii>
  orbitRotations?: Record<string, number>
  objectAngles: Record<string, number>
  /** Optional for older files; manually placed unresolved targets are keyed by Cluster route ID. */
  unresolvedExitPositions?: Record<string, Point>
  /** Optional saved Warden frames, keyed by Cluster system ID. */
  systemFrames?: Record<string, SystemFrameInsets>
}

export type JumpClusterExport = {
  format: 'ttrpg-cluster-control-map'
  version: 10
  type: 'cluster'
  cluster: JumpCluster
  objectFieldSettings: ObjectFieldSettings
  layout: ExportedLayout & { systemPositions: Record<string, Point> }
}

export type StarSystemExport = {
  format: 'ttrpg-cluster-control-map'
  version: 6
  type: 'system'
  system: StarSystem
  objectFieldSettings: ObjectFieldSettings
  layout: Omit<ExportedLayout, 'systemFrames'>
}

/** Informational import preview; possible name/key matches do not merge map entities. */
export interface JsonImportSummary {
  type: 'cluster' | 'system'
  systems: number
  objects: number
  orbits: number
  routes: number
  customFields: number
  locationKeyReplacements: Array<{ name: string; system: string; originalKey: string; replacementKey: string }>
  idCollisions: Array<{ entity: string; name: string; id: string }>
  possibleMatches: Array<{ entity: string; name: string; existingSystem: string; reason: string }>
}

/** Validated copy candidate returned before confirmation or persistence. */
export interface PreparedJsonImport {
  workspace: LocalWorkspace
  addedSystemIds: string[]
  summary: JsonImportSummary
}

/** Partial fields accepted by the object-edit command; omitted fields retain their current values. */
export interface SystemObjectChanges {
  publication?: PublicationMode
  isStatic?: boolean
  /** Null removes the saved override; omission preserves it. */
  markerColor?: string | null
  playerText?: string
  playerFieldMasks?: string[]
  locationKey?: string
  name?: string
  description?: string
  subtype?: string
  placement?: ObjectPlacement
  atmosphere?: string
  portClass?: string
  customFieldValues?: Record<string, CustomFieldValue>
  jumpStationId?: string | null
}

export type MapDeletionTarget =
  | { kind: 'system'; systemId: string }
  | { kind: 'object'; systemId: string; objectId: string }
  | { kind: 'objects'; objectIds: readonly string[] }
  | { kind: 'orbit'; systemId: string; orbitId: string }
  | { kind: 'route-object'; routeId: string; objectId: string }
  | { kind: 'route'; routeId: string }

export interface MapDeletionPlan {
  workspace: LocalWorkspace
  entityLabel: string
  affectedEntities: string[]
  removedSystemIds: string[]
  removedObjectIds: string[]
  removedOrbitIds: string[]
  removedRouteIds: string[]
  detachedRouteAttachments: Array<{
    routeId: string
    end: 'from' | 'to'
    pointId: string
    systemId: string
  }>
  clearedStationLinks: Array<{ objectId: string; stationId: string }>
  reorderedOrbits: Array<{ orbitId: string; label: string; fromOrder: number; toOrder: number }>
  /** Stable description of semantic consequences; excludes unrelated workspace edits. */
  effectSignature: string
}

/** Creates the built-in field options with no custom definitions. */
export function defaultObjectFieldSettings(): ObjectFieldSettings {
  return {
    atmosphereOptions: ['Breathable', 'Unbreathable', 'Vacuum'],
    portClassOptions: ['Class I', 'Class II', 'Class III'],
    nativePlayerSharing: { atmosphere: false, portClass: false },
    customFields: [],
  }
}
