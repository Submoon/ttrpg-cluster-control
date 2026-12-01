import { projectComparablePlayerCluster } from './player-projection'
import { comparePlayerProjections } from './player-projection-comparison'
import { proposePreparedDiscovery } from './workspace-discoveries'
import type { LocalWorkspace, PreparedDiscovery } from './workspace-model'

export function reviewPreparedDiscovery(workspace: LocalWorkspace, discovery: PreparedDiscovery) {
  const proposal = proposePreparedDiscovery(workspace, discovery)
  const proposed = projectComparablePlayerCluster(proposal.workspace)
  return {
    document: proposed.document,
    differences: comparePlayerProjections(projectComparablePlayerCluster(workspace), proposed),
    canApply: proposal.valid.length > 0,
    unavailable: proposal.unavailable,
  }
}
