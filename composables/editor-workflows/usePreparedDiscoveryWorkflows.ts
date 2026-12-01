import { computed, onScopeDispose, ref, type Ref } from 'vue'
import { reviewPreparedDiscovery } from '../../domain/player-discovery-review'
import { currentDiscoveryChange, proposePreparedDiscovery } from '../../domain/workspace-discoveries'
import type { LocalWorkspace, PreparedDiscovery, PreparedDiscoveryChange } from '../../domain/workspace-model'
import { maxNameLength, validName } from '../../domain/workspace-validation'
import type { useEditorTransitions } from './useEditorTransitions'
import type { WorkspaceMutationAction, WorkspaceMutationExecutor, WorkspaceMutationResult } from './workspace-mutations'

type DiscoveryDestination = { id: string } | { name: string }

function rejected(
  reason: Extract<WorkspaceMutationResult, { status: 'rejected' }>['reason'],
  message: string,
): WorkspaceMutationResult {
  return { status: 'rejected', reason, message }
}

function updateDiscovery(
  workspace: LocalWorkspace,
  id: string,
  update: (discovery: PreparedDiscovery) => PreparedDiscovery | null,
): LocalWorkspace {
  return withDiscoveries(workspace, workspace.cluster.preparedDiscoveries.flatMap(discovery => {
    const next = discovery.id === id ? update(discovery) : discovery
    return next === null ? [] : [next]
  }))
}

function withDiscoveries(workspace: LocalWorkspace, preparedDiscoveries: PreparedDiscovery[]): LocalWorkspace {
  return { ...workspace, cluster: { ...workspace.cluster, preparedDiscoveries } }
}

/** Manages preparation through the shared draft guard, workspace writer and history timeline. */
export function usePreparedDiscoveryWorkflows({ workspace, mutations, transitions }: {
  workspace: Ref<LocalWorkspace | null>
  mutations: WorkspaceMutationExecutor
  transitions: ReturnType<typeof useEditorTransitions>
}) {
  const discoveries = computed(() => workspace.value?.cluster.preparedDiscoveries ?? [])
  const busy = ref(false)
  let disposed = false
  onScopeDispose(() => { disposed = true })

  async function execute(
    kind: WorkspaceMutationAction['kind'],
    label: string,
    id: string | null,
    prepare: (workspace: LocalWorkspace) => LocalWorkspace,
    stillRequested: () => boolean = () => true,
  ): Promise<WorkspaceMutationResult> {
    if (busy.value) return rejected('busy', 'Finish the current discovery action first.')
    const initial = workspace.value
    if (!initial) return rejected('unavailable', 'Open a Jump Cluster to manage discoveries.')
    const findDiscovery = () => discoveries.value.find(discovery => discovery.id === id)
    if (id !== null && !findDiscovery()) return rejected('stale', 'This discovery is no longer pending.')
    const signature = JSON.stringify(findDiscovery())
    const isCurrent = () => !disposed && stillRequested()
      && workspace.value?.id === initial.id && workspace.value.cluster.id === initial.cluster.id
      && JSON.stringify(findDiscovery()) === signature
    busy.value = true
    try {
      if (!await transitions.resolveTransition({}, isCurrent) || !isCurrent()) {
        return rejected('cancelled', 'The discovery action was cancelled or its context changed.')
      }
      const result = await mutations.execute({
        action: { kind, label, target: { kind: 'cluster', id: initial.cluster.id } },
        isCurrent,
        prepare,
      })
      if (result.status === 'applied') void result.durable.catch(() => undefined)
      return result
    } finally {
      busy.value = false
    }
  }

  function stage(destination: DiscoveryDestination, change: PreparedDiscoveryChange): Promise<WorkspaceMutationResult> {
    const id = 'id' in destination ? destination.id : null
    const name = 'name' in destination ? destination.name : null
    const label = id === null ? 'Prepare discovery' : 'Update prepared discovery'
    return execute(id === null ? 'create' : 'update', label, id, latest => {
      const target = currentDiscoveryChange(latest, change)
      if (!target) throw new Error('The selected target is no longer available.')
      const planned = { ...change, targetLabel: target.targetLabel?.slice(0, maxNameLength).trimEnd() }
      if (name !== null) {
        return withDiscoveries(latest, [...latest.cluster.preparedDiscoveries, {
          id: crypto.randomUUID(),
          name: validName(name, 'Discovery name'),
          changes: [planned],
        }])
      }
      return updateDiscovery(latest, id!, discovery => ({
        ...discovery,
        changes: discovery.changes.some(candidate => candidate.id === planned.id)
          ? discovery.changes.map(candidate => candidate.id === planned.id ? planned : candidate)
          : [...discovery.changes, planned],
      }))
    })
  }

  function rename(id: string, name: string): Promise<WorkspaceMutationResult> {
    return execute('rename', 'Rename prepared discovery', id, latest =>
      updateDiscovery(latest, id, discovery => ({ ...discovery, name: validName(name, 'Discovery name') })))
  }

  function removeChange(id: string, changeId: string): Promise<WorkspaceMutationResult> {
    return execute('update', 'Remove planned visibility change', id, latest =>
      updateDiscovery(latest, id, discovery => ({
        ...discovery,
        changes: discovery.changes.filter(change => change.id !== changeId),
      })))
  }

  function discard(id: string): Promise<WorkspaceMutationResult> {
    return execute('delete', 'Discard prepared discovery', id, latest => updateDiscovery(latest, id, () => null))
  }

  function review(id: string) {
    const latest = workspace.value
    const discovery = latest?.cluster.preparedDiscoveries.find(entry => entry.id === id)
    return latest && discovery ? reviewPreparedDiscovery(latest, discovery) : null
  }

  /** The review provides the confirmation. The writer resolves targets again against its current snapshot. */
  function apply(id: string, stillRequested?: () => boolean): Promise<WorkspaceMutationResult> {
    const name = discoveries.value.find(discovery => discovery.id === id)?.name
    return execute('update', `Apply discovery ${name ?? ''}`, id, latest => {
      const discovery = latest.cluster.preparedDiscoveries.find(candidate => candidate.id === id)
      if (!discovery) throw new Error('This discovery is no longer pending.')
      const proposal = proposePreparedDiscovery(latest, discovery)
      if (proposal.valid.length === 0) throw new Error('This discovery needs an available visibility change before it can be applied.')
      return updateDiscovery(proposal.workspace, id, () => null)
    }, stillRequested)
  }

  return { discoveries, busy, stage, rename, removeChange, discard, review, apply }
}
