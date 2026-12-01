import type { ComparablePlayerProjection, PlayerMapCorrespondence } from './player-correspondence'
import type { PublicationMode } from './workspace-model'
import type { PlayerFieldValue, PlayerSystemDocument } from './player-projection'

export type PlayerReviewMapTarget =
  | { kind: 'route'; id: string }
  | { kind: 'zone' | 'branch'; id: string; detail?: { kind: 'object' | 'orbit'; id: string } }

export interface PlayerFact {
  label: string
  scope?: string
  disclosure?: Exclude<PublicationMode, 'hidden'>
  playerText?: string
  fields?: PlayerFieldValue[]
  associations?: Array<{ label: AssociationLabel; value: string }>
  location?: PlayerReviewMapTarget
}

type FactKind = 'chart' | 'zone' | 'object' | 'orbit' | 'route' | 'route-branch'
type AssociationLabel = 'Station' | 'Origin Jump Point' | 'Destination Jump Point'

interface ComparableAssociation {
  label: AssociationLabel
  value: string
  sourceId: string
}

interface ComparableFact {
  kind: FactKind
  summary: PlayerFact
  content: unknown
  associations: ComparableAssociation[]
}

export type PlayerDifference =
  | { kind: FactKind; status: 'added'; after: PlayerFact }
  | { kind: FactKind; status: 'removed'; before: PlayerFact }
  | { kind: FactKind; status: 'changed'; before: PlayerFact; after: PlayerFact; reassigned?: AssociationLabel[] }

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
  function add(
    kind: FactKind, sourceId: string, summary: PlayerFact, content: unknown, associations: ComparableAssociation[] = [],
  ): void {
    result.set(JSON.stringify([kind, sourceId]), { kind, summary, content, associations })
  }

  function addMap(
    map: PlayerSystemDocument, ids: PlayerMapCorrespondence, labelsById: Map<string, string>, ownerId: string, scope: string,
    location: { kind: 'zone' | 'branch'; id: string },
  ): void {
    for (const { id, ...object } of map.objects) {
      const revealed = object.disclosure === 'revealed'
        ? { playerText: object.playerText, fields: object.fields }
        : {}
      const placement = object.placement.kind === 'orbit'
        ? { ...object.placement, orbitId: ids.orbits[object.placement.orbitId] }
        : object.placement
      const station = 'stationId' in object
        ? association('Station', object.stationId, ids, labelsById)
        : []
      add('object', ids.objects[id]!, {
        label: object.label, scope, disclosure: object.disclosure, ...revealed,
        location: { ...location, detail: { kind: 'object', id } },
      }, {
        ...object, ownerId, placement, stationId: station[0]?.sourceId,
      }, station)
    }
    for (const { id, hostId, ...orbit } of map.orbits) {
      const host = hostId === null ? undefined : labelsById.get(hostId)
      add('orbit', ids.orbits[id]!, {
        label: host ? `Orbit around ${host}` : 'Orbit', scope,
        location: { ...location, detail: { kind: 'orbit', id } },
      }, {
        ...orbit, ownerId, hostId: hostId === null ? null : ids.objects[hostId],
      })
    }
  }

  add('chart', 'title', { label: document.title }, document.title)
  const zoneLabels = new Map<string, string>()
  const zoneObjectLabels = new Map<string, Map<string, string>>()
  for (const zone of document.systems) {
    const sourceId = correspondence.zones[zone.id]!
    zoneLabels.set(zone.id, zone.label)
    const { label, disclosure, position } = zone
    const location = { kind: 'zone', id: zone.id } as const
    add('zone', sourceId, { label, disclosure, location }, { label, disclosure, position })
    if (zone.disclosure === 'revealed') {
      const labels = objectLabels(zone.map)
      zoneObjectLabels.set(zone.id, labels)
      addMap(zone.map, correspondence.zoneMaps[zone.id]!, labels, sourceId, label, location)
    }
  }

  function pointAssociation(label: AssociationLabel, zone: string, point: string | undefined): ComparableAssociation[] {
    return association(label, point, correspondence.zoneMaps[zone], zoneObjectLabels.get(zone))
  }

  const routeLabels = new Map<string, string>()
  for (const route of document.routes) {
    const originPoint = pointAssociation('Origin Jump Point', route.fromSystemId, route.fromPointId)
    const destinationPoint = route.destination.kind === 'system'
      ? pointAssociation('Destination Jump Point', route.destination.systemId, route.destination.pointId)
      : []
    const destination = route.destination.kind === 'unknown'
      ? route.destination
      : {
          ...route.destination,
          systemId: correspondence.zones[route.destination.systemId],
          pointId: destinationPoint[0]?.sourceId,
        }
    const destinationLabel = route.destination.kind === 'unknown'
      ? route.destination.label
      : zoneLabels.get(route.destination.systemId)
    const label = `Jump Level ${route.jumpLevel} · ${zoneLabels.get(route.fromSystemId)} → ${destinationLabel}`
    routeLabels.set(route.id, label)
    add('route', correspondence.routes[route.id]!, { label, location: { kind: 'route', id: route.id } }, {
      jumpLevel: route.jumpLevel,
      fromSystemId: correspondence.zones[route.fromSystemId],
      fromPointId: originPoint[0]?.sourceId,
      destination,
    }, [...originPoint, ...destinationPoint])
  }
  for (const branch of document.routeBranches) {
    const sourceId = correspondence.branchRoots[branch.id]!
    const label = branch.anchor.kind === 'route' ? routeLabels.get(branch.anchor.routeId)! : 'Detached route branch'
    const anchor = branch.anchor.kind === 'route'
      ? { ...branch.anchor, routeId: correspondence.routes[branch.anchor.routeId] }
      : branch.anchor
    const location = { kind: 'branch', id: branch.id } as const
    add('route-branch', sourceId, { label, location }, anchor)
    addMap(branch.map, correspondence.branchMaps[branch.id]!, objectLabels(branch.map), sourceId, label, location)
  }
  return result
}

function objectLabels(map: PlayerSystemDocument): Map<string, string> {
  return new Map(map.objects.map(object => [object.id, object.label]))
}

function association(
  label: AssociationLabel, id: string | undefined, ids: PlayerMapCorrespondence | undefined, labels: Map<string, string> | undefined,
): ComparableAssociation[] {
  return id === undefined ? [] : [{ label, value: labels!.get(id)!, sourceId: ids!.objects[id]! }]
}

function summarize(fact: ComparableFact, labels = fact.associations.map(association => association.label)): PlayerFact {
  return labels.length === 0 ? fact.summary : {
    ...fact.summary,
    associations: labels.map(label => ({ label, value: fact.associations.find(entry => entry.label === label)?.value ?? 'None shown' })),
  }
}

/** Compares projected public content by source identity, including remapped public relationships. */
export function comparePlayerProjections(before: ComparablePlayerProjection, after: ComparablePlayerProjection): PlayerDifference[] {
  const previous = facts(before)
  const proposed = facts(after)
  const differences: PlayerDifference[] = []
  for (const [id, current] of proposed) {
    const old = previous.get(id)
    if (!old) differences.push({ kind: current.kind, status: 'added', after: summarize(current) })
    else if (!samePlayerContent(old.content, current.content)) {
      const labels = [...new Set([...old.associations, ...current.associations].map(association => association.label))]
      const reassigned = current.associations.flatMap(next =>
        old.associations.some(entry => entry.label === next.label && entry.value === next.value && entry.sourceId !== next.sourceId)
          ? [next.label]
          : [])
      differences.push({
        kind: current.kind, status: 'changed', before: summarize(old, labels), after: summarize(current, labels),
        ...(reassigned.length === 0 ? {} : { reassigned }),
      })
    }
  }
  for (const [id, old] of previous) {
    if (!proposed.has(id)) differences.push({ kind: old.kind, status: 'removed', before: summarize(old) })
  }
  return differences
}
