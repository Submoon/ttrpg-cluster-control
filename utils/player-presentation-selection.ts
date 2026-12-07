import type { PlayerCorrespondence } from '../domain/player-correspondence'
import type { PlayerClusterDocument } from '../domain/player-projection'
import type { PlayerInspectionTarget } from './player-inspection'

export type PresentationSelection =
  | { kind: 'zone'; id: string; target?: PlayerInspectionTarget }
  | { kind: 'branch'; id: string; target: PlayerInspectionTarget }
  | { kind: 'route'; id: string }

/** Old public addresses that moved or disappeared. Source identities stay in the Warden window. */
export type PresentationSelectionChanges = Record<string, PresentationSelection | null>

function selectionKey(selection: PresentationSelection): string {
  const { kind, id } = selection
  const detail = kind === 'route' ? undefined : selection.target
  return JSON.stringify(detail ? [kind, id, detail.kind, detail.id] : [kind, id])
}

function selectionsBySource(correspondence: PlayerCorrespondence): Map<string, PresentationSelection> {
  const selections = new Map<string, PresentationSelection>()
  for (const [id, sourceId] of Object.entries(correspondence.zones)) {
    selections.set(`zone:${sourceId}`, { kind: 'zone', id })
  }
  for (const [id, sourceId] of Object.entries(correspondence.routes)) {
    selections.set(`route:${sourceId}`, { kind: 'route', id })
  }
  for (const kind of ['zone', 'branch'] as const) {
    const maps = kind === 'zone' ? correspondence.zoneMaps : correspondence.branchMaps
    for (const [id, map] of Object.entries(maps)) {
      for (const [publicId, sourceId] of Object.entries(map.objects)) {
        selections.set(`object:${sourceId}`, { kind, id, target: { kind: 'object', id: publicId } })
      }
      for (const [publicId, sourceId] of Object.entries(map.orbits)) {
        selections.set(`orbit:${sourceId}`, { kind, id, target: { kind: 'orbit', id: publicId } })
      }
    }
  }
  return selections
}

export function presentationSelectionChanges(
  previous: PlayerCorrespondence, next: PlayerCorrespondence,
): PresentationSelectionChanges {
  const changes: PresentationSelectionChanges = {}
  const nextSelections = selectionsBySource(next)
  for (const [source, oldSelection] of selectionsBySource(previous)) {
    const replacement = nextSelections.get(source)
    const key = selectionKey(oldSelection)
    if (!replacement || selectionKey(replacement) !== key) changes[key] = replacement ?? null
  }
  return changes
}

/** Resolve the last selection using only the transition's public addresses and the admitted new document. */
export function continuePresentationSelection(
  previous: PresentationSelection, changes: unknown, document: PlayerClusterDocument,
): PresentationSelection | null {
  const key = selectionKey(previous)
  if (changes !== null && !isRecord(changes)) return null
  const selection = changes && Object.hasOwn(changes, key) ? readSelection(changes[key]) : previous
  if (!selection) return null
  if (selection.kind === 'route') return document.routes.some(route => route.id === selection.id) ? selection : null

  const zone = selection.kind === 'zone' ? document.systems.find(zone => zone.id === selection.id) : null
  const branch = selection.kind === 'branch' ? document.routeBranches.find(branch => branch.id === selection.id) : null
  const catalogue = zone?.disclosure === 'revealed' ? zone.map : branch?.map
  if (!catalogue) return null
  const target = selection.target
  const entities = target?.kind === 'object' ? catalogue.objects : catalogue.orbits
  return !target || entities.some(entity => entity.id === target.id) ? selection : null
}

function readSelection(value: unknown): PresentationSelection | null {
  if (!isRecord(value) || typeof value.id !== 'string') return null
  const { kind, id, target } = value
  if (kind === 'route' || (kind === 'zone' && target === undefined)) return { kind, id }
  if ((kind !== 'zone' && kind !== 'branch') || !isRecord(target) || typeof target.id !== 'string'
    || (target.kind !== 'object' && target.kind !== 'orbit')) return null
  return { kind, id, target: { kind: target.kind, id: target.id } }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
