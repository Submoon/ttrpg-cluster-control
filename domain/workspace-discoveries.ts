import type { LocalWorkspace, PreparedDiscovery, PreparedDiscoveryChange } from './workspace-model'
import { isArrayOf, isPublicationMode, isRecord, maxNameLength } from './workspace-validation'

function isPreparedDiscoveryChange(value: unknown): value is PreparedDiscoveryChange {
  return isRecord(value)
    && value.kind === 'zone'
    && typeof value.id === 'string'
    && !!value.id
    && isPublicationMode(value.publication)
    && (value.targetLabel === undefined || isDiscoveryName(value.targetLabel))
}

function isDiscoveryName(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim() && value === value.trim() && value.length <= maxNameLength
}

function isPreparedDiscovery(value: unknown): value is PreparedDiscovery {
  return isRecord(value)
    && typeof value.id === 'string'
    && !!value.id
    && isDiscoveryName(value.name)
    && isArrayOf(value.changes, isPreparedDiscoveryChange)
    && new Set(value.changes.map(change => change.id)).size === value.changes.length
}

/** Missing targets remain valid saved preparation so the Warden can resolve them during review. */
export function isPreparedDiscoveries(value: unknown): value is PreparedDiscovery[] {
  return isArrayOf(value, isPreparedDiscovery)
    && new Set(value.map(discovery => discovery.id)).size === value.length
}

/** Resolves planned Zone targets against the current map and produces an immutable proposal. */
export function proposePreparedDiscovery(workspace: LocalWorkspace, discovery: PreparedDiscovery) {
  const zoneIds = new Set(workspace.cluster.systems.map(zone => zone.id))
  const valid = discovery.changes.filter(change => zoneIds.has(change.id))
  const unavailable = discovery.changes.filter(change => !zoneIds.has(change.id))
  const publicationByZone = new Map(valid.map(change => [change.id, change.publication]))
  const systems = workspace.cluster.systems.map(zone => {
    const publication = publicationByZone.get(zone.id)
    return publication === undefined || publication === zone.publication ? zone : { ...zone, publication }
  })
  return { workspace: { ...workspace, cluster: { ...workspace.cluster, systems } }, valid, unavailable }
}
