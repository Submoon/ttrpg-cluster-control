import type { ComparablePlayerProjection, PlayerMapCorrespondence } from './player-correspondence'
import type { PublicationMode } from './workspace-model'
import type { PlayerFieldValue, PlayerSystemDocument } from './player-projection'

interface PlayerFact {
  label: string
  scope?: string
  disclosure?: Exclude<PublicationMode, 'hidden'>
  playerText?: string
  fields?: PlayerFieldValue[]
}

type FactKind = 'chart' | 'zone' | 'object' | 'orbit' | 'route' | 'route-branch'

interface ComparableFact {
  kind: FactKind
  summary: PlayerFact
  content: unknown
}

export type PlayerDifference =
  | { kind: FactKind; status: 'added'; after: PlayerFact }
  | { kind: FactKind; status: 'removed'; before: PlayerFact }
  | { kind: FactKind; status: 'changed'; before: PlayerFact; after: PlayerFact }

export function samePlayerContent(left: unknown, right: unknown): boolean {
  if (left === right) return true
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length
      && left.every((element, index) => samePlayerContent(element, right[index]))
  }
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false
  const entries = Object.entries(left)
  return entries.length === Object.keys(right).length && entries.every(([key, value]) =>
    Object.hasOwn(right, key) && samePlayerContent(value, (right as Record<string, unknown>)[key]))
}

function facts({ document, correspondence }: ComparablePlayerProjection): Map<string, ComparableFact> {
  const result = new Map<string, ComparableFact>()
  function add(kind: FactKind, sourceId: string, summary: PlayerFact, content: unknown): void {
    result.set(JSON.stringify([kind, sourceId]), { kind, summary, content })
  }

  function addMap(map: PlayerSystemDocument, ids: PlayerMapCorrespondence, ownerId: string, scope: string): void {
    for (const { id, ...object } of map.objects) {
      const revealed = object.disclosure === 'revealed'
        ? { playerText: object.playerText, fields: object.fields }
        : {}
      const placement = object.placement.kind === 'orbit'
        ? { ...object.placement, orbitId: ids.orbits[object.placement.orbitId] }
        : object.placement
      const stationId = 'stationId' in object && object.stationId ? ids.objects[object.stationId] : undefined
      add('object', ids.objects[id]!, { label: object.label, scope, disclosure: object.disclosure, ...revealed }, {
        ...object, ownerId, placement, stationId,
      })
    }
    const labelsById = new Map(map.objects.map(object => [object.id, object.label]))
    for (const { id, hostId, ...orbit } of map.orbits) {
      const host = hostId === null ? undefined : labelsById.get(hostId)
      add('orbit', ids.orbits[id]!, { label: host ? `Orbit around ${host}` : 'Orbit', scope }, {
        ...orbit, ownerId, hostId: hostId === null ? null : ids.objects[hostId],
      })
    }
  }

  add('chart', 'title', { label: document.title }, document.title)
  const zoneLabels = new Map<string, string>()
  for (const zone of document.systems) {
    const sourceId = correspondence.zones[zone.id]!
    zoneLabels.set(zone.id, zone.label)
    const { label, disclosure, position } = zone
    add('zone', sourceId, { label, disclosure }, { label, disclosure, position })
    if (zone.disclosure === 'revealed') addMap(zone.map, correspondence.zoneMaps[zone.id]!, sourceId, label)
  }

  function pointSourceId(zone: string, point: string | undefined): string | undefined {
    return point === undefined ? undefined : correspondence.zoneMaps[zone]?.objects[point]
  }

  const routeLabels = new Map<string, string>()
  for (const route of document.routes) {
    const destination = route.destination.kind === 'unknown'
      ? route.destination
      : {
          ...route.destination,
          systemId: correspondence.zones[route.destination.systemId],
          pointId: pointSourceId(route.destination.systemId, route.destination.pointId),
        }
    const destinationLabel = route.destination.kind === 'unknown'
      ? route.destination.label
      : zoneLabels.get(route.destination.systemId)
    const label = `Jump Level ${route.jumpLevel} · ${zoneLabels.get(route.fromSystemId)} → ${destinationLabel}`
    routeLabels.set(route.id, label)
    add('route', correspondence.routes[route.id]!, { label }, {
      jumpLevel: route.jumpLevel,
      fromSystemId: correspondence.zones[route.fromSystemId],
      fromPointId: pointSourceId(route.fromSystemId, route.fromPointId),
      destination,
    })
  }
  for (const branch of document.routeBranches) {
    const sourceId = correspondence.branchRoots[branch.id]!
    const label = branch.anchor.kind === 'route' ? routeLabels.get(branch.anchor.routeId)! : 'Detached route branch'
    const anchor = branch.anchor.kind === 'route'
      ? { ...branch.anchor, routeId: correspondence.routes[branch.anchor.routeId] }
      : branch.anchor
    add('route-branch', sourceId, { label }, anchor)
    addMap(branch.map, correspondence.branchMaps[branch.id]!, sourceId, label)
  }
  return result
}

/** Compares projected public content by source identity, including remapped public relationships. */
export function comparePlayerProjections(before: ComparablePlayerProjection, after: ComparablePlayerProjection): PlayerDifference[] {
  const previous = facts(before)
  const proposed = facts(after)
  const differences: PlayerDifference[] = []
  for (const [id, current] of proposed) {
    const old = previous.get(id)
    if (!old) differences.push({ kind: current.kind, status: 'added', after: current.summary })
    else if (!samePlayerContent(old.content, current.content)) {
      differences.push({ kind: current.kind, status: 'changed', before: old.summary, after: current.summary })
    }
  }
  for (const [id, old] of previous) {
    if (!proposed.has(id)) differences.push({ kind: old.kind, status: 'removed', before: old.summary })
  }
  return differences
}
