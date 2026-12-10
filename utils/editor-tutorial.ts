import type { CatalogueSubtype, LocalWorkspace } from '../domain/workspace'

export const tutorialChapters = {
  star: 'Place a Star',
  'star-orbit': 'Add an Orbit around the Star',
  planet: 'Place a Planet on the Orbit',
  'planet-orbit': 'Add an Orbit around the Planet',
  moon: 'Place a Moon on the inner Orbit',
  zone: 'Add a second Zone',
  'jump-point': 'Place a Jump Point',
  route: 'Create a Jump Route with a Jump Point',
} as const

export type TutorialChapter = keyof typeof tutorialChapters
export type TutorialGuide = TutorialChapter | 'stellar-system' | 'connect-zones' | 'annotations'
export type TutorialTarget = {
  zoneId: string
  hostId?: string
  orbitId?: string
  jumpPointId?: string
}

export interface TutorialChoice extends TutorialTarget {
  value: string
  label: string
}

export type TutorialTool = CatalogueSubtype | 'orbit' | 'zone' | 'route'
  | 'annotations' | 'annotation-placement' | 'annotation-draft' | null
type TutorialStep = TutorialChapter | 'annotation' | 'annotation-complete'
  | 'more-objects' | 'route-complete' | 'chapter-complete'

interface TutorialRun {
  guide: TutorialGuide
  steps: readonly TutorialStep[]
  index: number
  before: ReadonlySet<string>
  target: TutorialTarget
  startingZoneId: string
  addedZoneId?: string
}

export interface TutorialInstruction {
  title: string
  description: string
  targets: readonly string[]
  done?: true
}

export interface TutorialRouteDraft {
  fromSystemId: string | null
  toSystemId: string | null
  fromPointId: string | null
  toPointId: string | null
}

export const stellarChapters = ['star', 'star-orbit', 'planet', 'planet-orbit', 'moon'] as const
export const routeChapters = ['zone', 'jump-point', 'route'] as const

export function tutorialChoices(workspace: LocalWorkspace, chapter: TutorialChapter): TutorialChoice[] {
  const { systems } = workspace.cluster
  if (chapter === 'zone') return []
  if (chapter === 'star' || chapter === 'jump-point') {
    return systems.map(zone => ({ value: zone.id, label: zone.name, zoneId: zone.id }))
  }
  if (chapter === 'route' && systems.length < 2) return []

  return systems.flatMap<TutorialChoice>(zone => {
    const objectType = chapter === 'route' ? 'jump-point'
      : chapter === 'star-orbit' || chapter === 'planet' ? 'star' : 'planet'
    const objects = zone.objects.filter(object => object.subtype === objectType)
    if (chapter === 'planet' || chapter === 'moon') {
      return objects.flatMap(object => zone.orbits.filter(orbit => orbit.hostId === object.id).map(orbit => ({
        zoneId: zone.id,
        value: orbit.id,
        orbitId: orbit.id,
        label: `${object.name} · Orbit ${orbit.order} (${zone.name})`,
      })))
    }
    return objects.map(object => ({
      zoneId: zone.id,
      value: object.id,
      label: `${object.name} (${zone.name})`,
      ...(chapter === 'route' ? { jumpPointId: object.id } : { hostId: object.id }),
    }))
  })
}

export function tutorialPrerequisite(workspace: LocalWorkspace, chapter: TutorialChapter): TutorialChapter | undefined {
  if (chapter === 'route') return workspace.cluster.systems.length < 2 ? 'zone' : 'jump-point'
  if (chapter === 'star-orbit') return 'star'
  if (chapter === 'planet') return tutorialChoices(workspace, 'star-orbit').length ? 'star-orbit' : 'star'
  if (chapter === 'planet-orbit') return tutorialChoices(workspace, 'planet').length ? 'planet' : tutorialPrerequisite(workspace, 'planet')
  if (chapter === 'moon') return tutorialChoices(workspace, 'planet-orbit').length ? 'planet-orbit' : tutorialPrerequisite(workspace, 'planet-orbit')
}

export function beginTutorial(
  workspace: LocalWorkspace,
  guide: TutorialGuide,
  target: TutorialTarget,
): TutorialRun {
  const { systems } = workspace.cluster
  const steps: readonly TutorialStep[] = guide === 'stellar-system' ? [...stellarChapters, 'more-objects']
    : guide === 'connect-zones' ? [
      ...(systems.length < 2 ? ['zone'] as const : []), 'jump-point', 'route', 'route-complete',
    ] : guide === 'annotations' ? ['annotation', 'annotation-complete'] : [guide, 'chapter-complete']
  return {
    guide, steps, index: 0, target, startingZoneId: target.zoneId,
    before: tutorialEntityIds(workspace.cluster),
  }
}

function tutorialEntityIds(cluster: LocalWorkspace['cluster']): Set<string> {
  return new Set([
    ...cluster.systems.flatMap(zone => [
      zone.id, ...zone.objects.map(object => object.id), ...zone.orbits.map(orbit => orbit.id),
      ...zone.annotations.map(annotation => annotation.id),
    ]),
    ...cluster.routes.map(route => route.id),
    ...cluster.annotations.map(annotation => annotation.id),
  ])
}

/** Advances only from applied workspace data, carrying the exact entity created at each step. */
export function advanceTutorial(run: TutorialRun, workspace: LocalWorkspace): TutorialRun {
  const { target } = run
  const { systems, routes } = workspace.cluster
  const zone = systems.find(zone => zone.id === target.zoneId)
  const isNew = (item: { id: string }) => !run.before.has(item.id)
  const advance = (nextTarget = target, addedZoneId = run.addedZoneId): TutorialRun => ({
    ...run, target: nextTarget, addedZoneId, index: run.index + 1,
    before: tutorialEntityIds(workspace.cluster),
  })
  const step = run.steps[run.index]

  if (step === 'annotation') {
    const saved = workspace.cluster.annotations.some(isNew)
      || systems.some(zone => zone.annotations.some(isNew))
    return saved ? advance() : run
  }
  if (step === 'star-orbit' || step === 'planet-orbit') {
    const orbit = zone?.orbits.find(orbit => orbit.hostId === target.hostId && isNew(orbit))
    return orbit ? advance({ ...target, orbitId: orbit.id }) : run
  }
  if (step === 'star' || step === 'planet' || step === 'moon') {
    const object = zone?.objects.find(object => object.subtype === step && isNew(object)
      && (step === 'star' ? object.placement.kind === 'system'
        : object.placement.kind === 'orbit' && object.placement.orbitId === target.orbitId))
    return object ? advance({ ...target, hostId: object.id }) : run
  }
  if (step === 'zone') {
    const added = systems.find(isNew)
    return added ? advance(target, added.id) : run
  }
  if (step === 'jump-point') {
    const pointZones = run.guide === 'connect-zones'
      ? systems.filter(zone => !run.addedZoneId || zone.id === target.zoneId || zone.id === run.addedZoneId)
      : zone ? [zone] : []
    for (const pointZone of pointZones) {
      const point = pointZone.objects.find(object => object.subtype === 'jump-point' && isNew(object))
      if (point) return advance({ zoneId: pointZone.id, jumpPointId: point.id })
    }
  }
  if (step === 'route') {
    const matchesPair = (from: string, to: string) => !run.addedZoneId
      || (from === run.startingZoneId && to === run.addedZoneId)
      || (from === run.addedZoneId && to === run.startingZoneId)
    const route = routes.find(route => isNew(route) && route.toSystemId
      && ((route.fromSystemId === target.zoneId && route.fromPointId === target.jumpPointId)
        || (route.toSystemId === target.zoneId && route.toPointId === target.jumpPointId))
      && matchesPair(route.fromSystemId, route.toSystemId))
    if (route) return advance()
  }
  return run
}

const add = '[data-tutorial="add"]'
const dock = '[aria-label="Workspace navigation"]'
const placement = '[aria-label="Quit Add and return to Select"]'

const paletteTargets = (kind: string, family = 'CelestialBody') => [
  `[data-tutorial-add="${kind}"]`, `[data-tutorial-family="${family}"]`, add, dock,
]

export function tutorialInstruction(run: TutorialRun, tool: TutorialTool, routeDraft: TutorialRouteDraft | null, zoneName: string): TutorialInstruction {
  const { target } = run
  const step = run.steps[run.index]
  const zone = `.continuous-warden-name-target[data-system-id="${CSS.escape(target.zoneId)}"]`
  const object = `.continuous-warden-object[data-object-id="${CSS.escape(target.hostId ?? '')}"]`
  const orbit = `.continuous-warden-orbit-target[data-orbit-id="${CSS.escape(target.orbitId ?? '')}"]`

  switch (step) {
    case 'star':
      return {
        title: tutorialChapters.star,
        description: tool === 'star' ? `Place the Star in clear space inside “${zoneName}”. To use the keyboard, focus the map and press Enter to place at the view center.`
          : `Open Add, choose Celestial bodies, then Star. Place it in clear space inside “${zoneName}”.`,
        targets: tool === 'star' ? [placement, add] : paletteTargets('star'),
      }
    case 'star-orbit':
    case 'planet-orbit': {
      const host = step === 'star-orbit' ? 'Star' : 'Planet'
      return {
        title: tutorialChapters[step],
        description: tool === 'orbit' ? `Select the ${host} on the map to make it the host. Zoom in if needed, or use Placement to choose the host by name.`
          : `Choose Add → Add Orbit, then select the ${host} on the map.`,
        targets: tool === 'orbit' ? [object, zone, placement, add] : paletteTargets('orbit'),
      }
    }
    case 'planet':
    case 'moon': {
      const label = step === 'planet' ? 'Planet' : 'Moon'
      return {
        title: tutorialChapters[step],
        description: tool === step ? `Place the ${label} on the Orbit path. You can also focus that Orbit and press Enter. Zoom in if the path is hidden.`
          : `Choose Add → Celestial bodies → ${label}, then place it on the Orbit path.`,
        targets: tool === step ? [orbit, zone, placement, add] : paletteTargets(step),
      }
    }
    case 'zone':
      return {
        title: tutorialChapters.zone,
        description: tool === 'zone' ? 'Place the Zone in clear map space outside the other Zone frames and names. Use Fit map if you need to see the Cluster again.'
          : 'Open Add and choose Add Zone. Place it in clear Cluster space.',
        targets: tool === 'zone' ? [placement, add] : ['[data-tutorial-add="zone"]', add, dock],
      }
    case 'jump-point':
      return {
        title: tutorialChapters['jump-point'],
        description: tool === 'jump-point'
          ? `Place the Jump Point inside ${run.guide === 'connect-zones' ? 'one of the two Zones' : `“${zoneName}”`}. A Jump Point specifies a departure or arrival. A Station is a separate object.`
          : 'Choose Add → Jump Points → Jump Point. Place it in a Zone to use it as an endpoint.',
        targets: tool === 'jump-point' ? [placement, add] : paletteTargets('jump-point', 'JumpPoint'),
      }
    case 'route': {
      if (tool !== 'route' || !routeDraft) {
        return {
          title: tutorialChapters.route,
          description: 'Open Add and choose Add Jump Route. A route connects Zones. An endpoint can also have a local Jump Point.',
          targets: ['[data-tutorial-add="route"]', add, dock],
        }
      }
      const inspector = ['.route-draft-resume button', '[aria-label="Inspect"]', add]
      if (!routeDraft.fromSystemId || !routeDraft.toSystemId) {
        return {
          title: tutorialChapters.route,
          description: 'Select the origin and destination Zones on the map or in Inspect. If the panel is closed, choose Resume Jump Route to reopen it.',
          targets: [routeDraft.fromSystemId ? '#route-to-system' : '#route-from-system', ...inspector],
        }
      }
      const from = routeDraft.fromSystemId === target.zoneId
      const selectedPoint = from ? routeDraft.fromPointId : routeDraft.toPointId
      const field = from ? 'From Jump Point' : 'To Jump Point'
      if (!from && routeDraft.toSystemId !== target.zoneId) {
        return {
          title: tutorialChapters.route,
          description: 'Choose the Zone that contains the Jump Point as the origin or destination. Then select the point in that Zone’s endpoint field.',
          targets: [zone, '#route-from-system', ...inspector],
        }
      }
      return {
        title: tutorialChapters.route,
        description: selectedPoint === target.jumpPointId ? 'Confirm the route to finish.'
          : `In Inspect, choose the point under ${field}. The point belongs to that endpoint Zone.`,
        targets: [selectedPoint === target.jumpPointId
          ? 'button[type="submit"][form="route-session-form"]' : from ? '#route-from-point' : '#route-to-point', ...inspector],
      }
    }
    case 'annotation':
      return {
        title: 'Add an annotation',
        description: tool === 'annotation-draft' ? 'Enter the annotation text or shape label in Inspect, then choose Save annotation.'
          : tool === 'annotation-placement' ? 'Place the mark on the map by following the placement prompt. Open Inspect when the mark is ready to label and save.'
          : 'Select Annotations, open Add, and choose Place text. You can draw a shape from the same menu.',
        targets: tool === 'annotation-draft' ? ['[data-tutorial="annotation-save"]', '[aria-label="Inspect"]']
          : tool === 'annotation-placement' ? ['[data-tutorial="annotation-placement"]', '[data-tutorial="annotation-add"]']
          : ['[data-tutorial-add="annotation-text"]', '[data-tutorial="annotation-add"]', '[aria-label="Annotate map"]'],
      }
    case 'annotation-complete':
      return {
        title: 'Your annotation is saved',
        description: 'Select the annotation and open Inspect to edit it or choose Private or Shared. Use Add to try a shape next.',
        targets: ['[aria-label="Annotation details"]', '[data-tutorial="annotation-add"]'],
        done: true,
      }
    case 'more-objects':
      return {
        title: 'Your stellar system is ready',
        description: 'Your Moon now orbits the Planet, and the Planet orbits the Star. Open Add to find other objects such as stations, vessels, and phenomena.',
        targets: [add, dock],
        done: true,
      }
    case 'route-complete':
      return {
        title: 'Your Zones are connected',
        description: 'The Jump Route connects the two Zones through the Jump Point you selected. A route can also connect Zones directly.',
        targets: ['[aria-label="Inspect"]', add, dock],
        done: true,
      }
    default:
      return {
        title: 'Chapter complete',
        description: 'Open Help any time to try another chapter.',
        targets: [add, dock],
        done: true,
      }
  }
}
