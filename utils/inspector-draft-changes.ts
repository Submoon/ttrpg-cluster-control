import type { ObjectDraft, OrbitDraft } from '../composables/editor-workflows/types'

function differentValues(left: object, right: object): number {
  const a = new Map<string, unknown>(Object.entries(left))
  const b = new Map<string, unknown>(Object.entries(right))
  return [...new Set([...a.keys(), ...b.keys()])].filter(key => a.get(key) !== b.get(key)).length
}

/** Each custom value and each privacy checkbox is a separate editable field. */
export function inspectorDraftChangeCount(draft: ObjectDraft | OrbitDraft, initial: ObjectDraft | OrbitDraft): number {
  if ('customFieldValues' in draft && 'customFieldValues' in initial) {
    const { customFieldValues, playerFieldMasks, ...fields } = draft
    const { customFieldValues: savedValues, playerFieldMasks: savedMasks, ...savedFields } = initial
    const current = new Set(playerFieldMasks)
    const saved = new Set(savedMasks)
    const changedMasks = [...new Set([...current, ...saved])].filter(id => current.has(id) !== saved.has(id)).length
    return differentValues(fields, savedFields) + differentValues(customFieldValues, savedValues) + changedMasks
  }
  return differentValues(draft, initial)
}
