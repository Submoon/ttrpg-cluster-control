import { catalogueTypes } from './workspace-model'
import { isMarkerColor } from './marker-color'
import { isAnnotationGeometry, isAnnotationLabel, type AnnotationGeometry } from './map-annotations'
import { PLAYER_DOCUMENT_VERSION } from './player-projection'
import type {
  CustomFieldType,
  ObjectFamily,
  OrbitRadii,
  Point,
} from './workspace-model'
import type {
  PlayerAnnotation,
  PlayerClusterDocument,
  PlayerFieldValue,
  PlayerObjectMarker,
  PlayerOrbit,
  PlayerRoute,
  PlayerRouteBranch,
  PlayerSystemDocument,
  PlayerSystemMarker,
} from './player-projection'

export type PlayerDocumentErrorCode =
  | 'invalid-json'
  | 'unsupported-format'
  | 'unsupported-version'
  | 'invalid-document'
  | 'too-large'
  | 'empty-document'

const errorMessages: Record<PlayerDocumentErrorCode, string> = {
  'invalid-json': 'The player JSON file is not valid JSON.',
  'unsupported-format': 'This file is not a supported player document.',
  'unsupported-version': 'This player document version is not supported.',
  'invalid-document': 'The player document is invalid.',
  'too-large': 'The player document exceeds the supported size or work limit.',
  'empty-document': 'The player document contains no public map features.',
}

/** Safe, stable failure for parsing, validating, or serializing a player document. */
export class PlayerDocumentError extends Error {
  readonly code: PlayerDocumentErrorCode

  constructor(code: PlayerDocumentErrorCode) {
    super(errorMessages[code])
    this.name = 'PlayerDocumentError'
    this.code = code
  }
}

const PLAYER_FORMAT = 'ttrpg-cluster-control-player'
const LEGACY_PLAYER_VERSION = 1
const ROUTE_ATTACHMENT_VERSION = 2
const ROUTE_BRANCH_VERSION = 3
export const MAX_PLAYER_JSON_BYTES = 4 * 1024 * 1024
const MAX_JSON_DEPTH = 64
const MAX_TEXT_BYTES = 256 * 1024
const MAX_SYSTEMS = 256
const MAX_ROUTES = 512
const MAX_OBJECTS_PER_SYSTEM = 2_000
const MAX_ORBITS_PER_SYSTEM = 2_000
const MAX_OBJECTS_TOTAL = 10_000
const MAX_ORBITS_TOTAL = 10_000
const MAX_FIELDS_TOTAL = 20_000
const MAX_ANNOTATIONS_TOTAL = 10_000
const MAX_ANNOTATION_POINTS_TOTAL = 60_000
const MAX_GEOMETRY_VALUE = 1_000_000_000
const encoder = new TextEncoder()

interface WorkCounts {
  objects: number
  orbits: number
  fields: number
  annotations: number
  annotationPoints: number
  annotationIds: Set<string>
}

function fail(code: PlayerDocumentErrorCode): never {
  throw new PlayerDocumentError(code)
}

function invalidDocument(): never {
  return fail('invalid-document')
}

function tooLarge(): never {
  return fail('too-large')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function byteLength(value: string): number {
  return encoder.encode(value).byteLength
}

function isUtf8WithinLimit(value: string, maximumBytes: number): boolean {
  let bytes = 0
  for (const character of value) {
    const codePoint = character.codePointAt(0)!
    bytes += codePoint <= 0x7f ? 1
      : codePoint <= 0x7ff ? 2
        : codePoint >= 0xd800 && codePoint <= 0xdfff ? 3
          : codePoint <= 0xffff ? 3
            : 4
    if (bytes > maximumBytes) return false
  }
  return true
}

function readText(value: unknown, budget: SerializedJsonBudget, nonblank = false): string {
  if (
    typeof value !== 'string'
    || (budget.portable && (value.length > MAX_TEXT_BYTES || !isUtf8WithinLimit(value, MAX_TEXT_BYTES)))
    || (nonblank && !value.trim())
  ) {
    return invalidDocument()
  }
  return value
}

function readFiniteGeometry(value: unknown, budget: SerializedJsonBudget, positive = false): number {
  if (
    typeof value !== 'number'
    || !Number.isFinite(value)
    || (budget.portable && Math.abs(value) > MAX_GEOMETRY_VALUE)
    || (positive && value <= 0)
  ) {
    return invalidDocument()
  }
  return value
}

function readPoint(value: unknown, budget: SerializedJsonBudget): Point {
  if (!isRecord(value)) return invalidDocument()
  const point = {
    x: readFiniteGeometry(value.x, budget),
    y: readFiniteGeometry(value.y, budget),
  }
  budget.startObject()
  budget.addKey('x')
  budget.addNumber(point.x)
  budget.addKey('y')
  budget.addNumber(point.y)
  budget.endObject()
  return point
}

function readPublicId(
  value: unknown,
  kind: 'system' | 'route' | 'object' | 'orbit' | 'branch' | 'annotation',
  budget: SerializedJsonBudget,
): string {
  const limit = kind === 'system' ? MAX_SYSTEMS
    : kind === 'route' ? MAX_ROUTES
      : kind === 'object' ? MAX_OBJECTS_PER_SYSTEM
        : kind === 'branch' ? MAX_OBJECTS_TOTAL
          : kind === 'annotation' ? MAX_ANNOTATIONS_TOTAL : MAX_ORBITS_PER_SYSTEM
  if (typeof value !== 'string' || value.length > (budget.portable ? 20 : kind.length + 1 + 16)) return invalidDocument()
  const prefix = `${kind}-`
  if (!value.startsWith(prefix)) return invalidDocument()
  const suffix = value.slice(prefix.length)
  if (!/^\d+$/.test(suffix)) return invalidDocument()
  const index = Number(suffix)
  if (!Number.isSafeInteger(index) || index < 1 || (budget.portable && index > limit) || String(index) !== suffix) {
    return invalidDocument()
  }
  return value
}

function readFamily(value: unknown): ObjectFamily {
  if (
    value === 'CelestialBody'
    || value === 'SmallBody/Field'
    || value === 'Installation'
    || value === 'Vessel'
    || value === 'JumpPoint'
    || value === 'Phenomenon'
    || value === 'Other'
  ) {
    return value
  }
  return invalidDocument()
}

function readFamilyAndSubtype(value: Record<string, unknown>, budget: SerializedJsonBudget): { family: ObjectFamily; subtype: string } {
  const family = readFamily(value.family)
  const subtype = readText(value.subtype, budget, true)
  if (family !== 'Other' && !catalogueTypes.some(type => type.family === family && type.value === subtype)) {
    return invalidDocument()
  }
  return { family, subtype }
}

function subtypeLabel(family: ObjectFamily, subtype: string): string {
  if (family === 'Other') return subtype.trim() || 'Other'
  const catalogueType = catalogueTypes.find(type => type.family === family && type.value === subtype)
  if (!catalogueType) return invalidDocument()
  return catalogueType.label
}

function checkJsonDepth(text: string): void {
  let depth = 0
  let inString = false
  let escaped = false

  for (const character of text) {
    if (inString) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') inString = false
      continue
    }

    if (character === '"') inString = true
    else if (character === '{' || character === '[') {
      depth += 1
      if (depth > MAX_JSON_DEPTH) tooLarge()
    } else if (character === '}' || character === ']') {
      depth -= 1
    }
  }
}

interface JsonContainerFrame {
  kind: 'array' | 'object'
  entries: number
  expectsValue: boolean
}

/** Counts canonical JSON bytes as the allowlisted document is reconstructed. */
class SerializedJsonBudget {
  private bytes = 0
  private readonly frames: JsonContainerFrame[] = []
  private rootStarted = false

  constructor(readonly portable: boolean) {}

  startRootObject(): void {
    if (this.rootStarted || this.frames.length !== 0) return invalidDocument()
    this.rootStarted = true
    this.addBytes(1)
    this.frames.push({ kind: 'object', entries: 0, expectsValue: false })
  }

  startObject(): void {
    this.beforeValue()
    this.addBytes(1)
    this.frames.push({ kind: 'object', entries: 0, expectsValue: false })
  }

  endObject(): void {
    const frame = this.frames.pop()
    if (!frame || frame.kind !== 'object' || frame.expectsValue) return invalidDocument()
    this.addBytes(1)
  }

  startArray(): void {
    this.beforeValue()
    this.addBytes(1)
    this.frames.push({ kind: 'array', entries: 0, expectsValue: false })
  }

  endArray(): void {
    const frame = this.frames.pop()
    if (!frame || frame.kind !== 'array') return invalidDocument()
    this.addBytes(1)
  }

  addKey(value: string): void {
    const frame = this.frames[this.frames.length - 1]
    if (!frame || frame.kind !== 'object' || frame.expectsValue) return invalidDocument()
    if (frame.entries > 0) this.addBytes(1)
    this.addEscapedString(value)
    this.addBytes(1)
    frame.expectsValue = true
  }

  addString(value: string): void {
    this.beforeValue()
    this.addEscapedString(value)
  }

  addNumber(value: number): void {
    this.beforeValue()
    if (!Number.isFinite(value)) return invalidDocument()
    this.addBytes(Object.is(value, -0) ? 1 : String(value).length)
  }

  addBoolean(value: boolean): void {
    this.beforeValue()
    this.addBytes(value ? 4 : 5)
  }

  addNull(): void {
    this.beforeValue()
    this.addBytes(4)
  }

  finish(): void {
    if (!this.rootStarted || this.frames.length !== 0) return invalidDocument()
  }

  private beforeValue(): void {
    const frame = this.frames[this.frames.length - 1]
    if (!frame) return invalidDocument()
    if (frame.kind === 'object') {
      if (!frame.expectsValue) return invalidDocument()
      frame.expectsValue = false
    } else {
      if (frame.entries > 0) this.addBytes(1)
    }
    frame.entries += 1
  }

  private addEscapedString(value: string): void {
    if (!this.portable) return
    this.addBytes(2)
    for (const character of value) {
      const codePoint = character.codePointAt(0)!
      const size = character === '"' || character === '\\'
        ? 2
        : codePoint <= 0x1f
          ? codePoint === 0x08 || codePoint === 0x09 || codePoint === 0x0a
            || codePoint === 0x0c || codePoint === 0x0d
            ? 2
            : 6
          : codePoint <= 0x7f
            ? 1
            : codePoint <= 0x7ff
              ? 2
              : codePoint >= 0xd800 && codePoint <= 0xdfff
                ? 6
                : codePoint <= 0xffff
                  ? 3
                  : 4
      this.addBytes(size)
    }
  }

  private addBytes(value: number): void {
    if (!this.portable) return
    this.bytes += value
    if (this.bytes > MAX_PLAYER_JSON_BYTES) tooLarge()
  }
}

/** Parses bounded UTF-8 player JSON, returning only reconstructed public DTO fields. */
export function parsePlayerJson(text: string): PlayerClusterDocument {
  if (typeof text !== 'string') return invalidDocument()
  if (byteLength(text) > MAX_PLAYER_JSON_BYTES) return tooLarge()
  if (!text.trim()) return fail('empty-document')
  checkJsonDepth(text)

  let input: unknown
  try {
    input = JSON.parse(text) as unknown
  } catch {
    return fail('invalid-json')
  }
  return restorePlayerDocument(input)
}

/** Validates unknown player data and rebuilds a detached document without extension properties. */
export function restorePlayerDocument(input: unknown): PlayerClusterDocument {
  const document = reconstructPlayerDocument(input)
  return isRecord(input) && input.version === LEGACY_PLAYER_VERSION
    ? { ...document, routes: document.routes.filter(route => !isResolvedSameSystemLoop(route)) }
    : document
}

/** Revalidates a current public projection received from an authenticated local Warden window. */
export function restoreLivePlayerDocument(input: unknown): PlayerClusterDocument {
  if (!isRecord(input) || input.version !== PLAYER_DOCUMENT_VERSION) return fail('unsupported-version')
  return reconstructPlayerDocument(input, false)
}

/** Reconstructs and validates the complete schema before any legacy admission cleanup. */
function reconstructPlayerDocument(input: unknown, portable = true): PlayerClusterDocument {
  if (!isRecord(input)) return invalidDocument()
  if (input.format !== PLAYER_FORMAT) return fail('unsupported-format')
  if (input.version !== LEGACY_PLAYER_VERSION && input.version !== ROUTE_ATTACHMENT_VERSION
    && input.version !== ROUTE_BRANCH_VERSION && input.version !== PLAYER_DOCUMENT_VERSION) {
    return fail('unsupported-version')
  }
  const hasRouteAttachments = input.version >= ROUTE_ATTACHMENT_VERSION
  const hasRouteBranches = input.version >= ROUTE_BRANCH_VERSION
  const hasAnnotations = input.version === PLAYER_DOCUMENT_VERSION
  const routeBranchInput = hasRouteBranches ? input.routeBranches : []
  if (!Array.isArray(routeBranchInput)
    || (!hasRouteBranches && Object.hasOwn(input, 'routeBranches'))) return invalidDocument()
  if (portable && routeBranchInput.length > MAX_OBJECTS_TOTAL) return tooLarge()
  const annotationInput = hasAnnotations ? input.annotations : []
  if (!Array.isArray(annotationInput)) return invalidDocument()

  if (!Array.isArray(input.systems)) return invalidDocument()
  if (portable && !input.systems.length && !routeBranchInput.length && !annotationInput.length) return fail('empty-document')
  if (portable && input.systems.length > MAX_SYSTEMS) return tooLarge()
  if (!Array.isArray(input.routes)) return invalidDocument()
  if (portable && input.routes.length > MAX_ROUTES) return tooLarge()

  const outputBudget = new SerializedJsonBudget(portable)
  const title = readText(input.title, outputBudget, true)
  const counts: WorkCounts = { objects: 0, orbits: 0, fields: 0, annotations: 0, annotationPoints: 0, annotationIds: new Set() }
  outputBudget.startRootObject()
  outputBudget.addKey('format')
  outputBudget.addString(PLAYER_FORMAT)
  outputBudget.addKey('version')
  outputBudget.addNumber(PLAYER_DOCUMENT_VERSION)
  outputBudget.addKey('title')
  outputBudget.addString(title)
  outputBudget.addKey('systems')
  outputBudget.startArray()
  const systems: PlayerSystemMarker[] = []
  for (const candidate of input.systems) {
    systems.push(restoreSystemMarker(candidate, counts, outputBudget, hasAnnotations))
  }
  outputBudget.endArray()
  outputBudget.addKey('routes')
  outputBudget.startArray()
  const routes: PlayerRoute[] = []
  for (const candidate of input.routes) {
    routes.push(restoreRoute(candidate, outputBudget, hasRouteAttachments))
  }
  outputBudget.endArray()
  outputBudget.addKey('routeBranches')
  outputBudget.startArray()
  const routeBranches: PlayerRouteBranch[] = []
  const routesById = uniqueById(routes)
  for (const candidate of routeBranchInput) {
    routeBranches.push(restoreRouteBranch(candidate, routesById, counts, outputBudget))
  }
  outputBudget.endArray()
  outputBudget.addKey('annotations')
  const annotations = restoreAnnotations(annotationInput, counts, outputBudget)
  outputBudget.endObject()
  outputBudget.finish()
  uniqueById(routeBranches)
  assertUniqueIds(systems, routes)
  assertClusterReferences(systems, routes)
  if (hasRouteAttachments && routes.some(isResolvedSameSystemLoop)) return invalidDocument()

  return {
    format: PLAYER_FORMAT,
    version: PLAYER_DOCUMENT_VERSION,
    title,
    systems,
    routes,
    routeBranches,
    annotations,
  }
}

function restoreAnnotations(input: unknown, counts: WorkCounts, budget: SerializedJsonBudget): PlayerAnnotation[] {
  if (!Array.isArray(input)) return invalidDocument()
  counts.annotations += input.length
  if (budget.portable && counts.annotations > MAX_ANNOTATIONS_TOTAL) return tooLarge()
  budget.startArray()
  const annotations: PlayerAnnotation[] = []
  for (const value of input) {
    if (!isRecord(value)) return invalidDocument()
    const id = readPublicId(value.id, 'annotation', budget)
    if (counts.annotationIds.has(id)) return invalidDocument()
    counts.annotationIds.add(id)
    budget.startObject()
    budget.addKey('id')
    budget.addString(id)
    budget.addKey('geometry')
    const geometry = restoreAnnotationGeometry(value.geometry, counts, budget)
    const { label, color } = value
    if (!isAnnotationLabel(geometry.kind, label) || !isMarkerColor(color)) return invalidDocument()
    budget.addKey('label')
    budget.addString(label)
    budget.addKey('color')
    budget.addString(color)
    budget.endObject()
    annotations.push({ id, geometry, label, color })
  }
  budget.endArray()
  return annotations
}

function restoreAnnotationGeometry(value: unknown, counts: WorkCounts, budget: SerializedJsonBudget): AnnotationGeometry {
  if (!isRecord(value)) return invalidDocument()
  counts.annotationPoints += (value.kind === 'polygon' || value.kind === 'polyline') && Array.isArray(value.vertices)
    ? value.vertices.length
    : value.kind === 'text' ? 1 : 2
  if (budget.portable && counts.annotationPoints > MAX_ANNOTATION_POINTS_TOTAL) return tooLarge()
  if (!isAnnotationGeometry(value)) return invalidDocument()
  budget.startObject()
  budget.addKey('kind')
  budget.addString(value.kind)
  const point = (key: string, value: Point): Point => {
    budget.addKey(key)
    return readPoint(value, budget)
  }
  const pointPair = (key: string, [first, second]: [Point, Point]): [Point, Point] => {
    budget.addKey(key)
    budget.startArray()
    const restored: [Point, Point] = [readPoint(first, budget), readPoint(second, budget)]
    budget.endArray()
    return restored
  }
  const points = (key: string, values: readonly Point[]): Point[] => {
    budget.addKey(key)
    budget.startArray()
    const restored = values.map(value => readPoint(value, budget))
    budget.endArray()
    return restored
  }
  let geometry: AnnotationGeometry
  switch (value.kind) {
    case 'rectangle':
      geometry = { kind: value.kind, corners: pointPair('corners', value.corners) }
      break
    case 'circle':
      geometry = { kind: value.kind, center: point('center', value.center), radiusPoint: point('radiusPoint', value.radiusPoint) }
      break
    case 'line':
      geometry = { kind: value.kind, endpoints: pointPair('endpoints', value.endpoints) }
      break
    case 'polyline':
    case 'polygon':
      geometry = { kind: value.kind, vertices: points('vertices', value.vertices) }
      break
    case 'text':
      geometry = { kind: value.kind, anchor: point('anchor', value.anchor) }
      break
  }
  budget.endObject()
  return geometry
}

/** Serializes a validated player document after rebuilding its allowlisted public shape. */
export function serializePlayerJson(document: PlayerClusterDocument): string {
  const safeDocument = reconstructPlayerDocument(document)
  if (safeDocument.routes.some(isResolvedSameSystemLoop)) return invalidDocument()
  const serialized = JSON.stringify(safeDocument)
  if (typeof serialized !== 'string') return invalidDocument()
  if (byteLength(serialized) > MAX_PLAYER_JSON_BYTES) return tooLarge()
  return serialized
}

function isResolvedSameSystemLoop(route: PlayerRoute): boolean {
  return route.destination.kind === 'system' && route.fromSystemId === route.destination.systemId
}

function restoreSystemMarker(
  value: unknown,
  counts: WorkCounts,
  budget: SerializedJsonBudget,
  hasAnnotations: boolean,
): PlayerSystemMarker {
  if (!isRecord(value)) return invalidDocument()
  const id = readPublicId(value.id, 'system', budget)
  budget.startObject()
  budget.addKey('id')
  budget.addString(id)
  budget.addKey('position')
  const position = readPoint(value.position, budget)

  if (value.disclosure === 'unknown') {
    if (value.label !== 'Unknown presence') return invalidDocument()
    budget.addKey('disclosure')
    budget.addString('unknown')
    budget.addKey('label')
    budget.addString('Unknown presence')
    budget.endObject()
    return { id, position, disclosure: 'unknown', label: 'Unknown presence' }
  }
  if (value.disclosure === 'known-type') {
    if (value.type !== 'star-system' || (value.label !== 'Zone' && value.label !== 'Star system')) return invalidDocument()
    budget.addKey('disclosure')
    budget.addString('known-type')
    budget.addKey('type')
    budget.addString('star-system')
    budget.addKey('label')
    budget.addString('Zone')
    budget.endObject()
    return { id, position, disclosure: 'known-type', type: 'star-system', label: 'Zone' }
  }
  if (value.disclosure !== 'revealed' || value.type !== 'star-system') return invalidDocument()

  const label = readText(value.label, budget, true)
  budget.addKey('disclosure')
  budget.addString('revealed')
  budget.addKey('type')
  budget.addString('star-system')
  budget.addKey('label')
  budget.addString(label)
  budget.addKey('map')
  const map = restoreSystemDocument(value.map, counts, budget)
  budget.addKey('annotations')
  const annotations = restoreAnnotations(hasAnnotations ? value.annotations : [], counts, budget)
  budget.endObject()
  return {
    id,
    position,
    disclosure: 'revealed',
    type: 'star-system',
    label,
    map,
    annotations,
  }
}

function restoreRouteBranch(
  value: unknown,
  routesById: ReadonlyMap<string, PlayerRoute>,
  counts: WorkCounts,
  budget: SerializedJsonBudget,
): PlayerRouteBranch {
  if (!isRecord(value) || !isRecord(value.anchor) || Object.keys(value).length !== 3) return invalidDocument()
  const id = readPublicId(value.id, 'branch', budget)
  budget.startObject()
  budget.addKey('id')
  budget.addString(id)
  budget.addKey('anchor')
  budget.startObject()
  const input = value.anchor
  let anchor: PlayerRouteBranch['anchor']
  if (input.kind === 'detached' && Object.keys(input).length === 2) {
    budget.addKey('kind')
    budget.addString('detached')
    budget.addKey('position')
    anchor = { kind: 'detached', position: readPoint(input.position, budget) }
  } else if (input.kind === 'route' && Object.keys(input).length === 3) {
    const routeId = readPublicId(input.routeId, 'route', budget)
    const progression = readFiniteGeometry(input.progression, budget)
    if (!routesById.has(routeId) || progression < 0 || progression > 1) return invalidDocument()
    budget.addKey('kind')
    budget.addString('route')
    budget.addKey('routeId')
    budget.addString(routeId)
    budget.addKey('progression')
    budget.addNumber(progression)
    anchor = { kind: 'route', routeId, progression }
  } else {
    return invalidDocument()
  }
  budget.endObject()
  budget.addKey('map')
  const map = restoreSystemDocument(value.map, counts, budget, 'branch-root')
  budget.endObject()

  const roots = map.objects.filter(object => object.placement.kind === 'branch-root')
  if (roots.length !== 1 || roots[0]!.position.x !== 0 || roots[0]!.position.y !== 0
    || map.orbits.some(orbit => orbit.hostId === null)) return invalidDocument()
  return { id, anchor, map }
}

function restoreSystemDocument(
  value: unknown,
  counts: WorkCounts,
  budget: SerializedJsonBudget,
  rootKind: 'system' | 'branch-root' = 'system',
): PlayerSystemDocument {
  if (!isRecord(value) || !Array.isArray(value.objects) || !Array.isArray(value.orbits)) {
    return invalidDocument()
  }
  if (budget.portable && (value.objects.length > MAX_OBJECTS_PER_SYSTEM || value.orbits.length > MAX_ORBITS_PER_SYSTEM)) {
    return tooLarge()
  }
  counts.objects += value.objects.length
  counts.orbits += value.orbits.length
  if (budget.portable && (counts.objects > MAX_OBJECTS_TOTAL || counts.orbits > MAX_ORBITS_TOTAL)) return tooLarge()

  budget.startObject()
  budget.addKey('orbits')
  budget.startArray()
  const orbits: PlayerOrbit[] = []
  for (const candidate of value.orbits) orbits.push(restoreOrbit(candidate, budget))
  budget.endArray()
  const orbitById = uniqueById(orbits)
  budget.addKey('objects')
  budget.startArray()
  const objects: PlayerObjectMarker[] = []
  for (const candidate of value.objects) {
    objects.push(restoreObject(candidate, orbitById, counts, budget, rootKind))
  }
  budget.endArray()
  budget.endObject()
  const objectById = uniqueById(objects)
  const usedOrbitIds = new Set<string>()

  for (const object of objects) {
    if (object.placement.kind === 'orbit') usedOrbitIds.add(object.placement.orbitId)
  }
  if (usedOrbitIds.size !== orbits.length) return invalidDocument()

  for (const orbit of orbits) {
    if (orbit.hostId !== null && !objectById.has(orbit.hostId)) return invalidDocument()
  }
  assertAcyclicObjectHosts(objects, orbitById)
  assertStationAssociations(objects, objectById)

  return { objects, orbits }
}

function restoreOrbit(value: unknown, budget: SerializedJsonBudget): PlayerOrbit {
  if (!isRecord(value) || !isRecord(value.radii)) return invalidDocument()
  const id = readPublicId(value.id, 'orbit', budget)
  const hostId = value.hostId === null ? null : readPublicId(value.hostId, 'object', budget)
  const radii: OrbitRadii = {
    horizontal: readFiniteGeometry(value.radii.horizontal, budget, true),
    vertical: readFiniteGeometry(value.radii.vertical, budget, true),
  }
  const rotation = readFiniteGeometry(value.rotation, budget)

  budget.startObject()
  budget.addKey('id')
  budget.addString(id)
  budget.addKey('hostId')
  if (hostId === null) budget.addNull()
  else budget.addString(hostId)
  budget.addKey('center')
  const center = readPoint(value.center, budget)
  budget.addKey('radii')
  budget.startObject()
  budget.addKey('horizontal')
  budget.addNumber(radii.horizontal)
  budget.addKey('vertical')
  budget.addNumber(radii.vertical)
  budget.endObject()
  budget.addKey('rotation')
  budget.addNumber(rotation)
  budget.endObject()

  return {
    id,
    hostId,
    center,
    radii,
    rotation,
  }
}

function restoreObject(
  value: unknown,
  orbitById: Map<string, PlayerOrbit>,
  counts: WorkCounts,
  budget: SerializedJsonBudget,
  rootKind: 'system' | 'branch-root',
): PlayerObjectMarker {
  if (!isRecord(value)) return invalidDocument()
  const id = readPublicId(value.id, 'object', budget)
  budget.startObject()
  budget.addKey('id')
  budget.addString(id)
  budget.addKey('position')
  const position = readPoint(value.position, budget)
  budget.addKey('placement')
  const placement = restorePlacement(value.placement, orbitById, budget, rootKind)
  const geometry: Pick<PlayerObjectMarker, 'id' | 'position' | 'placement' | 'orbitalMotion'> = { id, position, placement }
  if (value.orbitalMotion !== undefined) {
    if (value.orbitalMotion !== true || placement.kind !== 'orbit') return invalidDocument()
    budget.addKey('orbitalMotion')
    budget.addBoolean(true)
    geometry.orbitalMotion = true
  }

  if (value.disclosure === 'unknown') {
    if (value.label !== 'Unknown presence') return invalidDocument()
    budget.addKey('disclosure')
    budget.addString('unknown')
    budget.addKey('label')
    budget.addString('Unknown presence')
    budget.endObject()
    return { ...geometry, disclosure: 'unknown', label: 'Unknown presence' }
  }
  if (value.disclosure !== 'known-type' && value.disclosure !== 'revealed') return invalidDocument()

  const { family, subtype } = readFamilyAndSubtype(value, budget)
  if (value.disclosure === 'known-type') {
    const label = subtypeLabel(family, subtype)
    if (value.label !== label) return invalidDocument()
    const markerColor = value.markerColor === undefined ? undefined : readMarkerColor(value.markerColor)
    budget.addKey('disclosure')
    budget.addString('known-type')
    budget.addKey('family')
    budget.addString(family)
    budget.addKey('subtype')
    budget.addString(subtype)
    budget.addKey('label')
    budget.addString(label)
    if (markerColor !== undefined) {
      budget.addKey('markerColor')
      budget.addString(markerColor)
    }
    budget.endObject()
    return {
      ...geometry,
      disclosure: 'known-type',
      family,
      subtype,
      label,
      ...(markerColor === undefined ? {} : { markerColor }),
    }
  }

  const label = readText(value.label, budget, true)
  const markerColor = value.markerColor === undefined ? undefined : readMarkerColor(value.markerColor)
  const playerText = readText(value.playerText, budget)
  if (!Array.isArray(value.fields)) return invalidDocument()
  counts.fields += value.fields.length
  if (budget.portable && counts.fields > MAX_FIELDS_TOTAL) return tooLarge()
  const fields: PlayerFieldValue[] = []
  let stationId: string | undefined
  if (value.stationId !== undefined) stationId = readPublicId(value.stationId, 'object', budget)

  budget.addKey('disclosure')
  budget.addString('revealed')
  budget.addKey('family')
  budget.addString(family)
  budget.addKey('subtype')
  budget.addString(subtype)
  budget.addKey('label')
  budget.addString(label)
  if (markerColor !== undefined) {
    budget.addKey('markerColor')
    budget.addString(markerColor)
  }
  budget.addKey('playerText')
  budget.addString(playerText)
  budget.addKey('fields')
  budget.startArray()
  for (const candidate of value.fields) fields.push(restoreField(candidate, budget))
  budget.endArray()
  if (stationId !== undefined) {
    budget.addKey('stationId')
    budget.addString(stationId)
  }
  budget.endObject()

  return {
    ...geometry,
    disclosure: 'revealed',
    family,
    subtype,
    label,
    ...(markerColor === undefined ? {} : { markerColor }),
    playerText,
    fields,
    ...(stationId === undefined ? {} : { stationId }),
  }
}

function readMarkerColor(value: unknown): string {
  if (!isMarkerColor(value)) return invalidDocument()
  return value
}

function restorePlacement(
  value: unknown,
  orbitById: Map<string, PlayerOrbit>,
  budget: SerializedJsonBudget,
  rootKind: 'system' | 'branch-root',
): PlayerObjectMarker['placement'] {
  if (!isRecord(value)) return invalidDocument()
  if (value.kind === rootKind) {
    if (rootKind === 'branch-root' && Object.keys(value).length !== 1) return invalidDocument()
    budget.startObject()
    budget.addKey('kind')
    budget.addString(rootKind)
    budget.endObject()
    return { kind: rootKind }
  }
  if (value.kind !== 'orbit') return invalidDocument()
  const orbitId = readPublicId(value.orbitId, 'orbit', budget)
  if (!orbitById.has(orbitId)) return invalidDocument()
  const angle = readFiniteGeometry(value.angle, budget)
  budget.startObject()
  budget.addKey('kind')
  budget.addString('orbit')
  budget.addKey('orbitId')
  budget.addString(orbitId)
  budget.addKey('angle')
  budget.addNumber(angle)
  budget.endObject()
  return { kind: 'orbit', orbitId, angle }
}

function restoreField(value: unknown, budget: SerializedJsonBudget): PlayerFieldValue {
  if (!isRecord(value)) return invalidDocument()
  const name = readText(value.name, budget, true)
  const type = readFieldType(value.type)
  budget.startObject()
  budget.addKey('name')
  budget.addString(name)
  budget.addKey('type')
  budget.addString(type)
  budget.addKey('value')
  if (type === 'text') {
    const fieldValue = readText(value.value, budget)
    budget.addString(fieldValue)
    budget.endObject()
    return { name, type, value: fieldValue }
  }
  if (type === 'number') {
    if (typeof value.value !== 'number' || !Number.isFinite(value.value)) return invalidDocument()
    budget.addNumber(value.value)
    budget.endObject()
    return { name, type, value: value.value }
  }
  if (type === 'boolean') {
    if (typeof value.value !== 'boolean') return invalidDocument()
    budget.addBoolean(value.value)
    budget.endObject()
    return { name, type, value: value.value }
  }
  const fieldValue = readText(value.value, budget, true)
  budget.addString(fieldValue)
  budget.endObject()
  return { name, type, value: fieldValue }
}

function readFieldType(value: unknown): CustomFieldType {
  if (value === 'text' || value === 'number' || value === 'boolean' || value === 'single-select') {
    return value
  }
  return invalidDocument()
}

function restoreRoute(
  value: unknown,
  budget: SerializedJsonBudget,
  hasRouteAttachments: boolean,
): PlayerRoute {
  if (!isRecord(value) || !isRecord(value.destination)) return invalidDocument()
  const id = readPublicId(value.id, 'route', budget)
  if (typeof value.jumpLevel !== 'number' || !Number.isSafeInteger(value.jumpLevel) || value.jumpLevel < 1) {
    return invalidDocument()
  }
  const fromSystemId = readPublicId(value.fromSystemId, 'system', budget)
  const fromPointId = hasRouteAttachments && value.fromPointId !== undefined
    ? readPublicId(value.fromPointId, 'object', budget)
    : undefined
  budget.startObject()
  budget.addKey('id')
  budget.addString(id)
  budget.addKey('jumpLevel')
  budget.addNumber(value.jumpLevel)
  budget.addKey('fromSystemId')
  budget.addString(fromSystemId)
  if (fromPointId !== undefined) {
    budget.addKey('fromPointId')
    budget.addString(fromPointId)
  }
  budget.addKey('destination')
  if (value.destination.kind === 'system') {
    const systemId = readPublicId(value.destination.systemId, 'system', budget)
    const pointId = hasRouteAttachments && value.destination.pointId !== undefined
      ? readPublicId(value.destination.pointId, 'object', budget)
      : undefined
    budget.startObject()
    budget.addKey('kind')
    budget.addString('system')
    budget.addKey('systemId')
    budget.addString(systemId)
    if (pointId !== undefined) {
      budget.addKey('pointId')
      budget.addString(pointId)
    }
    budget.endObject()
    budget.endObject()
    return {
      id,
      jumpLevel: value.jumpLevel,
      fromSystemId,
      ...(fromPointId === undefined ? {} : { fromPointId }),
      destination: { kind: 'system', systemId, ...(pointId === undefined ? {} : { pointId }) },
    }
  }
  if (value.destination.kind === 'unknown' && value.destination.label === 'Unknown destination') {
    if (hasRouteAttachments && value.destination.pointId !== undefined) return invalidDocument()
    budget.startObject()
    budget.addKey('kind')
    budget.addString('unknown')
    budget.addKey('position')
    const position = readPoint(value.destination.position, budget)
    budget.addKey('label')
    budget.addString('Unknown destination')
    budget.endObject()
    budget.endObject()
    return {
      id,
      jumpLevel: value.jumpLevel,
      fromSystemId,
      ...(fromPointId === undefined ? {} : { fromPointId }),
      destination: {
        kind: 'unknown',
        position,
        label: 'Unknown destination',
      },
    }
  }
  return invalidDocument()
}

function uniqueById<T extends { id: string }>(values: readonly T[]): Map<string, T> {
  const result = new Map<string, T>()
  for (const value of values) {
    if (result.has(value.id)) return invalidDocument()
    result.set(value.id, value)
  }
  return result
}

function assertUniqueIds(systems: readonly PlayerSystemMarker[], routes: readonly PlayerRoute[]): void {
  uniqueById(systems)
  uniqueById(routes)
}

function assertClusterReferences(systems: readonly PlayerSystemMarker[], routes: readonly PlayerRoute[]): void {
  const systemsById = uniqueById(systems)
  for (const route of routes) {
    const fromSystem = systemsById.get(route.fromSystemId)
    if (!fromSystem) return invalidDocument()
    if (route.fromPointId !== undefined) assertPlayerRoutePoint(fromSystem, route.fromPointId)
    if (route.destination.kind === 'system' && !systemsById.has(route.destination.systemId)) {
      return invalidDocument()
    }
    if (route.destination.kind === 'system' && route.destination.pointId !== undefined) {
      const destination = systemsById.get(route.destination.systemId)
      if (!destination) return invalidDocument()
      assertPlayerRoutePoint(destination, route.destination.pointId)
    }
  }
}

function assertPlayerRoutePoint(system: PlayerSystemMarker, pointId: string): void {
  if (system.disclosure !== 'revealed') return invalidDocument()
  const point = system.map.objects.find(object => object.id === pointId)
  if (!point || point.disclosure !== 'revealed' || point.family !== 'JumpPoint') return invalidDocument()
}

function assertAcyclicObjectHosts(
  objects: readonly PlayerObjectMarker[],
  orbitById: Map<string, PlayerOrbit>,
): void {
  const objectsById = uniqueById(objects)
  const stateByObjectId = new Map<string, 1 | 2>()

  for (const object of objects) {
    if (stateByObjectId.get(object.id) === 2) continue
    const path: string[] = []
    let currentId: string | null = object.id

    while (currentId !== null) {
      const state = stateByObjectId.get(currentId)
      if (state === 1) return invalidDocument()
      if (state === 2) break

      const current = objectsById.get(currentId)
      if (!current) return invalidDocument()
      stateByObjectId.set(currentId, 1)
      path.push(currentId)
      if (current.placement.kind !== 'orbit') {
        currentId = null
        continue
      }

      const orbit = orbitById.get(current.placement.orbitId)
      if (!orbit) return invalidDocument()
      currentId = orbit.hostId
    }

    for (const visitedId of path) stateByObjectId.set(visitedId, 2)
  }
}

function assertStationAssociations(
  objects: readonly PlayerObjectMarker[],
  objectsById: Map<string, PlayerObjectMarker>,
): void {
  for (const object of objects) {
    if (object.disclosure !== 'revealed' || object.stationId === undefined) continue
    if (object.family !== 'JumpPoint' || object.subtype !== 'jump-point' || object.stationId === object.id) {
      return invalidDocument()
    }
    const station = objectsById.get(object.stationId)
    if (
      !station
      || station.disclosure !== 'revealed'
      || station.family !== 'Installation'
      || station.subtype !== 'station'
    ) {
      return invalidDocument()
    }
  }
}
