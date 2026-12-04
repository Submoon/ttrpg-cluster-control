/**
 * Validates and prepares an independent copy, remapping map IDs and merging compatible reusable field definitions.
 */
import { customFieldApplicabilityTargetKey, nativePlayerFieldIds } from './workspace-model'
import { annotationKindName, cloneAnnotationGeometry } from './map-annotations'
import type {
  CustomFieldApplicabilityTarget,
  CustomFieldDefinition,
  JumpClusterExport,
  JumpRoute,
  JsonImportSummary,
  LocalWorkspace,
  ObjectFieldSettings,
  Orbit,
  Point,
  PreparedJsonImport,
  StarSystem,
  StarSystemExport,
  SystemObject,
} from './workspace-model'
import { routeContentsFor } from './workspace-route-objects'
import { initialClusterSystemPosition } from './workspace-cluster'
import {
  clusterObjects,
  nextLocationKey,
  objectLocationKeyPrefix,
  validLocationKeyAssignments,
} from './workspace-location-keys'
import {
  hasCurrentOrbitLayout,
  isLocalWorkspace,
  isStarSystem,
  migrateLegacyWorkspaceRouteShape,
  remapLegacyReservedCustomFieldIds,
  restoreLocalWorkspace,
  withDefaultJumpLevels,
  withoutLegacyObjectApplicabilityTargets,
} from './workspace-schema'
import { minimumOrbitRadius, normalizeOrbitRadii, normalizeOrbitRotations, orbitRadiiMeetMinimum } from './workspace-orbits'
import { isObjectFieldSettings, isPoint, isRecord, objectFieldValidationError } from './workspace-validation'

const invalidMapMessage = 'Choose a valid version 1 through 10 Jump Cluster or version 1 through 6 Zone JSON export.'

type ImportableMap =
  | JumpClusterExport
  | (Omit<StarSystemExport, 'version'> & { version: 1 | 2 | 3 | 4 | 5 | 6 })

/**
 * Validates a migrated Cluster or version 1 through 6 standalone-system export.
 * @param value Unknown parsed JSON value.
 * @returns True only when the export and every saved map-specific value satisfy current domain rules.
 */
function isImportedMap(value: unknown): value is ImportableMap {
  if (!isRecord(value)) return false
  const settings = value.objectFieldSettings
  const layout = value.layout
  if (
    value.format !== 'ttrpg-cluster-control-map'
    || (value.version !== 1 && value.version !== 2 && value.version !== 3 && value.version !== 4 && value.version !== 5 && value.version !== 6 && value.version !== 10)
    || !isObjectFieldSettings(settings)
    || !isRecord(layout)
    || layout.version !== 1
  ) {
    return false
  }

  if (value.type === 'cluster') {
    if (value.version !== 10) return false
    const cluster = value.cluster
    if (!isRecord(cluster)) return false

    const candidate = {
      version: 10,
      id: clusterValidationId(cluster, settings),
      cluster,
      objectFieldSettings: settings,
      layout: {
        systemPositions: layout.systemPositions,
        unresolvedExitPositions: layout.unresolvedExitPositions,
        systemFrames: layout.systemFrames,
        orbitRadii: layout.orbitRadii,
        orbitEllipseRadii: layout.orbitEllipseRadii,
        orbitRotations: layout.orbitRotations,
        objectAngles: layout.objectAngles,
      },
    }
    if (!isLocalWorkspace(candidate)) return false

    const systemIds = new Set(candidate.cluster.systems.map(system => system.id))
    return Object.keys(candidate.layout.systemPositions).every(systemId => systemIds.has(systemId))
      && Object.keys(candidate.layout.systemFrames ?? {}).every(systemId => systemIds.has(systemId))
  }

  const system = value.system
  if (value.type !== 'system' || value.version === 10 || Object.hasOwn(value, 'routeContents') || layout.systemFrames !== undefined || !isStarSystem(system)) return false
  const entityIds = new Set([
    system.id,
    ...system.objects.map(object => object.id),
    ...system.orbits.map(orbit => orbit.id),
    ...settings.customFields.map(field => field.id),
  ])
  for (const annotation of system.annotations) {
    if (entityIds.has(annotation.id)) return false
    entityIds.add(annotation.id)
  }
  if (system.objects.some(object => Object.hasOwn(object, 'legacyZonePlacement'))) return false
  if (!validLocationKeyAssignments(system.objects)
    || (value.version < 5 && system.objects.some(object => Object.hasOwn(object, 'legacyLocationKey')))) return false
  if (!isRecord(layout.orbitRadii) || !isRecord(layout.objectAngles)
    || (value.version >= 5 && !hasCurrentOrbitLayout(layout))) return false

  const orbitIds = new Set(system.orbits.map(orbit => orbit.id))
  const orbitRadii = normalizeOrbitRadii(layout.orbitRadii, layout.orbitEllipseRadii ?? {})
  if (!orbitRadii) return false
  const orbitRotations = normalizeOrbitRotations(layout.orbitRotations ?? {})
  if (!orbitRotations) return false
  const orbitalObjectIds = new Set(system.objects
    .filter(object => object.placement.kind === 'orbit')
    .map(object => object.id))
  return Object.entries(orbitRadii).every(([orbitId, radii]) => {
    const orbit = system.orbits.find(candidate => candidate.id === orbitId)
    return orbitIds.has(orbitId)
      && orbit !== undefined
      && orbitRadiiMeetMinimum(radii, minimumOrbitRadius(system, orbit))
  })
    && Object.keys(orbitRotations).every(orbitId => orbitIds.has(orbitId))
    && Object.values(layout.objectAngles).every(angle => typeof angle === 'number' && Number.isFinite(angle))
    && Object.keys(layout.objectAngles).every(objectId => orbitalObjectIds.has(objectId))
    && system.objects.every(object =>
      objectFieldValidationError(object, settings) === null,
    )
}

function clusterValidationId(cluster: Record<string, unknown>, settings: ObjectFieldSettings): string {
  const validationIds = new Set<string>()
  if (typeof cluster.id === 'string') validationIds.add(cluster.id)
  const systems: unknown[] = Array.isArray(cluster.systems) ? cluster.systems : []
  const branches = [
    ...systems,
    ...(isRecord(cluster.routeContents) ? Object.values(cluster.routeContents) : []),
  ]
  for (const system of branches) {
    if (isRecord(system) && typeof system.id === 'string') validationIds.add(system.id)
    if (isRecord(system) && Array.isArray(system.objects)) {
      for (const object of system.objects) {
        if (isRecord(object) && typeof object.id === 'string') validationIds.add(object.id)
      }
    }
    if (isRecord(system) && Array.isArray(system.orbits)) {
      for (const orbit of system.orbits) {
        if (isRecord(orbit) && typeof orbit.id === 'string') validationIds.add(orbit.id)
      }
    }
  }
  for (const route of Array.isArray(cluster.routes) ? cluster.routes : []) {
    if (isRecord(route) && typeof route.id === 'string') validationIds.add(route.id)
  }
  for (const owner of [cluster, ...systems]) {
    if (!isRecord(owner) || !Array.isArray(owner.annotations)) continue
    for (const annotation of owner.annotations) {
      if (isRecord(annotation) && typeof annotation.id === 'string') validationIds.add(annotation.id)
    }
  }
  for (const field of settings.customFields) validationIds.add(field.id)
  let validationId = crypto.randomUUID()
  while (validationIds.has(validationId)) validationId = crypto.randomUUID()
  return validationId
}

/**
 * Applies the agreed pre-v4 private sharing defaults and earlier publication migrations before validation.
 * Version 2 system publication/title and version 3 object publication remain strict.
 */
function normalizeLegacyMap(value: unknown): unknown {
  if (!isRecord(value) || (value.version !== 1 && value.version !== 2 && value.version !== 3)) return value
  const isVersionOne = value.version === 1
  const requiresHiddenObjects = value.version === 1 || value.version === 2
  const normalizeSystem = (system: unknown): unknown => isRecord(system)
    ? {
        ...system,
        ...(isVersionOne ? { publication: 'hidden' } : {}),
        objects: Array.isArray(system.objects)
          ? system.objects.map(object => isRecord(object)
            ? {
                ...object,
                ...(requiresHiddenObjects ? { publication: 'hidden' } : {}),
                playerText: '',
                playerFieldMasks: [],
              }
            : object)
          : system.objects,
      }
    : system
  const settings = value.objectFieldSettings
  const objectFieldSettings = isRecord(settings)
    ? {
        ...settings,
        nativePlayerSharing: { atmosphere: false, portClass: false },
        customFields: Array.isArray(settings.customFields)
          ? settings.customFields.map(field => isRecord(field) ? { ...field, playerShared: false } : field)
          : settings.customFields,
      }
    : settings
  const withPrivateSharingDefaults = {
    ...value,
    objectFieldSettings,
  }

  if (value.type === 'cluster' && isRecord(value.cluster)) {
    const cluster = value.cluster
    return {
      ...withPrivateSharingDefaults,
      cluster: {
        ...cluster,
        ...(isVersionOne ? { playerTitle: 'Player Jump Cluster' } : {}),
        systems: Array.isArray(cluster.systems)
          ? cluster.systems.map(normalizeSystem)
          : cluster.systems,
        routes: Array.isArray(cluster.routes)
          ? cluster.routes.map(route => isRecord(route) ? { ...route, playerShared: false } : route)
          : cluster.routes,
      },
    }
  }

  if (value.type === 'system' && isRecord(value.system)) {
    return {
      ...withPrivateSharingDefaults,
      system: normalizeSystem(value.system),
    }
  }

  return value
}

function prepareImportedMap(value: unknown): unknown {
  const sourceVersion = isRecord(value) ? value.version : undefined
  let normalized = normalizeLegacyMap(value)
  if (sourceVersion === 1) {
    normalized = withDefaultJumpLevels(withoutLegacyObjectApplicabilityTargets(normalized))
  }
  if (isRecord(normalized)
    && normalized.type === 'cluster'
    && (sourceVersion === 1 || sourceVersion === 2 || sourceVersion === 3 || sourceVersion === 4)) {
    normalized = migrateLegacyWorkspaceRouteShape(normalized)
    if (!normalized) return null
  }

  if (sourceVersion === 1 || sourceVersion === 2 || sourceVersion === 3) {
    if (isRecord(normalized) && normalized.type === 'cluster') {
      normalized = remapLegacyReservedCustomFieldIds(normalized, 'cluster-export')
    } else if (isRecord(normalized) && normalized.type === 'system') {
      normalized = remapLegacyReservedCustomFieldIds(normalized, 'system-export')
    }
  }
  if (!isRecord(normalized)) return normalized
  if (normalized.type === 'system'
    && (sourceVersion === 1 || sourceVersion === 2 || sourceVersion === 3 || sourceVersion === 4 || sourceVersion === 5)
    && isRecord(normalized.system)) {
    return { ...normalized, system: { ...normalized.system, annotations: [] } }
  }
  if (normalized.type !== 'cluster'
    || (normalized.version !== 5 && normalized.version !== 6
      && normalized.version !== 7 && normalized.version !== 8 && normalized.version !== 9)) return normalized
  const layout = normalized.layout
  const cluster = normalized.cluster
  const settings = normalized.objectFieldSettings
  if (!isRecord(layout) || !isRecord(cluster) || !isObjectFieldSettings(settings)) return null
  if (normalized.version !== 5 && !hasCurrentOrbitLayout(layout)) return null
  const orbitRadii = normalizeOrbitRadii(layout.orbitRadii ?? {}, layout.orbitEllipseRadii ?? {})
  const orbitRotations = normalizeOrbitRotations(layout.orbitRotations ?? {})
  if (!orbitRadii || !orbitRotations) return null
  const legacyLayout: Record<string, unknown> = { ...layout, orbitRadii, orbitRotations, objectAngles: layout.objectAngles ?? {} }
  delete legacyLayout.orbitEllipseRadii
  const restored = restoreLocalWorkspace({
    ...normalized,
    id: clusterValidationId(cluster, settings),
    layout: legacyLayout,
  })
  if (!restored) return null
  return { ...normalized, version: restored.version, cluster: restored.cluster, layout: legacyLayout }
}

/**
 * Indexes all existing workspace, map-entity, and custom-field IDs for collision reporting and ID allocation.
 * @param workspace Current workspace.
 * @returns Existing entity IDs mapped to human-readable descriptions.
 */
function workspaceEntityNames(workspace: LocalWorkspace): Map<string, string> {
  const entities = new Map<string, string>([
    [workspace.id, 'Local workspace'],
    [workspace.cluster.id, `Jump Cluster "${workspace.cluster.name}"`],
  ])
  for (const annotation of workspace.cluster.annotations) {
    entities.set(annotation.id, 'Map annotation')
  }
  for (const system of workspace.cluster.systems) {
    entities.set(system.id, `Zone "${system.name}"`)
    for (const annotation of system.annotations) {
      entities.set(annotation.id, `Map annotation in "${system.name}"`)
    }
    for (const object of system.objects) {
      entities.set(object.id, `${object.subtype} "${object.name}" in "${system.name}"`)
    }
    for (const orbit of system.orbits) {
      entities.set(orbit.id, `Orbit ${orbit.order} in "${system.name}"`)
    }
  }
  for (const route of workspace.cluster.routes) {
    entities.set(route.id, `Jump Route (Level ${route.jumpLevel})`)
    const contents = routeContentsFor(workspace.cluster, route.id)
    for (const object of contents?.objects ?? []) entities.set(object.id, `${object.subtype} "${object.name}" on Jump Route ${route.jumpLevel}`)
    for (const orbit of contents?.orbits ?? []) entities.set(orbit.id, `Orbit on Jump Route ${route.jumpLevel}`)
  }
  for (const field of workspace.objectFieldSettings.customFields) {
    entities.set(field.id, `Custom field "${field.name}"`)
  }
  return entities
}

/**
 * Checks whether same-name definitions can share one ID without changing their value contract.
 * @param left Existing reusable field.
 * @param right Imported reusable field.
 * @returns True for the same type and, for single-select fields, the same ordered option list.
 */
function sameFieldDefinition(
  left: CustomFieldDefinition,
  right: CustomFieldDefinition,
): boolean {
  return left.type === right.type
    && left.playerShared === right.playerShared
    && (left.type !== 'single-select'
      || (right.type === 'single-select'
        && left.options.length === right.options.length
        && left.options.every((option, index) => option === right.options[index])))
}

function sameCustomFieldApplicability(
  left: CustomFieldDefinition['applicability'],
  right: CustomFieldDefinition['applicability'],
): boolean {
  const keys = (targets: CustomFieldDefinition['applicability']) =>
    targets?.map(customFieldApplicabilityTargetKey).sort() ?? null
  return JSON.stringify(keys(left)) === JSON.stringify(keys(right))
}

/**
 * Unions explicit scope targets by their canonical category/subtype key, preserving first-seen order.
 * @param first Existing definition's explicit targets.
 * @param second Imported definition's explicit targets.
 * @returns Deduplicated targets; global/undefined scope is handled by the caller.
 */
function unionCustomFieldApplicability(
  first: CustomFieldApplicabilityTarget[],
  second: CustomFieldApplicabilityTarget[],
): CustomFieldApplicabilityTarget[] {
  const targets = new Map(first.map(target => [customFieldApplicabilityTargetKey(target), target]))
  for (const target of second) targets.set(customFieldApplicabilityTargetKey(target), target)
  return [...targets.values()]
}

/**
 * Rewrites a validated system's entity and field references through preallocated import-ID maps.
 * @param system Validated source system.
 * @param ids New IDs for system, object, Orbit, and host/placement references.
 * @param fieldIds New or reused IDs for custom-field definitions.
 * @param replacementKeys Reviewed changes to copied objects' keys.
 * @returns A detached system copy whose internal references target the imported copy.
 */
function remapImportedSystem(
  system: StarSystem,
  ids: Map<string, string>,
  fieldIds: Map<string, string>,
  replacementKeys: ReadonlyMap<string, string>,
): StarSystem {
  return {
    ...system,
    id: ids.get(system.id)!,
    ...(system.encounterTable && { encounterTable: system.encounterTable.map(entry => ({ ...entry })) }),
    annotations: system.annotations.map(annotation => ({
      ...annotation,
      id: ids.get(annotation.id)!,
      geometry: cloneAnnotationGeometry(annotation.geometry),
    })),
    objects: system.objects.map(object => {
      const copy: SystemObject = {
        ...object,
        id: ids.get(object.id)!,
        ...(object.encounterTable && { encounterTable: object.encounterTable.map(entry => ({ ...entry })) }),
        locationKey: replacementKeys.get(object.id) ?? object.locationKey,
        placement: object.placement.kind === 'orbit'
          ? { kind: 'orbit', orbitId: ids.get(object.placement.orbitId)! }
          : object.placement,
        ...(object.jumpStationId
          ? { jumpStationId: ids.get(object.jumpStationId)! }
          : {}),
        ...(object.customFieldValues
          ? {
              customFieldValues: Object.fromEntries(
                Object.entries(object.customFieldValues)
                  .map(([fieldId, value]) => [fieldIds.get(fieldId)!, value]),
              ),
            }
          : {}),
        playerFieldMasks: object.playerFieldMasks.map(fieldId =>
          fieldId === nativePlayerFieldIds.atmosphere || fieldId === nativePlayerFieldIds.portClass
            ? fieldId
            : fieldIds.get(fieldId)!,
        ),
      }
      delete copy.legacyLocationKey
      if (object.legacyZonePlacement) {
        const retained = object.legacyZonePlacement
        copy.legacyZonePlacement = {
          ...retained,
          systemId: ids.get(retained.systemId)!,
          orbitId: retained.orbitId === null ? null : ids.get(retained.orbitId)!,
        }
      }
      return copy
    }),
    orbits: system.orbits.map((orbit): Orbit => orbit.hostId === null
      ? { ...orbit, id: ids.get(orbit.id)! }
      : { ...orbit, id: ids.get(orbit.id)!, hostId: ids.get(orbit.hostId)! }),
  }
}

/**
 * Admits a complete portable Jump Cluster backup and restores it as a new browser-local workspace.
 * Unlike `prepareJsonImport`, this preserves the source map identity and does not merge with a destination.
 * @param value Parsed portable JSON value.
 * @returns Validated complete workspace with a fresh local identity.
 * @throws If the value is not a supported complete Jump Cluster export.
 */
export function restoreJumpClusterBackup(value: unknown): LocalWorkspace {
  const map = prepareImportedMap(value)
  if (!isImportedMap(map) || map.type !== 'cluster') {
    throw new Error('Choose a valid version 1 through 10 Jump Cluster JSON backup.')
  }

  const entityIds = new Set<string>([
    map.cluster.id,
    ...map.cluster.annotations.map(annotation => annotation.id),
    ...map.cluster.systems.flatMap(system => [
      system.id,
      ...system.objects.map(object => object.id),
      ...system.orbits.map(orbit => orbit.id),
      ...system.annotations.map(annotation => annotation.id),
    ]),
    ...map.cluster.routes.map(route => route.id),
    ...Object.values(map.cluster.routeContents).flatMap(contents => [
      ...contents.objects.map(object => object.id),
      ...contents.orbits.map(orbit => orbit.id),
    ]),
    ...map.objectFieldSettings.customFields.map(field => field.id),
  ])
  let localId = crypto.randomUUID()
  while (entityIds.has(localId)) localId = crypto.randomUUID()

  const workspace: LocalWorkspace = {
    version: 10,
    id: localId,
    cluster: map.cluster,
    objectFieldSettings: map.objectFieldSettings,
    layout: {
      systemPositions: map.layout.systemPositions,
      unresolvedExitPositions: map.layout.unresolvedExitPositions ?? {},
      ...(map.layout.systemFrames !== undefined ? { systemFrames: map.layout.systemFrames } : {}),
      orbitRadii: normalizeOrbitRadii(map.layout.orbitRadii ?? {}, map.layout.orbitEllipseRadii ?? {}) ?? {},
      orbitRotations: normalizeOrbitRotations(map.layout.orbitRotations ?? {}) ?? {},
      objectAngles: map.layout.objectAngles ?? {},
    },
  }
  if (!isLocalWorkspace(workspace)) {
    throw new Error('The selected file is not a valid complete Jump Cluster JSON backup.')
  }

  return workspace
}

/**
 * Validates an export and prepares its independent copy and preview without persistence or confirmation.
 * All map-entity IDs are allocated before their references are remapped; compatible field definitions may be reused.
 * Explicit applicability scopes are unioned, while an undefined/global scope dominates the union.
 * @param workspace Current workspace into which the copy would be added.
 * @param value Parsed JSON candidate.
 * @param standaloneAnchor Optional Cluster position for an imported standalone system.
 * @param nativeFieldScope Clipboard copies compare only native Fields they carry and reuse equivalent destination choices.
 * @returns Proposed next workspace, IDs of added systems, and an informational collision/match summary.
 * @throws If the export is invalid, same-name custom fields conflict, or the proposed workspace fails validation.
 */
export function prepareJsonImport(
  workspace: LocalWorkspace,
  value: unknown,
  standaloneAnchor?: Point,
  nativeFieldScope: 'all' | 'copied-values' = 'all',
): PreparedJsonImport {
  const map = prepareImportedMap(value)
  if (!isImportedMap(map)) {
    throw new Error(invalidMapMessage)
  }

  if (map.type === 'cluster' && Object.keys(map.cluster.routeContents).length > 0) {
    throw new Error('Open this complete Jump Cluster as a backup to retain its Route Objects.')
  }
  if (map.type === 'cluster' && map.cluster.annotations.length > 0) {
    throw new Error('Open this complete Jump Cluster as a backup to retain its map annotations.')
  }

  const sourceSystems = map.type === 'cluster' ? map.cluster.systems : [map.system]
  const sourceRoutes = map.type === 'cluster' ? map.cluster.routes : []
  const sourceSettings = map.objectFieldSettings
  for (const field of ['atmosphere', 'portClass'] as const) {
    if (nativeFieldScope === 'copied-values' && !sourceSystems.some(system => system.objects.some(object =>
      object[field] !== undefined || object.playerFieldMasks.includes(nativePlayerFieldIds[field])))) continue
    if (workspace.objectFieldSettings.nativePlayerSharing[field] !== sourceSettings.nativePlayerSharing[field]) {
      const label = field === 'atmosphere' ? 'Atmosphere' : 'Port class'
      throw new Error(`Native Field "${label}" has a conflicting player-sharing setting. Align the workspaces before importing.`)
    }
  }
  const existingNames = workspaceEntityNames(workspace)
  const sourceEntities = [
    ...sourceSystems.flatMap(system => [
      { id: system.id, entity: 'Zone', name: system.name },
      ...system.annotations.map(annotation => ({
        id: annotation.id,
        entity: 'Map annotation',
        name: annotation.label || annotationKindName(annotation.geometry.kind),
      })),
      ...system.objects.map(object => ({ id: object.id, entity: object.subtype, name: object.name })),
      ...system.orbits.map(orbit => ({ id: orbit.id, entity: 'Orbit', name: `Orbit ${orbit.order}` })),
    ]),
    ...sourceRoutes.map(route => ({ id: route.id, entity: 'Jump Route', name: `Jump Level ${route.jumpLevel}` })),
    ...sourceSettings.customFields.map(field => ({ id: field.id, entity: 'Custom field', name: field.name })),
  ]
  const idCollisions = sourceEntities.flatMap(entity => {
    const existingEntity = existingNames.get(entity.id)
    return existingEntity
      ? [{ entity: entity.entity, name: `${entity.name} (matches ${existingEntity})`, id: entity.id }]
      : []
  })
  const possibleMatches: JsonImportSummary['possibleMatches'] = []
  for (const sourceSystem of sourceSystems) {
    const existingSystems = workspace.cluster.systems.filter(system =>
      system.name.toLowerCase() === sourceSystem.name.toLowerCase(),
    )
    for (const existingSystem of existingSystems) {
      possibleMatches.push({
        entity: 'Zone',
        name: sourceSystem.name,
        existingSystem: existingSystem.name,
        reason: 'same name',
      })
      for (const sourceObject of sourceSystem.objects) {
        const matchingObjects = existingSystem.objects.filter(object =>
          object.name.toLowerCase() === sourceObject.name.toLowerCase()
          || object.locationKey.toLowerCase() === sourceObject.locationKey.toLowerCase(),
        )
        for (const existingObject of matchingObjects) {
          const sameName = existingObject.name.toLowerCase() === sourceObject.name.toLowerCase()
          const sameKey = existingObject.locationKey.toLowerCase() === sourceObject.locationKey.toLowerCase()
          possibleMatches.push({
            entity: `${sourceObject.subtype} "${sourceObject.name}"`,
            name: existingObject.name,
            existingSystem: existingSystem.name,
            reason: sameName && sameKey
              ? `same name and location key (${existingObject.locationKey})`
              : sameName
                ? 'same name'
                : `same location key (${existingObject.locationKey})`,
          })
        }
      }
    }
  }

  const locationKeyReplacements: JsonImportSummary['locationKeyReplacements'] = []
  const usedKeys = new Set(clusterObjects(workspace.cluster).map(object => object.locationKey))
  // Reserve source keys before allocating replacements so an earlier conflict cannot take a later free key.
  const reservedKeys = new Set([...usedKeys, ...sourceSystems.flatMap(system => system.objects.map(object => object.locationKey))])
  const replacementKeys = new Map<string, string>()
  for (const system of sourceSystems) {
    for (const object of system.objects) {
      const key = object.locationKey
      if (!usedKeys.has(key)) {
        usedKeys.add(key)
        continue
      }
      const replacementKey = nextLocationKey(objectLocationKeyPrefix(object), reservedKeys)
      reservedKeys.add(replacementKey)
      replacementKeys.set(object.id, replacementKey)
      locationKeyReplacements.push({ name: object.name, system: system.name, originalKey: key, replacementKey })
    }
  }

  const summary: JsonImportSummary = {
    type: map.type,
    systems: sourceSystems.length,
    objects: sourceSystems.reduce((count, system) => count + system.objects.length, 0),
    orbits: sourceSystems.reduce((count, system) => count + system.orbits.length, 0),
    routes: sourceRoutes.length,
    customFields: sourceSettings.customFields.length,
    idCollisions,
    locationKeyReplacements,
    possibleMatches,
  }

  const usedIds = new Set([...existingNames.keys(), ...sourceEntities.map(entity => entity.id)])
  const allocateId = (): string => {
    let id = crypto.randomUUID()
    while (usedIds.has(id)) id = crypto.randomUUID()
    usedIds.add(id)
    return id
  }
  const ids = new Map<string, string>()
  for (const system of sourceSystems) {
    ids.set(system.id, allocateId())
    for (const annotation of system.annotations) ids.set(annotation.id, allocateId())
    for (const object of system.objects) ids.set(object.id, allocateId())
    for (const orbit of system.orbits) ids.set(orbit.id, allocateId())
  }
  for (const route of sourceRoutes) ids.set(route.id, allocateId())

  const customFields = [...workspace.objectFieldSettings.customFields]
  const fieldIds = new Map<string, string>()
  for (const sourceField of sourceSettings.customFields) {
    const sameName = customFields.find(field =>
      field.name.toLowerCase() === sourceField.name.toLowerCase(),
    )
    const applicability = sourceField.applicability
    if (sameName) {
      if (!sameFieldDefinition(sameName, sourceField)) {
        if (sameName.playerShared !== sourceField.playerShared) {
          throw new Error(`Custom field "${sourceField.name}" has a conflicting player-sharing setting. Align the workspaces before importing.`)
        }
        throw new Error(`Custom field "${sourceField.name}" conflicts with an existing field definition.`)
      }
      if (sameName.playerShared && !sameCustomFieldApplicability(sameName.applicability, sourceField.applicability)) {
        throw new Error(`Shared custom field "${sourceField.name}" has conflicting applicability. Align the workspaces before importing.`)
      }
      fieldIds.set(sourceField.id, sameName.id)
      if (!sameName.playerShared && sameName.applicability !== undefined) {
        customFields[customFields.indexOf(sameName)] = applicability === undefined
          ? { ...sameName, applicability: undefined }
          : {
              ...sameName,
              applicability: unionCustomFieldApplicability(sameName.applicability, applicability),
            }
      }
      continue
    }

    const id = allocateId()
    fieldIds.set(sourceField.id, id)
    customFields.push({ ...sourceField, id })
  }

  const importedSystems = sourceSystems.map(system => {
    const copy = remapImportedSystem(system, ids, fieldIds, replacementKeys)
    if (nativeFieldScope === 'copied-values') {
      copy.objects = copy.objects.map(object => ({
        ...object,
        ...(object.atmosphere !== undefined && {
          atmosphere: retainedFieldChoice(workspace.objectFieldSettings.atmosphereOptions, object.atmosphere),
        }),
        ...(object.portClass !== undefined && {
          portClass: retainedFieldChoice(workspace.objectFieldSettings.portClassOptions, object.portClass),
        }),
      }))
    }
    return copy
  })
  const importedRoutes: JumpRoute[] = sourceRoutes.map((route): JumpRoute =>
    route.toSystemId === null
      ? {
          id: ids.get(route.id)!,
          ...(route.name !== undefined ? { name: route.name } : {}),
          ...(route.encounterTable && { encounterTable: route.encounterTable.map(entry => ({ ...entry })) }),
          jumpLevel: route.jumpLevel,
          fromSystemId: ids.get(route.fromSystemId)!,
          fromPointId: route.fromPointId === null ? null : ids.get(route.fromPointId)!,
          toSystemId: null,
          toPointId: null,
          unresolvedExit: route.unresolvedExit,
          playerShared: route.playerShared,
        }
      : {
          id: ids.get(route.id)!,
          ...(route.name !== undefined ? { name: route.name } : {}),
          ...(route.encounterTable && { encounterTable: route.encounterTable.map(entry => ({ ...entry })) }),
          jumpLevel: route.jumpLevel,
          fromSystemId: ids.get(route.fromSystemId)!,
          fromPointId: route.fromPointId === null ? null : ids.get(route.fromPointId)!,
          toSystemId: ids.get(route.toSystemId)!,
          toPointId: route.toPointId === null ? null : ids.get(route.toPointId)!,
          playerShared: route.playerShared,
        },
  )
  const layout = {
    systemPositions: { ...workspace.layout.systemPositions },
    unresolvedExitPositions: { ...(workspace.layout.unresolvedExitPositions ?? {}) },
    ...(workspace.layout.systemFrames !== undefined || (map.type === 'cluster' && map.layout.systemFrames !== undefined)
      ? { systemFrames: { ...workspace.layout.systemFrames } }
      : {}),
    orbitRadii: { ...workspace.layout.orbitRadii },
    orbitRotations: { ...workspace.layout.orbitRotations },
    objectAngles: { ...workspace.layout.objectAngles },
  }
  const addedSystemIds = importedSystems.map(system => system.id)
  if (map.type === 'cluster') {
    for (const [sourceId, position] of Object.entries(map.layout.systemPositions)) {
      layout.systemPositions[ids.get(sourceId)!] = position
    }
    for (const [sourceId, position] of Object.entries(map.layout.unresolvedExitPositions ?? {})) {
      layout.unresolvedExitPositions[ids.get(sourceId)!] = position
    }
    for (const [sourceId, insets] of Object.entries(map.layout.systemFrames ?? {})) {
      layout.systemFrames![ids.get(sourceId)!] = insets
    }
  } else {
    const addedSystemId = addedSystemIds[0]
    if (!addedSystemId) {
      throw new Error('The imported Zone is missing.')
    }
    const anchor = standaloneAnchor ?? initialClusterSystemPosition(workspace.cluster.systems.length)
    if (!isPoint(anchor)) throw new Error('Choose a finite Cluster position for the imported Zone.')
    layout.systemPositions[addedSystemId] = { x: anchor.x, y: anchor.y }
  }
  const importedOrbitRadii = normalizeOrbitRadii(
    map.layout.orbitRadii,
    map.layout.orbitEllipseRadii ?? {},
  )
  if (!importedOrbitRadii) {
    throw new Error(invalidMapMessage)
  }
  for (const [sourceId, radii] of Object.entries(importedOrbitRadii)) {
    layout.orbitRadii[ids.get(sourceId)!] = radii
  }
  const importedOrbitRotations = normalizeOrbitRotations(map.layout.orbitRotations ?? {})
  if (!importedOrbitRotations) {
    throw new Error(invalidMapMessage)
  }
  for (const [sourceId, rotation] of Object.entries(importedOrbitRotations)) {
    layout.orbitRotations[ids.get(sourceId)!] = rotation
  }
  for (const [sourceId, angle] of Object.entries(map.layout.objectAngles)) {
    layout.objectAngles[ids.get(sourceId)!] = angle
  }

  const nextWorkspace: LocalWorkspace = {
    ...workspace,
    cluster: {
      ...workspace.cluster,
      systems: [...workspace.cluster.systems, ...importedSystems],
      routes: [...workspace.cluster.routes, ...importedRoutes],
    },
    layout,
    objectFieldSettings: {
      atmosphereOptions: mergeFieldOptions(
        workspace.objectFieldSettings.atmosphereOptions,
        sourceSettings.atmosphereOptions,
      ),
      portClassOptions: mergeFieldOptions(
        workspace.objectFieldSettings.portClassOptions,
        sourceSettings.portClassOptions,
      ),
      nativePlayerSharing: workspace.objectFieldSettings.nativePlayerSharing,
      customFields,
    },
  }
  if (!isLocalWorkspace(nextWorkspace)) {
    throw new Error('The imported map could not be safely added to this workspace.')
  }

  return { workspace: nextWorkspace, addedSystemIds, summary }
}

/**
 * Captures the user-visible and settings effects of a prepared import without signing generated copy IDs.
 * @param workspace Current workspace used to prepare the candidate.
 * @param value Immutable parsed source JSON.
 * @param prepared Candidate produced by `prepareJsonImport` from these inputs.
 * @returns A stable review signature and existing object-field IDs changed by this import.
 */
export function jsonImportReviewEffects(
  workspace: LocalWorkspace,
  value: unknown,
  prepared: PreparedJsonImport,
): { signature: string; existingFieldIds: string[] } {
  const map = prepareImportedMap(value)
  if (!isImportedMap(map)) {
    throw new Error(invalidMapMessage)
  }

  const fieldState = (field: CustomFieldDefinition, includeId: boolean): object => ({
    ...(includeId ? { id: field.id } : {}),
    name: field.name,
    type: field.type,
    ...(field.type === 'single-select' ? { options: [...field.options] } : {}),
    applicability: field.applicability === undefined
      ? null
      : field.applicability.map(target => ({ ...target })),
  })
  const customFieldEffects = map.objectFieldSettings.customFields.map(sourceField => {
    const existingField = workspace.objectFieldSettings.customFields.find(field =>
      field.name.toLowerCase() === sourceField.name.toLowerCase(),
    )
    if (!existingField) {
      return {
        source: fieldState(sourceField, false),
        before: null,
        after: fieldState(sourceField, false),
      }
    }

    const nextField = prepared.workspace.objectFieldSettings.customFields.find(field =>
      field.id === existingField.id,
    )
    return {
      source: fieldState(sourceField, false),
      before: fieldState(existingField, true),
      after: nextField ? fieldState(nextField, true) : null,
    }
  })
  const existingFieldIds = customFieldEffects.flatMap((effect, index) => {
    const sourceField = map.objectFieldSettings.customFields[index]
    if (!sourceField) return []
    const existingField = workspace.objectFieldSettings.customFields.find(field =>
      field.name.toLowerCase() === sourceField.name.toLowerCase(),
    )
    if (!existingField) return []
    return JSON.stringify(effect.before) === JSON.stringify(effect.after)
      ? []
      : [existingField.id]
  })
  if (JSON.stringify(workspace.objectFieldSettings.atmosphereOptions)
    !== JSON.stringify(prepared.workspace.objectFieldSettings.atmosphereOptions)) {
    existingFieldIds.push('native:atmosphere')
  }
  if (JSON.stringify(workspace.objectFieldSettings.portClassOptions)
    !== JSON.stringify(prepared.workspace.objectFieldSettings.portClassOptions)) {
    existingFieldIds.push('native:port-class')
  }

  const signature = JSON.stringify({
    source: JSON.stringify(value),
    summary: prepared.summary,
    settings: {
      atmosphereOptions: {
        before: workspace.objectFieldSettings.atmosphereOptions,
        after: prepared.workspace.objectFieldSettings.atmosphereOptions,
      },
      portClassOptions: {
        before: workspace.objectFieldSettings.portClassOptions,
        after: prepared.workspace.objectFieldSettings.portClassOptions,
      },
      customFields: customFieldEffects,
    },
    addedSystemPositions: prepared.addedSystemIds.map(systemId =>
      prepared.workspace.layout.systemPositions[systemId] ?? null,
    ),
  })
  return { signature, existingFieldIds }
}

/**
 * Merges built-in option lists by case-insensitive value while preserving existing order and spelling.
 * @param existing Current options, kept first.
 * @param incoming Imported options to append when new.
 * @returns Combined list without case-insensitive duplicates.
 */
function mergeFieldOptions(existing: string[], incoming: string[]): string[] {
  const merged = [...existing]
  const existingOptions = new Set(existing.map(option => option.toLowerCase()))
  for (const option of incoming) {
    if (!existingOptions.has(option.toLowerCase())) {
      merged.push(option)
      existingOptions.add(option.toLowerCase())
    }
  }
  return merged
}

/** Use the spelling kept by the case-insensitive options merge when validating copied values. */
function retainedFieldChoice(options: readonly string[], value: string): string {
  const folded = value.toLowerCase()
  return options.find(option => option.toLowerCase() === folded) ?? value
}
