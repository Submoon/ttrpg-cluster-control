/**
 * Creates and validates catalogue objects, including field values, location keys, Station links, and Orbit placement.
 */
import { catalogueTypes } from './workspace-model'
import type {
  CatalogueSubtype,
  CataloguePlacement,
  CatalogueObject,
  ObjectFieldSettings,
  ObjectPlacement,
  StarSystem,
  SystemObject,
  SystemObjectChanges,
} from './workspace-model'
import { canPlaceObjectInOrbit } from './workspace-orbits'
import { isPublicationMode, objectFieldValidationError, validName, validText } from './workspace-validation'
import { isMarkerColor } from './marker-color'
import { locationKeyConflict, nextLocationKey } from './workspace-location-keys'

/**
 * Chooses the next slot on the 20-point initial placement grid for a system-level object.
 * The grid cycles; crowded maps rely on later manual placement rather than unbounded generation.
 * @param system System whose current system-level objects determine the next grid index.
 * @returns Normalized schematic coordinates, without clamping to the initial scene.
 */
export function initialSystemPlacement(system: StarSystem): Extract<ObjectPlacement, { kind: 'system' }> {
  const index = system.objects.filter(object => object.placement.kind === 'system').length
  // ponytail: initial positions cycle a 20-point grid; manual X/Y editing handles denser maps.
  return {
    kind: 'system',
    x: 0.1 + (index % 5) * 0.2,
    y: 0.1 + (Math.floor(index / 5) % 4) * 0.24,
  }
}

/**
 * Creates a catalogue object with a unique Location key and initial placement.
 * @param system System used for the name count and optional Orbit validation.
 * @param subtype Existing catalogue subtype to create.
 * @param orbitId Optional Orbit that must accept this object without creating a host cycle.
 * @param keyOwners Objects sharing the Location key namespace.
 * @returns New object data with generated identity and empty description.
 * @throws If the subtype is unsupported or a supplied Orbit does not exist or would create a host cycle.
 */
export function createSystemObject(
  system: StarSystem,
  subtype: CatalogueSubtype,
  orbitId?: string,
  keyOwners: readonly CatalogueObject[] = system.objects,
): SystemObject {
  const placement: ObjectPlacement = orbitId === undefined
    ? initialSystemPlacement(system)
    : { kind: 'orbit', orbitId }
  const object = createCatalogueObject(system.objects, subtype, placement, keyOwners)
  if (placement.kind === 'orbit' && !canPlaceObjectInOrbit(system, object.id, placement.orbitId)) {
    throw new Error('Choose a valid Orbit for this object.')
  }
  return object
}

/** Creates shared authored catalogue data for the supplied owning branch and placement. */
export function createCatalogueObject<P extends CataloguePlacement>(
  objects: readonly CatalogueObject[],
  subtype: CatalogueSubtype,
  placement: P,
  keyOwners: readonly CatalogueObject[],
): SystemObject<P> {
  const catalogueType = catalogueTypes.find(type => type.value === subtype)
  if (!catalogueType) {
    throw new Error(`Unsupported catalogue type "${subtype}".`)
  }

  let count = objects.filter(object => object.subtype === subtype).length + 1
  let name = `New ${catalogueType.label.toLowerCase()} ${count}`
  while (objects.some(object => object.name === name)) {
    count += 1
    name = `New ${catalogueType.label.toLowerCase()} ${count}`
  }
  return {
    id: crypto.randomUUID(),
    publication: 'known-type',
    family: catalogueType.family,
    subtype,
    locationKey: nextLocationKey(catalogueType.keyPrefix, new Set(keyOwners.map(object => object.locationKey))),
    name,
    description: '',
    playerText: '',
    playerFieldMasks: [],
    placement,
  }
}

/**
 * Applies a partial object edit and validates Location keys, fields, station links, and placement.
 * Custom-field values are validated even when their definitions are currently inapplicable.
 * @param system System containing the object.
 * @param objectId ID of the object to edit.
 * @param changes Fields to replace; omitted properties retain their existing values.
 * @param objectFieldSettings Current definitions and allowed values used for validation.
 * @param keyOwners Objects sharing the Location key namespace.
 * @returns A new system with only the selected object replaced.
 * @throws If the object is missing or any proposed value or placement violates domain rules.
 */
export function updateSystemObject(
  system: StarSystem,
  objectId: string,
  changes: SystemObjectChanges,
  objectFieldSettings: ObjectFieldSettings,
  keyOwners: readonly CatalogueObject[] = system.objects,
): StarSystem {
  const object = system.objects.find(candidate => candidate.id === objectId)
  if (!object) {
    throw new Error('The selected map object no longer exists.')
  }
  const updated = updateCatalogueObject(
    system.objects, object, changes, objectFieldSettings, keyOwners,
    changes.placement ?? object.placement,
  )

  if (updated.placement.kind === 'system') {
    if (!Number.isFinite(updated.placement.x) || !Number.isFinite(updated.placement.y)) {
      throw new Error('Schematic X and Y must be finite numbers.')
    }
  } else if (!canPlaceObjectInOrbit(system, objectId, updated.placement.orbitId)) {
    throw new Error('That placement would create a circular Orbit relationship.')
  }

  return {
    ...system,
    objects: system.objects.map(candidate => candidate.id === objectId ? updated : candidate),
  }
}

/** Applies common authored catalogue changes within the object's current relationship branch. */
export function updateCatalogueObject<T extends CatalogueObject>(
  objects: readonly CatalogueObject[],
  object: T,
  changes: Omit<SystemObjectChanges, 'placement'>,
  objectFieldSettings: ObjectFieldSettings,
  keyOwners: readonly CatalogueObject[],
  placement: T['placement'] = object.placement,
): T {
  if (changes.publication !== undefined && !isPublicationMode(changes.publication)) {
    throw new Error('Choose a valid object publication mode.')
  }
  if (changes.isStatic !== undefined && typeof changes.isStatic !== 'boolean') {
    throw new Error('Choose whether the object is static.')
  }
  const { markerColor, ...otherChanges } = changes
  if (markerColor !== undefined && markerColor !== null && !isMarkerColor(markerColor)) {
    throw new Error('Choose a valid marker color in #RRGGBB format.')
  }

  const updated: T = {
    ...object,
    ...otherChanges,
    placement,
    ...(markerColor === undefined || markerColor === null ? {} : { markerColor }),
    locationKey: validText(changes.locationKey ?? object.locationKey, 'Location key'),
    name: validName(changes.name ?? object.name, 'Object name'),
    description: changes.description ?? object.description,
    subtype: validText(changes.subtype ?? object.subtype, 'Object type'),
  }
  if (typeof updated.description !== 'string') {
    throw new Error('Object description must be text.')
  }
  if (markerColor === null) delete updated.markerColor

  const matchesFamily = updated.family === 'Other'
    || catalogueTypes.some(type => type.value === updated.subtype && type.family === updated.family)
  if (!matchesFamily) {
    throw new Error('Choose a valid subtype for this object family.')
  }

  if (updated.family !== 'JumpPoint' && updated.jumpStationId !== undefined) {
    throw new Error('Only a Jump Point can reference a physical Jump Station.')
  }
  const fieldError = objectFieldValidationError(updated, objectFieldSettings)
  if (fieldError) {
    throw new Error(fieldError)
  }
  if (updated.jumpStationId !== undefined && updated.jumpStationId !== null) {
    const station = objects.find(candidate => candidate.id === updated.jumpStationId)
    if (
      updated.family !== 'JumpPoint'
      || !station
      || station.family !== 'Installation'
      || station.subtype !== 'station'
    ) {
      throw new Error('Choose an existing Station installation for this Jump Point.')
    }
  }
  if (
    object.subtype === 'station'
    && updated.subtype !== 'station'
    && objects.some(candidate => candidate.jumpStationId === object.id)
  ) {
    throw new Error('A Station linked to a Jump Point cannot change type.')
  }

  const keyError = locationKeyConflict(keyOwners, updated.locationKey, object.locationKey)
  if (keyError) throw new Error(keyError)
  if (updated.locationKey !== object.locationKey) delete updated.legacyLocationKey

  return updated
}
