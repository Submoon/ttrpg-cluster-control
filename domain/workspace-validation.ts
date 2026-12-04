/**
 * Runtime guards and editable-value validation keep external, stored, and domain data constraints consistent.
 */
import {
  catalogueTypes,
  customFieldApplicabilityTargetKey,
  type CustomFieldApplicabilityTarget,
  type CustomFieldDefinition,
  type CustomFieldValue,
  type EncounterEntry,
  type EncounterTable,
  type JumpRoute,
  type ObjectFamily,
  type ObjectFieldSettings,
  type Orbit,
  type Point,
  type PublicationMode,
  type SystemObject,
  type CatalogueObject,
  type RouteObject,
} from './workspace-model'
import { isMarkerColor } from './marker-color'
import { encounterRangeError, isUnrangedEncounterTable } from './encounter-ranges'

export const maxNameLength = 80

function isEncounterEntries(value: unknown): value is EncounterEntry[] {
  return isArrayOf(value, (entry): entry is EncounterEntry =>
    isRecord(entry)
    && typeof entry.title === 'string'
    && entry.title.length > 0 && entry.title.length <= maxNameLength
    && entry.title === entry.title.trim()
    && typeof entry.notes === 'string')
    && (isUnrangedEncounterTable(value) || encounterRangeError(value) === null)
}

export function hasValidEncounterTables(owner: Record<string, unknown>): boolean {
  if (owner.encounterTables === undefined) {
    return owner.encounterTable === undefined || isEncounterEntries(owner.encounterTable)
  }
  const tables = owner.encounterTables
  return owner.encounterTable === undefined
    && isArrayOf(tables, (table): table is EncounterTable =>
      isRecord(table) && typeof table.id === 'string' && table.id.trim().length > 0
      && typeof table.name === 'string' && table.name.length > 0 && table.name.length <= maxNameLength
      && table.name === table.name.trim() && isEncounterEntries(table.entries))
    && new Set(tables.map(table => table.id)).size === tables.length
}

/**
 * Trims required text and enforces an optional maximum length.
 * @param value User-entered text.
 * @param label Field name used in validation errors.
 * @param maxLength Optional maximum character count after trimming.
 * @returns Trimmed non-empty value.
 * @throws If the value is blank or exceeds maxLength.
 */
export function validText(value: string, label: string, maxLength?: number): string {
  const text = value.trim()
  if (!text) throw new Error(`${label} is required.`)
  if (maxLength !== undefined && text.length > maxLength) {
    throw new Error(`${label} must be ${maxLength} characters or fewer.`)
  }
  return text
}

/** Validates and trims a name using the shared maximum name length. */
export function validName(value: string, label: string): string {
  return validText(value, label, maxNameLength)
}

/**
 * Trims option labels and rejects blank, overlong, or case-insensitively duplicated values.
 * @param options Proposed option labels.
 * @param label Field name used in validation errors.
 * @returns Normalized labels in their original order.
 * @throws If options are not text values or contain invalid/duplicate labels.
 */
export function validFieldOptions(options: string[], label: string): string[] {
  if (!Array.isArray(options) || options.some(option => typeof option !== 'string')) {
    throw new Error(`${label} must be a list of text values.`)
  }

  const normalized = options.map(option => validText(option, label, maxNameLength))
  if (new Set(normalized.map(option => option.toLowerCase())).size !== normalized.length) {
    throw new Error(`${label} must not contain duplicate options.`)
  }
  return normalized
}

/** Narrows a non-null, non-array object to a string-keyed record. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Checks every array entry with the supplied type guard; an empty array passes. */
export function isArrayOf<T>(value: unknown, guard: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(guard)
}

function isCustomFieldValue(value: unknown): value is CustomFieldValue {
  return typeof value === 'string'
    || typeof value === 'boolean'
    || (typeof value === 'number' && Number.isFinite(value))
}

function isFieldOption(value: unknown): value is string {
  return typeof value === 'string'
    && !!value.trim()
    && value === value.trim()
    && value.length <= maxNameLength
}

function isFieldOptionList(value: unknown): value is string[] {
  return isArrayOf(value, isFieldOption)
    && new Set(value.map(option => option.toLowerCase())).size === value.length
}

/**
 * Validates a reusable definition's identity, name, scope, value type, and select options.
 * @param value Unknown definition candidate.
 * @returns True for one supported custom-field contract.
 */
function isCustomFieldDefinition(value: unknown): value is CustomFieldDefinition {
  if (
    !isRecord(value)
    || typeof value.id !== 'string'
    || !value.id
    || typeof value.name !== 'string'
    || !value.name.trim()
    || value.name !== value.name.trim()
    || value.name.length > maxNameLength
    || typeof value.playerShared !== 'boolean'
  ) {
    return false
  }

  if (value.applicability !== undefined && !isCustomFieldApplicability(value.applicability)) {
    return false
  }

  if (value.type === 'single-select') {
    return isFieldOptionList(value.options)
  }
  return (
    (value.type === 'text' || value.type === 'number' || value.type === 'boolean')
    && value.options === undefined
  )
}

/**
 * Accepts only known catalogue-family categories or valid family/subtype pairs.
 * @param value Unknown explicit scope target.
 * @returns True when the target uses a supported category/subtype form.
 */
function isCustomFieldApplicabilityTarget(value: unknown): value is CustomFieldApplicabilityTarget {
  if (!isRecord(value)) return false
  if (value.kind === 'category') {
    return isObjectFamily(value.family)
  }
  return value.kind === 'subtype'
    && isObjectFamily(value.family)
    && typeof value.subtype === 'string'
    && value.subtype.trim() !== ''
    && (value.family === 'Other'
      || catalogueTypes.some(type => type.family === value.family && type.value === value.subtype))
}

/**
 * Validates explicit category/subtype targets without allowing per-object scopes.
 * @param value Unknown stored scope; an empty array is a valid scope matching no objects.
 * @returns True when every target is supported and canonical target keys are unique.
 */
export function isCustomFieldApplicability(value: unknown): value is CustomFieldApplicabilityTarget[] {
  return isArrayOf(value, isCustomFieldApplicabilityTarget)
    && new Set(value.map(customFieldApplicabilityTargetKey)).size === value.length
}

/**
 * Validates shared native options and unique custom-field IDs/names and definitions.
 * @param value Unknown settings object.
 * @returns True when all options and definitions match the current field schema.
 */
export function isObjectFieldSettings(value: unknown): value is ObjectFieldSettings {
  if (
    !isRecord(value)
    || !isFieldOptionList(value.atmosphereOptions)
    || !isFieldOptionList(value.portClassOptions)
    || !isRecord(value.nativePlayerSharing)
    || typeof value.nativePlayerSharing.atmosphere !== 'boolean'
    || typeof value.nativePlayerSharing.portClass !== 'boolean'
    || !isArrayOf(value.customFields, isCustomFieldDefinition)
  ) {
    return false
  }

  const ids = new Set(value.customFields.map(field => field.id))
  const names = new Set(value.customFields.map(field => field.name.toLowerCase()))
  return ids.size === value.customFields.length
    && names.size === value.customFields.length
    && !ids.has('native:atmosphere')
    && !ids.has('native:port-class')
}

/**
 * Checks finite x/y coordinates without imposing a normalized range.
 * @param value Unknown point candidate.
 * @returns True for an object containing finite numeric coordinates.
 */
export function isPoint(value: unknown): value is Point {
  return isRecord(value)
    && typeof value.x === 'number'
    && Number.isFinite(value.x)
    && typeof value.y === 'number'
    && Number.isFinite(value.y)
}

/** Narrows a record whose every value is a finite scene point. */
export function isPointRecord(value: unknown): value is Record<string, Point> {
  return isRecord(value) && Object.values(value).every(isPoint)
}

/** Narrows unknown saved or edited data to one supported publication mode. */
export function isPublicationMode(value: unknown): value is PublicationMode {
  return value === 'hidden'
    || value === 'unknown'
    || value === 'known-type'
    || value === 'revealed'
}

function isObjectFamily(value: unknown): value is ObjectFamily {
  return value === 'CelestialBody'
    || value === 'SmallBody/Field'
    || value === 'Installation'
    || value === 'Vessel'
    || value === 'JumpPoint'
    || value === 'Phenomenon'
    || value === 'Other'
}

/**
 * Validates one object's shape, catalogue family/subtype, placement form, and primitive field values.
 * Cross-entity references and custom-field definition compatibility are checked at the containing-system boundary.
 * @param value Unknown object candidate.
 * @returns True when the object is structurally valid.
 */
function isCatalogueObject(value: unknown): value is CatalogueObject {
  if (
    !isRecord(value)
    || typeof value.id !== 'string'
    || !value.id
    || !isPublicationMode(value.publication)
    || (value.markerColor !== undefined && !isMarkerColor(value.markerColor))
    || (value.isStatic !== undefined && typeof value.isStatic !== 'boolean')
    || !isObjectFamily(value.family)
    || typeof value.subtype !== 'string'
    || !value.subtype.trim()
    || typeof value.locationKey !== 'string'
    || !value.locationKey.trim()
    || value.locationKey !== value.locationKey.trim()
    || typeof value.name !== 'string'
    || !value.name.trim()
    || value.name !== value.name.trim()
    || value.name.length > maxNameLength
    || typeof value.description !== 'string'
    || !hasValidEncounterTables(value)
    || typeof value.playerText !== 'string'
    || !isArrayOf(value.playerFieldMasks, (mask): mask is string => typeof mask === 'string' && mask.length > 0)
    || new Set(value.playerFieldMasks).size !== value.playerFieldMasks.length
    || !isRecord(value.placement)
  ) {
    return false
  }

  if (
    value.family !== 'JumpPoint'
    && value.jumpStationId !== undefined
  ) {
    return false
  }
  if (
    (value.atmosphere !== undefined
      && (typeof value.atmosphere !== 'string' || !value.atmosphere.trim()))
    || (value.portClass !== undefined
      && (typeof value.portClass !== 'string' || !value.portClass.trim()))
    || (value.customFieldValues !== undefined
      && (!isRecord(value.customFieldValues)
        || !Object.values(value.customFieldValues).every(isCustomFieldValue)))
  ) {
    return false
  }
  if (
    value.jumpStationId !== undefined
    && value.jumpStationId !== null
    && (typeof value.jumpStationId !== 'string' || !value.jumpStationId)
  ) {
    return false
  }

  if (
    value.family !== 'Other'
    && !catalogueTypes.some(type => type.value === value.subtype && type.family === value.family)
  ) {
    return false
  }

  if (value.placement.kind === 'system') {
    return isPoint(value.placement)
      && !Object.hasOwn(value.placement, 'progression') && !Object.hasOwn(value.placement, 'routeId')
  }
  if (value.placement.kind === 'route') {
    const progression = value.placement.progression
    return typeof progression === 'number' && Number.isFinite(progression)
      && progression >= 0 && progression <= 1
      && Object.keys(value.placement).length === 2
  }
  return value.placement.kind === 'orbit'
    && typeof value.placement.orbitId === 'string'
    && value.placement.orbitId.length > 0
    && !Object.hasOwn(value.placement, 'progression') && !Object.hasOwn(value.placement, 'routeId')
}

export function isSystemObject(value: unknown): value is SystemObject {
  return isCatalogueObject(value) && value.placement.kind !== 'route'
}

export function isRouteObject(value: unknown): value is RouteObject {
  return isCatalogueObject(value) && isRecord(value.placement)
    && !Object.hasOwn(value, 'legacyZonePlacement')
    && (value.placement.kind === 'route'
      || (value.placement.kind === 'orbit' && Object.keys(value.placement).length === 2))
}

/**
 * Validates the mutually exclusive hosted and unoccupied-center Orbit shapes.
 * @param value Unknown Orbit candidate.
 * @returns True when identity/order are valid and its host or finite center is structurally present.
 */
export function isOrbit(value: unknown): value is Orbit {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || value.id.length === 0
    || typeof value.order !== 'number'
    || !Number.isSafeInteger(value.order)
    || value.order <= 0
  ) {
    return false
  }

  return value.hostId === null
    ? isPoint(value.center)
    : typeof value.hostId === 'string'
      && value.hostId.length > 0
      && value.center === undefined
}

/**
 * Validates a positive-level route between distinct systems or to a named unresolved exit.
 * @param value Unknown route candidate.
 * @returns True when endpoints and optional name match one supported route shape.
 */
export function isJumpRoute(value: unknown): value is JumpRoute {
  if (
    !isRecord(value)
    || typeof value.id !== 'string'
    || !value.id
    || !hasValidEncounterTables(value)
    || (value.name !== undefined && (
      typeof value.name !== 'string'
      || !value.name.trim()
      || value.name !== value.name.trim()
      || value.name.length > maxNameLength
    ))
    || !isJumpLevel(value.jumpLevel)
    || typeof value.fromSystemId !== 'string'
    || !value.fromSystemId
    || (value.fromPointId !== null && (typeof value.fromPointId !== 'string' || !value.fromPointId))
    || typeof value.playerShared !== 'boolean'
  ) {
    return false
  }

  if (typeof value.toSystemId === 'string') {
    return !!value.toSystemId
      && value.toSystemId !== value.fromSystemId
      && (value.toPointId === null || (typeof value.toPointId === 'string' && value.toPointId.length > 0))
      && value.unresolvedExit === undefined
  }

  return value.toSystemId === null
    && value.toPointId === null
    && typeof value.unresolvedExit === 'string'
    && !!value.unresolvedExit.trim()
    && value.unresolvedExit === value.unresolvedExit.trim()
    && value.unresolvedExit.length <= maxNameLength
}

/** Checks that a jump level is a positive safe integer. */
export function isJumpLevel(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isSafeInteger(value)
    && value > 0
}

/**
 * Validates saved built-in and custom values against the current definitions and option lists.
 * Applicability controls visibility only: an assigned value remains valid while its field is out of scope.
 * @param object Object whose stored field values are checked.
 * @param settings Current shared field definitions and allowed options.
 * @returns The first validation message, or null when every saved value remains valid.
 */
export function objectFieldValidationError(object: CatalogueObject, settings: ObjectFieldSettings): string | null {
  if (typeof object.playerText !== 'string') {
    return 'Player-facing text must be text.'
  }
  if (!Array.isArray(object.playerFieldMasks)
    || object.playerFieldMasks.some(mask => typeof mask !== 'string' || mask.length === 0)
    || new Set(object.playerFieldMasks).size !== object.playerFieldMasks.length) {
    return 'Choose valid player Field masks.'
  }
  const validMaskIds = new Set([
    'native:atmosphere',
    'native:port-class',
    ...settings.customFields.map(field => field.id),
  ])
  if (object.playerFieldMasks.some(mask => !validMaskIds.has(mask))) {
    return 'Choose valid player Field masks.'
  }

  if (object.atmosphere !== undefined) {
    if (
      object.family !== 'CelestialBody'
      || (object.subtype !== 'planet' && object.subtype !== 'moon')
    ) {
      return 'Atmosphere is only available for planets and moons.'
    }
    if (!settings.atmosphereOptions.includes(object.atmosphere)) {
      return 'Choose an available Atmosphere option.'
    }
  }

  if (object.portClass !== undefined) {
    if (object.family !== 'Installation') {
      return 'Port class is only available for Installation objects.'
    }
    if (!settings.portClassOptions.includes(object.portClass)) {
      return 'Choose an available Port class option.'
    }
  }

  for (const [fieldId, value] of Object.entries(object.customFieldValues ?? {})) {
    const definition = settings.customFields.find(field => field.id === fieldId)
    if (!definition) {
      return 'A custom field value refers to a field that no longer exists.'
    }
    if (
      (definition.type === 'text' && typeof value !== 'string')
      || (definition.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value)))
      || (definition.type === 'boolean' && typeof value !== 'boolean')
      || (definition.type === 'single-select'
        && (typeof value !== 'string' || !definition.options.includes(value)))
    ) {
      return `"${definition.name}" has an invalid value.`
    }
  }

  return null
}
