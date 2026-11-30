import type { MapAnnotation } from './map-annotations'
import type { LocalWorkspace } from './workspace-model'

export type AnnotationOwner = { kind: 'cluster' } | { kind: 'system'; id: string }

export function annotationOwner(workspace: LocalWorkspace, annotationId: string): AnnotationOwner | null {
  if (workspace.cluster.annotations.some(annotation => annotation.id === annotationId)) return { kind: 'cluster' }
  const system = workspace.cluster.systems.find(candidate => candidate.annotations.some(annotation => annotation.id === annotationId))
  return system ? { kind: 'system', id: system.id } : null
}

export function updateOwnerAnnotations(
  workspace: LocalWorkspace,
  owner: AnnotationOwner,
  update: (annotations: readonly MapAnnotation[]) => MapAnnotation[],
): LocalWorkspace {
  const { cluster } = workspace
  if (owner.kind === 'cluster') {
    return { ...workspace, cluster: { ...cluster, annotations: update(cluster.annotations) } }
  }
  const system = cluster.systems.find(candidate => candidate.id === owner.id)
  if (!system) throw new Error('The annotation’s Zone no longer exists.')
  const updated = { ...system, annotations: update(system.annotations) }
  return {
    ...workspace,
    cluster: { ...cluster, systems: cluster.systems.map(candidate => candidate.id === owner.id ? updated : candidate) },
  }
}
