import { projectComparablePlayerCluster } from './player-projection'
import { comparePlayerProjections } from './player-projection-comparison'
import { proposePreparedDiscovery } from './workspace-discoveries'
import type { LocalWorkspace, PreparedDiscovery } from './workspace-model'

export function reviewPreparedDiscovery(workspace: LocalWorkspace, discovery: PreparedDiscovery) {
  const proposal = proposePreparedDiscovery(workspace, discovery)
  const proposed = projectComparablePlayerCluster(proposal.workspace)
  const reference = workspace.cluster.lastGeneratedPlayer
  return {
    document: proposed.document,
    differences: comparePlayerProjections(projectComparablePlayerCluster(workspace), proposed),
    sinceLastLink: reference ? comparePlayerProjections(reference, proposed) : null,
    canApply: proposal.valid.length > 0,
    unavailable: proposal.unavailable,
  }
}
