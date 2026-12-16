import type { CatalogueSubtype, LocalWorkspace } from '../domain/workspace'
import { editorBasics, editorFeatureSteps, type EditorFeatureStep } from './editor-feature-tutorial'
import { placesObject, tutorialActionCues, type TutorialCue } from './tutorial-guidance'

export const tutorialChapters = {
  star: 'Place a Star',
  'star-orbit': 'Add an Orbit around the Star',
  planet: 'Place a Planet on the Orbit',
  'planet-orbit': 'Add an Orbit around the Planet',
  moon: 'Place a Moon on the inner Orbit',
  'resize-orbit': 'Resize an Orbit',
  'move-object': 'Move a selected object',
  'select-group': 'Select and move a group',
  'resize-zone': 'Resize a Zone',
  'move-zone': 'Move a Zone',
  zone: 'Add a second Zone',
  'jump-point': 'Place a Jump Point',
  route: 'Create a Jump Route with a Jump Point',
  'route-object': 'Place an object on a Jump Route',
} as const

export type TutorialChapter = keyof typeof tutorialChapters
export type TutorialGuide = TutorialChapter | 'stellar-system' | 'connect-zones' | 'annotations' | 'editor-basics'
export type TutorialTarget = {
  zoneId: string
  hostId?: string
  orbitId?: string
  jumpPointId?: string
  routeId?: string
}

export interface TutorialChoice extends TutorialTarget {
  value: string
  label: string
}

export type TutorialTool = CatalogueSubtype | 'orbit' | 'orbit-size' | 'zone' | 'route'
  | 'annotations' | 'annotation-placement' | 'annotation-label' | 'annotation-save' | null
type TutorialStep = TutorialChapter | EditorFeatureStep | 'annotation' | 'annotation-complete'
  | 'chapter-complete' | 'practice' | 'practice-complete'

export interface TutorialRun {
  guide: TutorialGuide
  steps: readonly TutorialStep[]
  index: number
  before: ReadonlySet<string>
  frameBefore: string | undefined
  orbitRadiiBefore: string | undefined
  objectPositionBefore: string
  zonePositionBefore: string | undefined
  /** Editor state when the step began, so a state already reached before Back does not complete it again. */
  editorBefore: TutorialEditorState
  /** Player visibility of every Zone and object when the step began. */
  visibilityBefore: string
  /** The step's dialog or edit was opened, so closing it completes the step. */
  engaged?: boolean
  completed?: TutorialStep
  target: TutorialTarget
  startingZoneId: string
  addedZoneId?: string
  createdRouteId?: string
}

export interface TutorialInstruction {
  title: string
  description: string
  targets: readonly string[]
  revealTarget?: boolean
  cues?: readonly TutorialCue[]
}

/** Editor state that is not saved in the workspace but completes a step, such as a multi-selection. */
/** Editor signals that complete steps without changing saved map data. */
export interface TutorialEditorState {
  selectedObjectCount: number
  /** The object shown in Inspect, if any. */
  selectedObjectId?: string
  hierarchyOpen?: boolean
  objectEditing?: boolean
  playerPreviewOpen?: boolean
  presentationActive?: boolean
  /** Counters that grow each time the Warden downloads a backup or generates a player link. */
  backups?: number
  playerLinks?: number
}
const noEditorState: TutorialEditorState = { selectedObjectCount: 0 }

export type TutorialPointer = 'mouse' | 'touch'

export interface TutorialRouteDraft {
  destination: 'system' | 'external'
  fromSystemId: string
  toSystemId: string
  fromPointId: string
  toPointId: string
}

export const stellarChapters = ['star', 'star-orbit', 'planet', 'planet-orbit', 'moon'] as const
export const routeChapters = ['zone', 'jump-point', 'route'] as const

export function tutorialChoices(workspace: LocalWorkspace, chapter: TutorialChapter): TutorialChoice[] {
  const { systems } = workspace.cluster
  if (chapter === 'zone') return []
  if (chapter === 'resize-orbit') {
    return systems.flatMap(zone => zone.orbits.map(orbit => ({
      zoneId: zone.id, orbitId: orbit.id, value: orbit.id,
      label: `Orbit ${orbit.order}${orbit.hostId ? ` around ${zone.objects.find(object => object.id === orbit.hostId)?.name ?? 'its host'}` : ''} (${zone.name})`,
    })))
  }
  if (chapter === 'move-object') {
    return systems.flatMap(zone => zone.objects.map(object => ({
      zoneId: zone.id, hostId: object.id, value: object.id, label: `${object.name} (${zone.name})`,
    })))
  }
  if (chapter === 'route-object') {
    return workspace.cluster.routes.filter(route => route.toSystemId).map(route => ({
      zoneId: route.fromSystemId, routeId: route.id, value: route.id,
      label: `${systems.find(zone => zone.id === route.fromSystemId)?.name ?? 'Zone'} → ${systems.find(zone => zone.id === route.toSystemId)?.name ?? 'Zone'}`,
    }))
  }
  if (chapter === 'select-group') {
    return systems.filter(zone => zone.objects.length > 1).map(zone => ({ value: zone.id, label: zone.name, zoneId: zone.id }))
  }
  if (chapter === 'star' || chapter === 'resize-zone' || chapter === 'move-zone' || chapter === 'jump-point') {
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
  if (chapter === 'resize-orbit') return tutorialChoices(workspace, 'star-orbit').length ? 'star-orbit' : 'star'
  if (chapter === 'move-object' || chapter === 'select-group') return 'star'
  if (chapter === 'route-object') return 'route'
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
  editorState: TutorialEditorState = noEditorState,
): TutorialRun {
  const { systems } = workspace.cluster
  const steps: readonly TutorialStep[] = guide === 'stellar-system' ? [
    ...stellarChapters, 'resize-orbit', 'move-object', 'select-group', 'resize-zone', 'move-zone',
    ...routeChapters, 'route-object', ...editorBasics, 'practice', 'practice-complete',
  ]
    : guide === 'editor-basics' ? [...editorBasics, 'chapter-complete'] : guide === 'connect-zones' ? [
      ...(systems.length < 2 ? ['zone'] as const : []), 'jump-point', 'route', 'route-object', 'chapter-complete',
    ] : guide === 'route' ? ['route', 'route-object', 'chapter-complete']
      : guide === 'annotations' ? ['annotation', 'annotation-complete'] : [guide, 'chapter-complete']
  return positionTutorial({ guide, steps, target, startingZoneId: target.zoneId, createdRouteId: target.routeId }, workspace, 0, editorState)
}

/** Moving through instructions captures a fresh baseline without running any editor command. */
export function positionTutorial(
  run: Omit<TutorialRun, 'index' | 'before' | 'frameBefore' | 'orbitRadiiBefore' | 'objectPositionBefore' | 'zonePositionBefore' | 'editorBefore' | 'visibilityBefore' | 'engaged'>,
  workspace: LocalWorkspace,
  index: number,
  editorState: TutorialEditorState = noEditorState,
): TutorialRun {
  return {
    ...run, index,
    before: tutorialEntityIds(workspace.cluster),
    frameBefore: JSON.stringify(workspace.layout.systemFrames?.[run.startingZoneId]),
    orbitRadiiBefore: JSON.stringify(workspace.layout.orbitRadii[run.target.orbitId ?? '']),
    objectPositionBefore: objectPosition(workspace, run.target.hostId),
    zonePositionBefore: JSON.stringify(workspace.layout.systemPositions[run.startingZoneId]),
    editorBefore: editorState,
    visibilityBefore: visibilitySnapshot(workspace),
    engaged: false,
  }
}

/** What players may see: Zone and object visibility, plus which Jump Routes are shared. */
export function visibilitySnapshot(workspace: LocalWorkspace): string {
  const { systems, routes, routeContents } = workspace.cluster
  return JSON.stringify([
    ...systems.flatMap(zone => [[zone.id, zone.publication], ...zone.objects.map(object => [object.id, object.publication])]),
    ...Object.values(routeContents).flatMap(contents => contents.objects.map(object => [object.id, object.publication])),
    ...routes.map(route => [route.id, route.playerShared]),
  ])
}

function objectPosition(workspace: LocalWorkspace, objectId?: string): string {
  const zone = workspace.cluster.systems.find(zone => zone.objects.some(object => object.id === objectId))
  const object = zone?.objects.find(object => object.id === objectId)
  return JSON.stringify([zone?.id, object?.placement, workspace.layout.objectAngles[objectId ?? '']])
}

function tutorialEntityIds(cluster: LocalWorkspace['cluster']): Set<string> {
  return new Set([
    ...cluster.systems.flatMap(zone => [
      zone.id, ...zone.objects.map(object => object.id), ...zone.orbits.map(orbit => orbit.id),
      ...zone.annotations.map(annotation => annotation.id),
    ]),
    ...cluster.routes.map(route => route.id),
    ...Object.values(cluster.routeContents).flatMap(contents => contents.objects.map(object => object.id)),
    ...cluster.annotations.map(annotation => annotation.id),
  ])
}

/** Advances only from applied workspace data, carrying the exact entity created at each step. */
export function advanceTutorial(
  run: TutorialRun,
  workspace: LocalWorkspace,
  editorState: TutorialEditorState = noEditorState,
): TutorialRun {
  const { target } = run
  const { systems, routes } = workspace.cluster
  const zone = systems.find(zone => zone.id === target.zoneId)
  const isNew = (item: { id: string }) => !run.before.has(item.id)
  const step = run.steps[run.index]
  const advance = (nextTarget = target, addedZoneId = run.addedZoneId) =>
    positionTutorial({ ...run, completed: step, target: nextTarget, addedZoneId }, workspace, run.index + 1, editorState)

  if (step === 'select-group') {
    return editorState.selectedObjectCount > 1 && run.editorBefore.selectedObjectCount < 2 ? advance() : run
  }
  // Share steps complete from the Warden's own action: an edit closed, a selection, a visibility change,
  // a backup, a closed preview, a generated link or a started presentation.
  const afterOpening = (open: boolean | undefined) => open ? run.engaged ? run : { ...run, engaged: true }
    : run.engaged ? advance() : run
  if (step === 'inspect-object') return afterOpening(editorState.objectEditing)
  if (step === 'player-preview') return afterOpening(editorState.playerPreviewOpen)
  if (step === 'hierarchy') {
    return editorState.hierarchyOpen && editorState.selectedObjectId
      && editorState.selectedObjectId !== run.editorBefore.selectedObjectId ? advance() : run
  }
  if (step === 'object-visibility' || step === 'hierarchy-visibility') {
    return visibilitySnapshot(workspace) !== run.visibilityBefore ? advance() : run
  }
  if (step === 'backup') return (editorState.backups ?? 0) > (run.editorBefore.backups ?? 0) ? advance() : run
  if (step === 'player-link') return (editorState.playerLinks ?? 0) > (run.editorBefore.playerLinks ?? 0) ? advance() : run
  if (step === 'presentation') return editorState.presentationActive && !run.editorBefore.presentationActive ? advance() : run
  if (step === 'move-zone') {
    return JSON.stringify(workspace.layout.systemPositions[run.startingZoneId]) !== run.zonePositionBefore ? advance() : run
  }
  if (step === 'route-object') {
    // The placed object belongs to the route, not to the target Zone, so the target stays unchanged.
    return workspace.cluster.routeContents[run.createdRouteId ?? '']?.objects.some(isNew) ? advance() : run
  }
  if (step === 'practice') {
    for (const owner of systems) {
      const planet = owner.objects.find(object => {
        const { placement } = object
        return object.subtype === 'planet' && isNew(object) && placement.kind === 'orbit'
          && owner.orbits.some(orbit => orbit.id === placement.orbitId
            && owner.objects.some(host => host.id === orbit.hostId && host.subtype === 'star'))
      })
      if (planet) return advance({ zoneId: owner.id, hostId: planet.id })
    }
    return run
  }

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
  if (step === 'resize-orbit') {
    return target.orbitId && JSON.stringify(workspace.layout.orbitRadii[target.orbitId]) !== run.orbitRadiiBefore
      ? advance() : run
  }
  if (step === 'move-object') {
    const owner = systems.find(zone => zone.objects.some(object => object.id === target.hostId))
    return owner && objectPosition(workspace, target.hostId) !== run.objectPositionBefore
      ? advance({ zoneId: owner.id, hostId: target.hostId }) : run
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
    if (route) return { ...advance(), createdRouteId: route.id }
  }
  return run
}

const add = '[data-tutorial="add"]'
const dock = '[aria-label="Workspace navigation"]'
const placement = '[aria-label="Placement instructions"]'
const finishAdd = '[aria-label="Done, return to Select"]'
const selectTool = `${dock} [aria-label="Select"]`
const objectsTool = `${dock} [aria-label="Objects"]`
const hierarchyTab = '.workspace-panel-tab[aria-label="Hierarchy"]'
const inspect = '[aria-label="Inspect"]'
const routeSubmit = '#route-session-form button[type="submit"]'

const paletteTargets = (kind: string, family = 'CelestialBody') => [
  `[data-tutorial-add="${kind}"]`, `[data-tutorial-family="${family}"]`, add, dock,
]

export function tutorialInstruction(
  run: TutorialRun,
  tool: TutorialTool,
  routeDraft: TutorialRouteDraft | null,
  zoneName: string,
  objectSelected = true,
  pointer: TutorialPointer = 'mouse',
  selectActive = true,
): TutorialInstruction {
  const instruction = { ...baseInstruction(run, tool, routeDraft, zoneName, pointer, selectActive), cues: tutorialActionCues(run, tool, pointer) }
  if (!objectSelected && ['inspect-object', 'hierarchy', 'object-visibility', 'hierarchy-visibility'].includes(run.steps[run.index]!)) {
    const detour = selectDetour(tool, selectActive)
    const then = 'select an object on the map or in Hierarchy to continue.'
    return { ...instruction,
      description: detour ? detour.then(then) : 'Select an object on the map or in Hierarchy to continue. Expand a Zone in the tree if needed.',
      targets: [...detour ? [detour.control] : [],
        '.continuous-warden-object', '.warden-route-object', '#workspace-hierarchy-panel [role="treeitem"][data-object-id]',
        '#workspace-hierarchy-panel [role="treeitem"][aria-expanded="false"]', hierarchyTab],
      cues: [
        ...detour ? [{ selector: detour.control, description: detour.then(then), gesture: 'click' as const }] : [],
        { selector: '.continuous-warden-object, .warden-route-object, [role="treeitem"][data-object-id]', description: 'Select an object to continue. Its details and visibility will appear in Inspect.', gesture: 'click' },
        { selector: '[role="treeitem"]', description: 'Expand this Zone, then select one of its objects.', gesture: 'click' },
        { selector: '[aria-label="Hierarchy"]', description: 'Open Hierarchy to select an object.', gesture: 'click' },
      ],
    }
  }
  return instruction
}

/**
 * The dock control that brings the Warden back to Select before a selection step: Done while Add places
 * something, Objects while the dock shows annotation tools, and Select from Move. Move still selects an
 * object on click, but only Select offers Shift-click and the selection rectangle, so guides teach Select.
 */
function selectDetour(tool: TutorialTool, selectActive: boolean): { control: string, then: (text: string) => string } | undefined {
  if (tool?.startsWith('annotation')) return { control: objectsTool, then: text => `Choose Objects in the dock to leave annotations, then ${text}` }
  if (tool) return { control: finishAdd, then: text => `Choose Done to leave Add, then ${text}` }
  if (!selectActive) return { control: selectTool, then: text => `Choose Select in the dock, then ${text}` }
}

/** Instructions say what to do; the dock's tool guide owns the full list of gestures for the active tool. */
const toolGuideHint = 'The tool guide (?) lists every gesture.'

function baseInstruction(run: TutorialRun, tool: TutorialTool, routeDraft: TutorialRouteDraft | null, zoneName: string, pointer: TutorialPointer, selectActive: boolean): TutorialInstruction {
  const { target } = run
  const step = run.steps[run.index]
  if (step && step in editorFeatureSteps) return editorFeatureSteps[step as EditorFeatureStep]
  const zone = `.continuous-warden-name-target[data-system-id="${CSS.escape(target.zoneId)}"]`
  const object = `.continuous-warden-object[data-object-id="${CSS.escape(target.hostId ?? '')}"]`
  const orbit = `.continuous-warden-orbit-target[data-orbit-id="${CSS.escape(target.orbitId ?? '')}"]`
  const route = `.cluster-route[data-route-id="${CSS.escape(run.createdRouteId ?? '')}"]`
  const click = pointer === 'touch' ? 'Tap' : 'Click'
  // Drag steps accept Move as well as Select, so they only leave Add or the annotation tools first.
  const leaving = selectDetour(tool, true)

  switch (step) {
    case 'practice':
      return { title: 'Try it yourself', description: 'Add another Planet to an Orbit around a Star of your choice. Use what you have learned; a hint is available if you need it.', targets: ['[role="dialog"]:has([data-tutorial="player-link"], [data-tutorial="player-link-error"]) button[aria-label="Close"]'] }
    case 'practice-complete':
      return { title: 'Ready to build your own maps', description: 'You placed another Planet on a stellar Orbit. You can now build, manipulate, connect and share your map. Every chapter remains available in Help.', targets: [object] }
    case 'resize-orbit':
      return {
        title: tutorialChapters['resize-orbit'],
        description: leaving ? leaving.then('select the highlighted Orbit to show its handles.')
          : `Select the highlighted Orbit, then drag one of its radius handles. Zoom in if the path is hidden. ${toolGuideHint}`,
        targets: leaving ? [leaving.control, orbit] : [
          `[data-orbit-id="${CSS.escape(target.orbitId ?? '')}"][data-orbit-edit-kind="resize"]`,
          orbit, zone, selectTool,
        ],
      }
    case 'move-object':
      return {
        title: tutorialChapters['move-object'],
        description: leaving ? leaving.then('select the highlighted object.')
          : `Select the highlighted object, then drag it. On an Orbit, it moves along the path. Undo reverses the move. ${toolGuideHint}`,
        targets: leaving ? [leaving.control, object] : [object, zone, '[aria-label="Move"]'],
      }
    case 'select-group': {
      // Shift-click and the selection rectangle exist only in Select, so Move also detours to it.
      const detour = selectDetour(tool, selectActive)
      return {
        title: tutorialChapters['select-group'],
        description: detour ? detour.then('select an object in the Zone.')
          : pointer === 'touch'
            ? 'In Select, long-press two objects to add them to the selection. Then drag one of them to move the whole group.'
            : 'In Select, Shift-click a second object, or drag a rectangle across empty space. Then drag one of the selected objects to move the whole group.',
        targets: detour ? [detour.control, object] : [object, zone, selectTool],
      }
    }
    case 'move-zone':
      return {
        title: tutorialChapters['move-zone'],
        description: leaving ? leaving.then('select the Zone by its name.')
          : 'Select the Zone by its name, then drag the name to move the Zone. Its objects, Orbits and Jump Routes follow it.',
        targets: leaving ? [leaving.control, zone] : [zone, selectTool],
      }
    case 'star':
      return {
        title: tutorialChapters.star,
        description: tool === 'star' ? `${click} clear space inside “${zoneName}” to place the Star.`
          : `Open Add, choose Celestial bodies, then Star. Place it in clear space inside “${zoneName}”.`,
        targets: tool === 'star' ? [zone, placement, finishAdd, add] : paletteTargets('star'),
      }
    case 'star-orbit':
    case 'planet-orbit': {
      const host = step === 'star-orbit' ? 'Star' : 'Planet'
      return {
        title: tutorialChapters[step],
        description: tool === 'orbit-size' ? `Move the ${pointer === 'touch' ? 'preview' : 'pointer'} to size the Orbit, then ${click.toLowerCase()} again to confirm it.`
          : tool === 'orbit' ? `${click} the ${host} to center the new Orbit on it. Zoom in if needed.`
            : `Open Add and choose Add Orbit under Orbits, then ${click.toLowerCase()} the ${host} on the map.`,
        targets: tool === 'orbit-size' ? [placement, zone] : tool === 'orbit' ? [object, zone, placement, add] : ['[data-tutorial-add="orbit"]', add, dock],
      }
    }
    case 'planet':
    case 'moon': {
      const label = step === 'planet' ? 'Planet' : 'Moon'
      return {
        title: tutorialChapters[step],
        description: tool === step ? `${click} the Orbit path to place the ${label}. Zoom in if the path is hidden.`
          : `Choose Add → Celestial bodies → ${label}, then place it on the Orbit path.`,
        targets: tool === step ? [orbit, zone, placement, add] : paletteTargets(step),
      }
    }
    case 'zone':
      return {
        title: tutorialChapters.zone,
        description: tool === 'zone' ? `${click} clear Cluster space, outside the other Zone frames and names. Use Fit map to see the whole Cluster.`
          : 'Open Add and choose Add Zone under Cluster. Place it in clear Cluster space.',
        targets: tool === 'zone' ? [placement, finishAdd, add] : ['[data-tutorial-add="zone"]', add, dock],
      }
    case 'resize-zone':
      return {
        title: tutorialChapters['resize-zone'],
        description: leaving ? leaving.then('select the Zone by its name to show its resize handles.')
          : `Select the Zone by its name, then drag one of its corner handles. ${toolGuideHint}`,
        targets: leaving ? [leaving.control, zone] : [
          `[data-system-id="${CSS.escape(run.startingZoneId)}"][data-system-resize-handle]`, zone, selectTool,
        ],
      }
    case 'jump-point':
      return {
        title: tutorialChapters['jump-point'],
        description: tool === 'jump-point'
          ? `Place the Jump Point inside ${run.guide === 'jump-point' ? `“${zoneName}”` : 'one of the two Zones'}. A Jump Point specifies a departure or arrival. A Station is a separate object.`
          : 'Choose Add → Jump Points → Jump Point. Place it in a Zone to use it as an endpoint.',
        targets: tool === 'jump-point' ? [zone, placement, finishAdd, add] : paletteTargets('jump-point', 'JumpPoint'),
      }
    case 'route': {
      if (tool !== 'route' || !routeDraft) {
        return {
          title: tutorialChapters.route,
          description: 'Open Add and choose Add Jump Route under Cluster. A route connects Zones. An endpoint can also have a local Jump Point.',
          targets: ['[data-tutorial-add="route"]', add, dock],
        }
      }
      const fieldPrompt = (description: string, field: string): TutorialInstruction => ({
        title: tutorialChapters.route,
        description,
        targets: [field, '.route-draft-resume button', inspect],
        revealTarget: true,
      })
      const isTutorialZone = (id: string) => id && (!run.addedZoneId || id === run.startingZoneId || id === run.addedZoneId)
      if (!isTutorialZone(routeDraft.fromSystemId)) {
        return fieldPrompt('Choose the departure Zone on the map or under From Zone. Use Resume Jump Route to reopen the form.', '#route-from-system')
      }
      if (routeDraft.destination === 'external') {
        return fieldPrompt('Set Route destination to Known Zone to connect two Zones on the map.', '#route-destination')
      }
      if (!isTutorialZone(routeDraft.toSystemId)) {
        return fieldPrompt('Choose the arrival Zone on the map or under To Zone. Use Resume Jump Route to reopen the form.', '#route-to-system')
      }
      if (!target.jumpPointId) {
        return fieldPrompt('Choose Create Jump Route to connect the two Zones. You can also attach an existing Jump Point in its Zone’s endpoint field.', routeSubmit)
      }
      const from = routeDraft.fromSystemId === target.zoneId
      if (!from && routeDraft.toSystemId !== target.zoneId) {
        return fieldPrompt(`Set From Zone to “${zoneName}”, which contains the Jump Point for this tutorial.`, '#route-from-system')
      }
      const selectedPoint = from ? routeDraft.fromPointId : routeDraft.toPointId
      if (selectedPoint === target.jumpPointId) {
        return fieldPrompt('Choose Create Jump Route to save the route with this Jump Point.', routeSubmit)
      }
      return fieldPrompt(
        `Choose the Jump Point under ${from ? 'From Jump Point' : 'To Jump Point'}. It belongs to “${zoneName}”.`,
        from ? '#route-from-point' : '#route-to-point',
      )
    }
    case 'annotation':
      return {
        title: 'Add an annotation',
        description: tool === 'annotation-label' ? 'Enter a label for the rectangle in Inspect, then choose Save annotation.'
          : tool === 'annotation-save' ? 'Choose Save annotation to keep the rectangle on the map.'
          : tool === 'annotation-placement' ? `${click} two opposite corners on the map to draw the rectangle.`
          : 'Choose Annotations in the dock, open Add annotation, and choose Rectangle.',
        targets: tool === 'annotation-label' ? ['#annotation-label', '[data-tutorial="annotation-save"]', inspect]
          : tool === 'annotation-save' ? ['[data-tutorial="annotation-save"]', inspect]
          : tool === 'annotation-placement' ? ['[data-tutorial="annotation-placement"]', dock]
          : ['[data-tutorial-add="annotation-rectangle"]', '[data-tutorial="annotation-add"]', `${dock} [aria-label="Annotations"]`],
      }
    case 'annotation-complete':
      return {
        title: run.completed === 'annotation' ? 'Your annotation is saved' : 'Annotation tools',
        description: 'Select the rectangle and open Inspect to edit it or choose Private or Shared. Use Add annotation to try other shapes or place text.',
        targets: ['[aria-label="Annotation details"]', '[data-tutorial="annotation-add"]'],
      }
    case 'route-object': {
      // Arriving from the route step, the guide first confirms the connection it just made.
      const connected = run.completed === 'route' ? 'Your Zones are connected. ' : ''
      return {
        title: tutorialChapters['route-object'],
        description: placesObject(tool)
          ? `${connected}${click} the highlighted Jump Route to place the object along it. It keeps its place on the route until you move or detach it.`
          : `${connected}Place a vessel in transit on the Jump Route: open Add, then choose Vessels → Vessel.`,
        targets: placesObject(tool) ? [route, placement, finishAdd] : paletteTargets('vessel', 'Vessel'),
      }
    }
    default:
      return {
        title: 'Chapter complete',
        description: 'Open Help any time to try another chapter.',
        targets: [add, dock],
      }
  }
}
