import { onScopeDispose, shallowRef, watch } from 'vue'
import type { LocalWorkspace } from '../domain/workspace'
import type { ContinuousMapRouteGeometry } from '../utils/continuous-map-route-geometry'
import {
  captureMapCopy, prepareMapPaste, readMapCopyText, writeMapCopyText,
  type MapCopySelection, type MapPasteDestination, type MapPasteProposal,
} from '../utils/workspace-map-copy'
import type { WorkspaceMutationAction, WorkspaceMutationExecutor } from './editor-workflows/workspace-mutations'

interface MapClipboardOptions {
  workspace(): LocalWorkspace | null
  mapKey(): string | null
  routeGeometry(): ReadonlyMap<string, ContinuousMapRouteGeometry> | undefined
  pasteBlockReason(): string | null
  mutations: WorkspaceMutationExecutor
  reportError(message: string): void
}

/** Owns the system clipboard attempt and its exact, revision-bound review until publication. */
export function useMapClipboard(options: MapClipboardOptions) {
  const review = shallowRef<MapPasteProposal | null>(null)
  let pending: { proposal: MapPasteProposal; current(): boolean } | null = null
  let attempt = 0

  function invalidate(): void {
    attempt += 1
    pending = null
    review.value = null
  }

  watch([options.workspace, options.mapKey], invalidate, { flush: 'sync' })
  onScopeDispose(invalidate)

  function report(error: unknown): void {
    options.reportError(error instanceof Error ? error.message : String(error))
  }

  function copy(selection: MapCopySelection, event?: ClipboardEvent): void {
    const workspace = options.workspace()
    if (!workspace) return
    try {
      const text = writeMapCopyText(captureMapCopy(workspace, selection, options.routeGeometry()))
      if (event) {
        if (!event.clipboardData) return
        event.clipboardData.setData('text/plain', text)
        event.preventDefault()
      } else {
        void navigator.clipboard.writeText(text).catch(() => {
          if (options.workspace() === workspace) options.reportError('Clipboard access was denied. Focus the map and use your Copy shortcut.')
        })
      }
    } catch (error) {
      report(error)
    }
  }

  async function paste(destination: MapPasteDestination, event?: ClipboardEvent): Promise<void> {
    const workspace = options.workspace()
    if (!workspace || review.value) return
    const epoch = ++attempt
    const mapKey = options.mapKey()
    const current = () => epoch === attempt && options.workspace() === workspace && options.mapKey() === mapKey
    try {
      let text: string
      if (event) {
        if (!event.clipboardData) return
        const input = event.clipboardData.getData('text/plain')
        event.preventDefault()
        text = input
      } else {
        try {
          text = await navigator.clipboard.readText()
        } catch {
          throw new Error('Clipboard access was denied. Focus the map and use your Paste shortcut.')
        }
      }
      if (!current()) return
      checkPasteContext()
      const proposal = prepareMapPaste(workspace, readMapCopyText(text), destination)
      const request = { proposal, current }
      if (proposal.detached.length || proposal.keyChanges.length || proposal.fieldChanges.length) {
        pending = request
        review.value = proposal
        return
      }
      await apply(request)
    } catch (error) {
      if (current()) report(error)
    }
  }

  function checkPasteContext(): void {
    const block = options.pasteBlockReason()
    if (block) throw new Error(block)
  }

  async function apply(request: NonNullable<typeof pending>): Promise<void> {
    if (!request.current()) return
    checkPasteContext()
    const { workspace } = request.proposal
    const result = await options.mutations.execute({ action: pasteAction(request.proposal), prepare: () => workspace, isCurrent: request.current })
    if (result.status === 'applied') void result.durable.catch(() => undefined)
    else if (result.status === 'rejected' && request.current()) report(result.message)
  }

  function pasteAction({ target, workspace }: MapPasteProposal): WorkspaceMutationAction {
    if (target.kind === 'annotations') return {
      kind: 'paste', label: target.annotationIds.length === 1 ? 'Paste annotation' : `Paste ${target.annotationIds.length} annotations`,
      target: { kind: 'annotation', id: target.annotationIds[0]! },
      parent: target.systemId === null ? { kind: 'cluster', id: workspace.cluster.id } : { kind: 'system', id: target.systemId },
    }
    const first = target.objectIds[0]!
    return target.kind === 'zone'
      ? { kind: 'paste', label: `Paste Zone ${target.name}`, target: { kind: 'system', id: target.id } }
      : {
          kind: 'paste', label: target.objectIds.length === 1 ? `Paste ${target.name}` : `Paste ${target.objectIds.length} objects`,
          target: target.kind === 'route' ? { kind: 'route-object', id: first, routeId: target.id }
            : { kind: 'object', id: first, systemId: target.id },
          parent: { kind: target.kind === 'route' ? 'route' : 'system', id: target.id },
        }
  }

  async function confirm(): Promise<void> {
    const request = pending
    if (!request) return
    pending = null
    review.value = null
    try {
      await apply(request)
    } catch (error) {
      if (request.current()) report(error)
    }
  }

  return { copy, paste, review, confirm, cancel: invalidate }
}
