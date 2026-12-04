import type { PlayerClusterDocument } from '../domain/player-projection'

export type PresentationTarget =
  | { kind: 'zone' | 'route'; id: string }
  | { kind: 'zone-object' | 'branch-object'; id: string; objectId: string }

type PresentationMessage =
  | { type: 'ready' | 'waiting' }
  | {
    type: 'display'
    session: number
    document: PlayerClusterDocument
    highlightedRouteId: string | null
    target: PresentationTarget | null
  }

const CHANNEL = 'ttrpg-cluster-control:player-presentation:1'

/** Callers establish the peer from a same-origin window reference before reading messages. */
export function readPresentationMessage(event: MessageEvent<unknown>, peer: Window): Record<string, unknown> | null {
  if (event.origin !== window.location.origin || event.source !== peer || !isRecord(event.data)) return null
  return event.data.channel === CHANNEL ? event.data : null
}

export function sendPresentationMessage(peer: Window, message: PresentationMessage): void {
  peer.postMessage({ ...message, channel: CHANNEL }, window.location.origin)
}

export function readPresentationTarget(value: unknown): PresentationTarget | null {
  if (!isRecord(value) || typeof value.id !== 'string') return null
  const { kind, id } = value
  if (kind === 'zone' || kind === 'route') return { kind, id }
  if ((kind === 'zone-object' || kind === 'branch-object') && typeof value.objectId === 'string') {
    return { kind, id, objectId: value.objectId }
  }
  return null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
