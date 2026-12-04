import type { EncounterEntry, LocalWorkspace } from './workspace-model'
import { encounterRangeError } from './encounter-ranges'
import { mapCatalogueObjects, routeContentsFor } from './workspace-route-objects'
import { resolveCatalogueObjectHistoryTarget } from './workspace-transfer'
import { validName } from './workspace-validation'

export type EncounterTarget = { kind: 'system' | 'route' | 'object'; id: string }

export function resolveEncounterOwner(workspace: LocalWorkspace, target: EncounterTarget) {
  const { cluster } = workspace
  if (target.kind === 'system') {
    const owner = cluster.systems.find(system => system.id === target.id)
    return owner ? { owner, target: { kind: 'system' as const, id: target.id } } : null
  }
  if (target.kind === 'route') {
    const owner = cluster.routes.find(route => route.id === target.id)
    return owner ? { owner, target: { kind: 'route' as const, id: target.id } } : null
  }
  const location = resolveCatalogueObjectHistoryTarget(workspace, target.id)
  if (!location) return null
  const objects = location.kind === 'route-object'
    ? routeContentsFor(cluster, location.routeId)?.objects
    : cluster.systems.find(system => system.id === location.systemId)?.objects
  const owner = objects?.find(object => object.id === target.id)
  return owner ? { owner, target: location } : null
}

/** Updates one existing owner. Passing undefined removes its optional table. */
export function replaceEncounterTable(
  workspace: LocalWorkspace,
  target: EncounterTarget,
  entries: readonly EncounterEntry[] | undefined,
): LocalWorkspace {
  const resolved = resolveEncounterOwner(workspace, target)
  if (!resolved) throw new Error('The encounter table’s map element is no longer available.')
  const table = entries?.map(({ title, notes, rangeStart, rangeEnd }, index) => ({
    title: validName(title, `Entry ${index + 1} title`),
    notes,
    rangeStart,
    rangeEnd,
  }))
  const rangeError = table && encounterRangeError(table)
  if (rangeError) throw new Error(rangeError)
  if (JSON.stringify(resolved.owner.encounterTable) === JSON.stringify(table)) return workspace

  function updateOwner<T extends { id: string; encounterTable?: EncounterEntry[] }>(owner: T): T {
    if (owner.id !== target.id) return owner
    const next = { ...owner }
    if (table === undefined) delete next.encounterTable
    else next.encounterTable = table
    return next
  }

  const { cluster } = workspace
  if (target.kind === 'system') return { ...workspace, cluster: { ...cluster, systems: cluster.systems.map(updateOwner) } }
  if (target.kind === 'route') return { ...workspace, cluster: { ...cluster, routes: cluster.routes.map(updateOwner) } }
  return { ...workspace, cluster: mapCatalogueObjects(cluster, updateOwner) }
}
