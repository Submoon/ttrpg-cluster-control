import type { CatalogueSubtype, LocalWorkspace } from '../domain/workspace'

export const tutorialChapters = {
  star: 'Place a Star',
  'star-orbit': 'Add an Orbit around the Star',
  planet: 'Place a Planet on the Orbit',
  'planet-orbit': 'Add an Orbit around the Planet',
  moon: 'Place a Moon on the inner Orbit',
  'resize-zone': 'Resize a Zone',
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
  | 'annotations' | 'annotation-placement' | 'annotation-label' | 'annotation-save' | null
type TutorialStep = TutorialChapter | 'annotation' | 'annotation-complete'
  | 'route-complete' | 'chapter-complete'

interface TutorialRun {
  guide: TutorialGuide
  steps: readonly TutorialStep[]
  index: number
  before: ReadonlySet<string>
  frameBefore: string | undefined
  completed?: TutorialStep
  target: TutorialTarget
  startingZoneId: string
  addedZoneId?: string
}

export interface TutorialInstruction {
  title: string
  description: string
  targets: readonly string[]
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
  if (chapter === 'star' || chapter === 'resize-zone' || chapter === 'jump-point') {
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
  const steps: readonly TutorialStep[] = guide === 'stellar-system' ? [
    ...stellarChapters, 'resize-zone', ...routeChapters, 'route-complete',
  ]
    : guide === 'connect-zones' ? [
      ...(systems.length < 2 ? ['zone'] as const : []), 'jump-point', 'route', 'route-complete',
    ] : guide === 'annotations' ? ['annotation', 'annotation-complete'] : [guide, 'chapter-complete']
  return positionTutorial({ guide, steps, target, startingZoneId: target.zoneId }, workspace, 0)
}

/** Moving through instructions captures a fresh baseline without running any editor command. */
export function positionTutorial(
  run: Omit<TutorialRun, 'index' | 'before' | 'frameBefore'>,
  workspace: LocalWorkspace,
  index: number,
): TutorialRun {
  return {
    ...run, index,
    before: tutorialEntityIds(workspace.cluster),
    frameBefore: JSON.stringify(workspace.layout.systemFrames?.[run.startingZoneId]),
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
  const step = run.steps[run.index]
  const advance = (nextTarget = target, addedZoneId = run.addedZoneId) =>
    positionTutorial({ ...run, completed: step, target: nextTarget, addedZoneId }, workspace, run.index + 1)

  if (step === 'annotation') {
    const saved = workspace.cluster.annotations.some(isNew)
      || systems.some(zone => zone.annotations.some(isNew))
    return saved ? advance() : run
  }
  if (step === 'star-orbit' || step === 'planet-orbit') {
    const hostType = step === 'star-orbit' ? 'star' : 'planet'
    const expectedHost = zone?.objects.find(object => object.id === target.hostId && object.subtype === hostType)
    const orbit = zone?.orbits.find(orbit => isNew(orbit) && (expectedHost ? orbit.hostId === expectedHost.id
      : zone.objects.some(object => object.id === orbit.hostId && object.subtype === hostType)))
    return orbit ? advance({ ...target, orbitId: orbit.id }) : run
  }
  if (step === 'star' || step === 'planet' || step === 'moon') {
    if (!zone) return run
    const hostType = step === 'planet' ? 'star' : 'planet'
    const hosts = new Set(zone.objects.filter(object => object.subtype === hostType).map(object => object.id))
    const orbits = new Set(zone.orbits.filter(orbit => orbit.hostId && hosts.has(orbit.hostId)).map(orbit => orbit.id))
    const expectedOrbit = target.orbitId && orbits.has(target.orbitId) ? target.orbitId : undefined
    const object = zone.objects.find(object => {
      if (object.subtype !== step || !isNew(object)) return false
      if (step === 'star') return object.placement.kind === 'system'
      const { placement } = object
      return placement.kind === 'orbit' && (expectedOrbit ? placement.orbitId === expectedOrbit : orbits.has(placement.orbitId))
    })
    return object ? advance({ ...target, hostId: object.id }) : run
  }
  if (step === 'resize-zone') {
    const resized = JSON.stringify(workspace.layout.systemFrames?.[run.startingZoneId]) !== run.frameBefore
    return resized ? advance() : run
  }
  if (step === 'zone') {
    const added = systems.find(isNew)
    return added ? advance(target, added.id) : run
  }
  if (step === 'jump-point') {
    const connectsZones = run.guide === 'connect-zones' || run.guide === 'stellar-system'
    const pointZones = connectsZones
      ? systems.filter(zone => !run.addedZoneId || zone.id === run.startingZoneId || zone.id === run.addedZoneId)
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
      && (!target.jumpPointId || (route.fromSystemId === target.zoneId && route.fromPointId === target.jumpPointId)
        || (route.toSystemId === target.zoneId && route.toPointId === target.jumpPointId))
      && matchesPair(route.fromSystemId, route.toSystemId))
    if (route) return advance()
  }
  return run
}

const add = '[data-tutorial="add"]'
const dock = '[aria-label="Workspace navigation"]'
const placement = '[aria-label="Quit Add and return to Select"]'
const inspect = '[aria-label="Inspect"]'
const routeSubmit = 'button[type="submit"][form="route-session-form"]'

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
    case 'resize-zone':
      return {
        title: tutorialChapters['resize-zone'],
        description: tool ? 'Choose Select to finish placement. Then select the Zone by its name to show its resize handles.'
          : 'Select the Zone by its name. Drag one of the corner handles to resize its frame, or focus a handle and press an arrow key.',
        targets: tool ? ['[aria-label="Select"]', zone] : [
          `[data-system-id="${CSS.escape(run.startingZoneId)}"][data-system-resize-handle]`, zone, '[aria-label="Select"]',
        ],
      }
    case 'jump-point':
      return {
        title: tutorialChapters['jump-point'],
        description: tool === 'jump-point'
          ? `Place the Jump Point inside ${run.guide === 'jump-point' ? `“${zoneName}”` : 'one of the two Zones'}. A Jump Point specifies a departure or arrival. A Station is a separate object.`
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
      if (!target.jumpPointId) {
        return {
          title: tutorialChapters.route,
          description: 'Choose Create Jump Route to connect the two Zones. If a Zone already has a Jump Point, you can select it in that endpoint’s field.',
          targets: [routeSubmit, ...inspector],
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
          ? routeSubmit : from ? '#route-from-point' : '#route-to-point', ...inspector],
      }
    }
    case 'annotation':
      return {
        title: 'Add an annotation',
        description: tool === 'annotation-label' ? 'Enter a label for the rectangle in Inspect, then choose Save annotation.'
          : tool === 'annotation-save' ? 'Choose Save annotation to keep the rectangle on the map.'
          : tool === 'annotation-placement' ? 'Click two opposite corners on the map to draw the rectangle.'
          : 'Select Annotations, open Add, and choose Draw rectangle.',
        targets: tool === 'annotation-label' ? ['#annotation-label', '[data-tutorial="annotation-save"]', inspect]
          : tool === 'annotation-save' ? ['[data-tutorial="annotation-save"]', inspect]
          : tool === 'annotation-placement' ? ['[data-tutorial="annotation-placement"]', dock]
          : ['[data-tutorial-add="annotation-rectangle"]', '[data-tutorial="annotation-add"]', '[aria-label="Annotate map"]'],
      }
    case 'annotation-complete':
      return {
        title: run.completed === 'annotation' ? 'Your annotation is saved' : 'Annotation tools',
        description: 'Select the rectangle and open Inspect to edit it or choose Private or Shared. Use Add to try other shapes or place text.',
        targets: ['[aria-label="Annotation details"]', '[data-tutorial="annotation-add"]'],
      }
    case 'route-complete':
      return {
        title: run.completed === 'route' ? 'Your Zones are connected' : 'Jump Routes',
        description: 'Jump Routes connect two Zones. Use a Jump Point to specify where a route begins or ends. Explore Add for other map objects, including stations and vessels.',
        targets: ['[aria-label="Inspect"]', add, dock],
      }
    default:
      return {
        title: 'Chapter complete',
        description: 'Open Help any time to try another chapter.',
        targets: [add, dock],
      }
  }
}
