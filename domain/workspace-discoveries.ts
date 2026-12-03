import { clusterObjects } from './workspace-location-keys'
import type { LocalWorkspace, PreparedDiscovery, PreparedDiscoveryChange, PreparedDiscoveryTarget } from './workspace-model'
import { mapCatalogueObjects } from './workspace-route-objects'
import { isArrayOf, isPublicationMode, isRecord, maxNameLength } from './workspace-validation'

function isPreparedDiscoveryChange(value: unknown): value is PreparedDiscoveryChange {
  return isRecord(value)
    && typeof value.id === 'string'
    && !!value.id
    && (value.targetLabel === undefined || isDiscoveryName(value.targetLabel))
    && (value.kind === 'route' ? typeof value.playerShared === 'boolean'
      : (value.kind === 'zone' || value.kind === 'object') && isPublicationMode(value.publication))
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

/** Reads the current setting and label for a staged target, wherever a catalogue object now lives. */
export function currentDiscoveryChange(workspace: LocalWorkspace, { kind, id }: PreparedDiscoveryTarget): PreparedDiscoveryChange | null {
  const { cluster } = workspace
  if (kind === 'route') {
    const route = cluster.routes.find(candidate => candidate.id === id)
    if (!route) return null
    const zoneName = (zoneId: string) => cluster.systems.find(zone => zone.id === zoneId)?.name
    const to = route.toSystemId === null ? route.unresolvedExit : zoneName(route.toSystemId)
    const targetLabel = route.name || `Jump Level ${route.jumpLevel} · ${zoneName(route.fromSystemId)} → ${to}`
    return { kind, id, playerShared: route.playerShared, targetLabel }
  }
  const target = kind === 'zone'
    ? cluster.systems.find(zone => zone.id === id)
    : clusterObjects(cluster).find(object => object.id === id)
  return target ? { kind, id, publication: target.publication, targetLabel: target.name } : null
}

/** Resolves planned targets against the current map and produces an immutable proposal. */
export function proposePreparedDiscovery(workspace: LocalWorkspace, discovery: PreparedDiscovery) {
  const changes = new Map(discovery.changes.map(change => [change.id, change]))
  const resolved = new Set<string>()
  const systems = workspace.cluster.systems.map(zone => {
    const change = changes.get(zone.id)
    if (change?.kind !== 'zone') return zone
    resolved.add(change.id)
    return change.publication === zone.publication ? zone : { ...zone, publication: change.publication }
  })
  const routes = workspace.cluster.routes.map(route => {
    const change = changes.get(route.id)
    if (change?.kind !== 'route') return route
    resolved.add(change.id)
    return change.playerShared === route.playerShared ? route : { ...route, playerShared: change.playerShared }
  })
  let cluster = { ...workspace.cluster, systems, routes }
  if (discovery.changes.some(change => change.kind === 'object')) {
    cluster = mapCatalogueObjects(cluster, object => {
      const change = changes.get(object.id)
      if (change?.kind !== 'object') return object
      resolved.add(change.id)
      return change.publication === object.publication ? object : { ...object, publication: change.publication }
    })
  }
  return {
    workspace: { ...workspace, cluster },
    valid: discovery.changes.filter(change => resolved.has(change.id)),
    unavailable: discovery.changes.filter(change => !resolved.has(change.id)),
  }
}
