import { projectComparablePlayerCluster } from './player-projection'
import { comparePlayerProjections } from './player-projection-comparison'
import { currentDiscoveryChange, proposePreparedDiscovery } from './workspace-discoveries'
import type { LocalWorkspace, PreparedDiscovery } from './workspace-model'

export function reviewPreparedDiscovery(workspace: LocalWorkspace, discovery: PreparedDiscovery) {
  const proposal = proposePreparedDiscovery(workspace, discovery)
  const current = projectComparablePlayerCluster(workspace)
  const proposed = projectComparablePlayerCluster(proposal.workspace)
  const plannedVisibleObjects = new Set(proposal.valid.flatMap(change =>
    change.kind === 'object' && change.publication !== 'hidden' ? [change.id] : []))
  const withheldObjects = proposal.workspace.cluster.systems.flatMap(zone =>
    zone.publication === 'revealed' ? [] : zone.objects.flatMap(object =>
      plannedVisibleObjects.has(object.id) ? [{ id: object.id, objectName: object.name, zoneName: zone.name }] : []))
  const sharedRoutes = new Set(proposal.valid.flatMap(change =>
    change.kind === 'route' && change.playerShared ? [change.id] : []))
  const projectedRoutes = new Set(Object.values(proposed.correspondence.routes))
  const zoneNames = new Map(proposal.workspace.cluster.systems.map(zone => [zone.id, zone.name]))
  const withheldRoutes = proposal.workspace.cluster.routes.flatMap(route => {
    if (!sharedRoutes.has(route.id) || projectedRoutes.has(route.id)) return []
    const origin = zoneNames.get(route.fromSystemId)!
    const destination = route.toSystemId === null ? null : zoneNames.get(route.toSystemId)!
    return [{
      id: route.id,
      routeName: currentDiscoveryChange(proposal.workspace, { kind: 'route', id: route.id })!.targetLabel,
      hiddenZoneNames: destination === null ? [origin] : [origin, destination],
    }]
  })
  const withheldIds = new Set([...withheldObjects, ...withheldRoutes].map(target => target.id))
  const unchangedSettings = proposal.valid.filter(change => {
    if (withheldIds.has(change.id)) return false
    const applied = currentDiscoveryChange(workspace, change)
    if (change.kind === 'route') return applied?.kind === 'route' && applied.playerShared === change.playerShared
    return applied?.kind !== 'route' && applied?.publication === change.publication
  })
  const reference = workspace.cluster.lastGeneratedPlayer
  return {
    document: proposed.document,
    currentDocument: current.document,
    lastLinkDocument: reference?.document ?? null,
    differences: comparePlayerProjections(current, proposed),
    sinceLastLink: reference ? comparePlayerProjections(reference, proposed) : null,
    canApply: proposal.valid.length > 0,
    unavailable: proposal.unavailable,
    withheldObjects,
    withheldRoutes,
    unchangedSettings,
  }
}
