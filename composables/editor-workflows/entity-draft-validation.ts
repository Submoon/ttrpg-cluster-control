import { fitZoneObjectWorkspace } from '../../utils/zone-object-branch'
/** Pure object-draft parsing and validation, separate from session identity and async guards. */
import {
  canPlaceObjectInOrbit,
  initialSystemPlacement,
  isMarkerColor,
  isPublicationMode,
  nativePlayerFieldIds,
  updateWorkspaceObject,
  type CustomFieldDefinition,
  type CatalogueObject,
  type RouteContents,
  type RouteObject,
  updateWorkspaceRouteObject,
  type LocalWorkspace,
  type StarSystem,
  type SystemObject,
  type SystemObjectChanges,
} from '../../domain/workspace'
import { clusterObjects, locationKeyConflict } from '../../domain/workspace-location-keys'
import type { ObjectDraft } from './types'

interface ParsedObjectDraft {
  changes: SystemObjectChanges
  errors: Record<string, string>
}

function customValueForDraft(
  value: string,
  definition: CustomFieldDefinition,
): { value: string | number | boolean } | { error: string } | null {
  if (value === '') return null
  if (definition.type === 'number') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? { value: parsed } : { error: `${definition.name} must be a finite number.` }
  }
  if (definition.type === 'boolean') {
    if (value === 'true') return { value: true }
    if (value === 'false') return { value: false }
    return { error: `Choose Yes, No, or Not recorded for ${definition.name}.` }
  }
  if (definition.type === 'single-select' && !definition.options.includes(value)) {
    return { error: `Choose an available ${definition.name} option.` }
  }
  return { value }
}

export function parseFiniteInput(value: string, label: string, errors: Record<string, string>, key: string): number | null {
  if (!value.trim()) {
    errors[key] = `${label} is required.`
    return null
  }
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) {
    errors[key] = `${label} must be a finite number.`
    return null
  }
  return parsed
}

function parseOrbitPlacement(placement: string): string | null {
  return placement.startsWith('orbit:') && placement.length > 'orbit:'.length
    ? placement.slice('orbit:'.length)
    : null
}

function isPhysicalStation(object: CatalogueObject): boolean {
  return object.family === 'Installation' && object.subtype === 'station'
}

function sameStringSet(first: readonly string[], second: readonly string[]): boolean {
  if (first.length !== second.length) return false
  const secondValues = new Set(second)
  return first.every(value => secondValues.has(value))
}

/**
 * Parses a draft against the current workspace and applies a validated result through the shared placement operation.
 * Session ownership, dependency checks and stale-context handling remain with the editing controller.
 */
function parseObjectDraft(
  workspace: LocalWorkspace,
  branch: StarSystem | RouteContents,
  object: CatalogueObject,
  initial: ObjectDraft,
  draft: ObjectDraft,
): ParsedObjectDraft {
  const errors: Record<string, string> = {}
  const changes: SystemObjectChanges = {}
  const locationKey = draft.locationKey.trim()
  const name = draft.name.trim()
  const subtype = draft.subtype.trim()
  const keyConflict = locationKeyConflict(clusterObjects(workspace.cluster), locationKey, object.locationKey)
  if (!locationKey) errors.locationKey = 'Location key is required.'
  else if (keyConflict) errors.locationKey = keyConflict
  else if (locationKey !== initial.locationKey) changes.locationKey = locationKey
  if (!name) errors.name = 'Object name is required.'
  else if (name.length > 80) errors.name = 'Object name must be 80 characters or fewer.'
  else if (name !== initial.name) changes.name = name
  if (!subtype) errors.subtype = 'Object type is required.'
  else if (object.family !== 'Other' && subtype !== object.subtype) {
    errors.subtype = 'This catalogue type cannot be changed.'
  }
  else if (subtype !== initial.subtype) changes.subtype = subtype
  if (draft.description !== initial.description) changes.description = draft.description
  if (draft.playerText !== initial.playerText) changes.playerText = draft.playerText
  const allowedPlayerMaskIds = new Set([
    nativePlayerFieldIds.atmosphere,
    nativePlayerFieldIds.portClass,
    ...workspace.objectFieldSettings.customFields.map(field => field.id),
  ])
  const playerFieldMaskSet = new Set(draft.playerFieldMasks)
  if (playerFieldMaskSet.size !== draft.playerFieldMasks.length) {
    errors.playerFieldMasks = 'Choose each Field mask only once.'
  } else if (draft.playerFieldMasks.some(fieldId => !allowedPlayerMaskIds.has(fieldId))) {
    errors.playerFieldMasks = 'Choose a supported Field to hide from players.'
  } else if (!sameStringSet(initial.playerFieldMasks, draft.playerFieldMasks)) {
    changes.playerFieldMasks = [...draft.playerFieldMasks]
  }
  if (!isPublicationMode(draft.publication)) {
    errors.publication = 'Choose a supported publication mode.'
  } else if (draft.publication !== initial.publication) {
    changes.publication = draft.publication
  }
  if (draft.markerColor !== null && !isMarkerColor(draft.markerColor)) {
    errors.markerColor = 'Choose a six-digit hexadecimal marker color.'
  } else if (draft.markerColor !== initial.markerColor) {
    changes.markerColor = draft.markerColor
  }
  if (draft.isStatic !== initial.isStatic) changes.isStatic = draft.isStatic
  if ('id' in branch) {
    if (draft.placement === 'system') {
      if (draft.placement !== initial.placement) changes.placement = initialSystemPlacement(branch)
    } else {
      const orbitId = parseOrbitPlacement(draft.placement)
      if (!orbitId) {
        errors.placement = 'Choose a valid map placement.'
      } else if (!canPlaceObjectInOrbit(branch, object.id, orbitId)) {
        errors.placement = 'Choose an Orbit that does not create a circular relationship.'
      } else if (draft.placement !== initial.placement) {
        changes.placement = { kind: 'orbit', orbitId }
      }
    }
  } else if (draft.placement !== initial.placement) {
    errors.placement = 'Route object placement cannot be edited here.'
  }

  const jumpStationId = draft.jumpStationId
  if (jumpStationId && !branch.objects.some(candidate => candidate.id === jumpStationId && isPhysicalStation(candidate))) {
    errors.jumpStationId = 'Choose an existing Physical Station.'
  } else if (jumpStationId !== initial.jumpStationId) {
    changes.jumpStationId = jumpStationId || null
  }

  const settings = workspace.objectFieldSettings
  if (draft.atmosphere !== initial.atmosphere) {
    if (draft.atmosphere && !settings.atmosphereOptions.includes(draft.atmosphere)) {
      errors['native:atmosphere'] = 'Choose an available Atmosphere option.'
    } else if (draft.atmosphere && (object.family !== 'CelestialBody' || (subtype !== 'planet' && subtype !== 'moon'))) {
      errors['native:atmosphere'] = 'Atmosphere is only available for planets and moons.'
    } else {
      changes.atmosphere = draft.atmosphere || undefined
    }
  }
  if (draft.portClass !== initial.portClass) {
    if (draft.portClass && !settings.portClassOptions.includes(draft.portClass)) {
      errors['native:portClass'] = 'Choose an available Port class option.'
    } else if (draft.portClass && object.family !== 'Installation') {
      errors['native:portClass'] = 'Port class is only available for Physical Stations and other installations.'
    } else {
      changes.portClass = draft.portClass || undefined
    }
  }

  const customFieldValues = { ...(object.customFieldValues ?? {}) }
  let customFieldValuesChanged = false
  const definitionIds = new Set([
    ...Object.keys(initial.customFieldValues),
    ...Object.keys(draft.customFieldValues),
  ])
  for (const fieldId of definitionIds) {
    const currentValue = draft.customFieldValues[fieldId] ?? ''
    const originalValue = initial.customFieldValues[fieldId] ?? ''
    if (currentValue === originalValue) continue
    const definition = settings.customFields.find(field => field.id === fieldId)
    if (!definition) {
      errors[`custom:${fieldId}`] = 'This custom field definition is no longer available.'
      continue
    }
    const parsed = customValueForDraft(currentValue, definition)
    if (parsed && 'error' in parsed) {
      errors[`custom:${fieldId}`] = parsed.error
      continue
    }
    customFieldValuesChanged = true
    if (parsed === null) delete customFieldValues[fieldId]
    else customFieldValues[fieldId] = parsed.value
  }
  if (customFieldValuesChanged) changes.customFieldValues = customFieldValues

  return { changes, errors }
}

/**
 * Applies a complete object draft only when every field passes validation. Apply uses this result as one
 * indivisible editor operation, while the Warden preview uses the same parsed changes field by field.
 */
export function validateObjectDraft(
  workspace: LocalWorkspace,
  system: StarSystem,
  object: SystemObject,
  initial: ObjectDraft,
  draft: ObjectDraft,
): { workspace: LocalWorkspace | null; errors: Record<string, string> } {
  const parsed = parseObjectDraft(workspace, system, object, initial, draft)
  if (Object.keys(parsed.errors).length) return { workspace: null, errors: parsed.errors }
  try {
    const candidate = updateWorkspaceObject(workspace, system.id, object.id, parsed.changes)
    return {
      workspace: parsed.changes.placement
        ? fitZoneObjectWorkspace(workspace, candidate, system.id, object.id)
        : candidate,
      errors: parsed.errors,
    }
  } catch (error) {
    return {
      workspace: null,
      errors: { ...parsed.errors, form: error instanceof Error ? error.message : String(error) },
    }
  }
}

/**
 * Projects the valid, independent values from an object edit. Each accepted group still passes through the
 * shared workspace operation, so its placement, Field applicability, and relationship rules remain in force.
 */
export function projectObjectDraft(
  workspace: LocalWorkspace,
  system: StarSystem,
  object: SystemObject,
  initial: ObjectDraft,
  draft: ObjectDraft,
): LocalWorkspace | null {
  const { changes } = parseObjectDraft(workspace, system, object, initial, draft)
  let projected = workspace
  const apply = (candidate: SystemObjectChanges): boolean => {
    try {
      const next = updateWorkspaceObject(projected, system.id, object.id, candidate)
      projected = candidate.placement ? fitZoneObjectWorkspace(projected, next, system.id, object.id) : next
      return true
    } catch {
      return false
    }
  }
  const applyField = (key: keyof SystemObjectChanges): void => {
    if (!Object.prototype.hasOwnProperty.call(changes, key)) return
    const value = changes[key]
    apply({ [key]: value } as SystemObjectChanges)
  }

  applyField('locationKey')
  applyField('name')
  applyField('description')
  applyField('playerText')
  applyField('playerFieldMasks')
  applyField('publication')
  applyField('markerColor')
  applyField('isStatic')
  applyField('placement')
  applyField('jumpStationId')

  const currentCustomValues = () => projected.cluster.systems
    .find(candidate => candidate.id === system.id)?.objects.find(candidate => candidate.id === object.id)?.customFieldValues
  const customValueIds = new Set([
    ...Object.keys(initial.customFieldValues),
    ...Object.keys(draft.customFieldValues),
  ])
  for (const fieldId of customValueIds) {
    if ((draft.customFieldValues[fieldId] ?? '') === (initial.customFieldValues[fieldId] ?? '')) continue
    const values = changes.customFieldValues
    if (!values) continue
    const nextValues = { ...(currentCustomValues() ?? {}) }
    if (Object.prototype.hasOwnProperty.call(values, fieldId)) nextValues[fieldId] = values[fieldId]!
    else delete nextValues[fieldId]
    apply({ customFieldValues: nextValues })
  }

  applyField('atmosphere')
  applyField('portClass')
  applyField('subtype')

  if (projected === workspace) return null
  const projectedObject = projected.cluster.systems.find(candidate => candidate.id === system.id)
    ?.objects.find(candidate => candidate.id === object.id)
  return projectedObject && JSON.stringify(projectedObject) !== JSON.stringify(object) ? projected : null
}

/** Prepares a catalogue edit and any explicitly edited root percentage. */
export function validateRouteObjectDraft(
  workspace: LocalWorkspace,
  routeId: string,
  branch: RouteContents,
  object: RouteObject,
  initial: ObjectDraft,
  draft: ObjectDraft,
): { workspace: LocalWorkspace | null; errors: Record<string, string> } {
  const parsed = parseObjectDraft(workspace, branch, object, initial, draft)
  let position: { progression?: number } = {}
  if (object.placement.kind === 'route' && draft.routePercentage !== initial.routePercentage) {
    const text = draft.routePercentage?.trim() ?? ''
    const percentage = Number(text)
    if (!/^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:e[+-]?[0-9]+)?$/i.test(text)
      || !Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
      parsed.errors.routePercentage = 'Enter a route position between 0% and 100%.'
    } else {
      position = { progression: percentage / 100 }
    }
  }
  if (Object.keys(parsed.errors).length) return { workspace: null, errors: parsed.errors }
  try {
    return {
      workspace: updateWorkspaceRouteObject(workspace, routeId, object.id, { ...parsed.changes, ...position }),
      errors: {},
    }
  } catch (error) {
    return { workspace: null, errors: { form: error instanceof Error ? error.message : String(error) } }
  }
}
