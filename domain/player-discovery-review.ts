import { projectComparablePlayerCluster } from './player-projection'
import { comparePlayerProjections } from './player-projection-comparison'
import { proposePreparedDiscovery } from './workspace-discoveries'
import type { LocalWorkspace, PreparedDiscovery } from './workspace-model'

export function reviewPreparedDiscovery(workspace: LocalWorkspace, discovery: PreparedDiscovery) {
  const proposal = proposePreparedDiscovery(workspace, discovery)
  const proposed = projectComparablePlayerCluster(proposal.workspace)
  const plannedVisibleObjects = new Set(proposal.valid.flatMap(change =>
    change.kind === 'object' && change.publication !== 'hidden' ? [change.id] : []))
  const withheldObjects = proposal.workspace.cluster.systems.flatMap(zone =>
    zone.publication === 'revealed' ? [] : zone.objects.flatMap(object =>
      plannedVisibleObjects.has(object.id) ? [{ id: object.id, objectName: object.name, zoneName: zone.name }] : []))
  const reference = workspace.cluster.lastGeneratedPlayer
  return {
    document: proposed.document,
    differences: comparePlayerProjections(projectComparablePlayerCluster(workspace), proposed),
    sinceLastLink: reference ? comparePlayerProjections(reference, proposed) : null,
    canApply: proposal.valid.length > 0,
    unavailable: proposal.unavailable,
    withheldObjects,
  }
}
