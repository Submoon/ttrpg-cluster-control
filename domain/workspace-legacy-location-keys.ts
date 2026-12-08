import { isRecord } from './workspace-validation'

/** Removes retired object assignments from a legacy Zone or route branch before current validation. */
export function withoutLegacyLocationKeys(owner: unknown): unknown {
  if (!isRecord(owner) || !Array.isArray(owner.objects)) return owner
  return {
    ...owner,
    objects: owner.objects.map((object: unknown) => {
      if (!isRecord(object)) return object
      const current = { ...object }
      delete current.locationKey
      delete current.legacyLocationKey
      return current
    }),
  }
}
