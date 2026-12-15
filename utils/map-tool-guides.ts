import type { AnnotationKind } from '../domain/map-annotations'
import type { MapInteractionMode } from '../composables/editor-workflows/types'

/** Help sections, in reading order. Help renders these titles and the tool guide links to their anchors. */
export const mapHelpSections = {
  tutorials: 'Tutorials',
  start: 'Getting started',
  navigation: 'Navigation',
  objects: 'Objects and Orbits',
  routes: 'Jump Routes',
  annotations: 'Annotations',
  sharing: 'Player sharing',
  files: 'Files and recovery',
  sessions: 'Encounters',
  settings: 'Settings and Fields',
  shortcuts: 'History and shortcuts',
} as const

export type MapHelpSection = keyof typeof mapHelpSections
export type MapGuidePointer = 'mouse' | 'touch'

/** One row of a tool guide: the input to perform and what it does. */
export interface MapGesture {
  input: string
  effect: string
  /** Zero-based step of a multi-step gesture sequence; rows without a step apply throughout. */
  step?: number
}

export type MapGestures = Readonly<Record<MapGuidePointer, readonly MapGesture[]>>

export type MapToolGuideId =
  | 'select' | 'move' | 'annotate' | 'move-annotation'
  | 'add-object' | 'add-orbit' | 'add-zone' | 'add-route'
  | 'draw-text' | 'draw-line' | 'draw-rectangle' | 'draw-circle' | 'draw-polygon'

export interface MapToolGuide {
  id: MapToolGuideId
  title: string
  /** One sentence describing what the tool is for; also used by dock tooltips. */
  summary: string
  gestures: MapGestures
  help: MapHelpSection
}

/** Map navigation that applies whichever tool is active. */
export const mapNavigationGestures: MapGestures = {
  mouse: [
    { input: 'Right-drag', effect: 'Pan the map' },
    { input: 'Wheel', effect: 'Zoom in or out' },
    { input: 'Arrow keys', effect: 'Pan the focused map' },
  ],
  touch: [
    { input: 'Drag empty space', effect: 'Pan the map' },
    { input: 'Pinch', effect: 'Zoom in or out' },
  ],
}

const mapToolGuides: Readonly<Record<MapToolGuideId, MapToolGuide>> = {
  'select': {
    id: 'select',
    title: 'Select',
    summary: 'Select and inspect objects, Orbits, Zones and Routes.',
    help: 'objects',
    gestures: {
      mouse: [
        { input: 'Click', effect: 'Select and inspect' },
        { input: 'Shift-click', effect: 'Add to or remove from the group' },
        { input: 'Drag empty space', effect: 'Select an area' },
        { input: 'Drag a selection', effect: 'Move the selected group' },
        { input: 'Right-click', effect: 'Open the item menu' },
      ],
      touch: [
        { input: 'Tap', effect: 'Select and inspect' },
        { input: 'Long-press', effect: 'Add to or remove from the group' },
        { input: 'Drag a selection', effect: 'Move the selected group' },
      ],
    },
  },
  'move': {
    id: 'move',
    title: 'Move',
    summary: 'Drag map items to a new position without selecting them first.',
    help: 'objects',
    gestures: {
      mouse: [
        { input: 'Drag an object', effect: 'Move it, across Zones or onto a Route' },
        { input: 'Drag an Orbit center', effect: 'Attach it to an object' },
        { input: 'Drag empty space', effect: 'Pan the map' },
      ],
      touch: [
        { input: 'Drag an object', effect: 'Move it, across Zones or onto a Route' },
        { input: 'Drag an Orbit center', effect: 'Attach it to an object' },
      ],
    },
  },
  'annotate': {
    id: 'annotate',
    title: 'Select annotations',
    summary: 'Select and inspect map annotations.',
    help: 'annotations',
    gestures: {
      mouse: [
        { input: 'Click', effect: 'Select and inspect' },
        { input: 'Shift-click', effect: 'Add to or remove from the group' },
        { input: 'Drag empty space', effect: 'Select an area' },
        { input: 'Drag a selection', effect: 'Move the selected group' },
        { input: 'Right-click', effect: 'Change visibility' },
      ],
      touch: [
        { input: 'Tap', effect: 'Select and inspect' },
        { input: 'Long-press', effect: 'Add to or remove from the group' },
        { input: 'Drag a selection', effect: 'Move the selected group' },
      ],
    },
  },
  'move-annotation': {
    id: 'move-annotation',
    title: 'Move annotations',
    summary: 'Drag annotations without selecting them first.',
    help: 'annotations',
    gestures: {
      mouse: [
        { input: 'Drag a mark', effect: 'Move the annotation' },
        { input: 'Drag empty space', effect: 'Pan the map' },
      ],
      touch: [{ input: 'Drag a mark', effect: 'Move the annotation' }],
    },
  },
  'add-object': {
    id: 'add-object',
    title: 'Add object',
    summary: 'Place objects of the chosen type, one per click.',
    help: 'objects',
    gestures: {
      mouse: [
        { input: 'Click', effect: 'Place one in a Zone or on a Route' },
        { input: 'Enter', effect: 'Place at the focused item or view center' },
        { input: 'A', effect: 'Change the type' },
        { input: 'Esc', effect: 'Return to Select' },
      ],
      touch: [
        { input: 'Tap', effect: 'Place one in a Zone or on a Route' },
        { input: 'Done', effect: 'Return to Select' },
      ],
    },
  },
  'add-orbit': {
    id: 'add-orbit',
    title: 'Add Orbit',
    summary: 'Draw an Orbit from its center, then confirm its size.',
    help: 'objects',
    gestures: {
      mouse: [
        { input: 'Click', effect: 'Center on an object or empty point', step: 0 },
        { input: 'Click', effect: 'Confirm the previewed size', step: 1 },
        { input: 'Esc', effect: 'Undo the current step' },
      ],
      touch: [
        { input: 'Tap', effect: 'Center on an object or empty point', step: 0 },
        { input: 'Tap', effect: 'Confirm the previewed size', step: 1 },
        { input: 'Done', effect: 'Return to Select' },
      ],
    },
  },
  'add-zone': {
    id: 'add-zone',
    title: 'Add Zone',
    summary: 'Place a new Zone in clear Cluster space.',
    help: 'objects',
    gestures: {
      mouse: [
        { input: 'Click', effect: 'Place the Zone in clear space' },
        { input: 'Enter', effect: 'Place at the view center' },
        { input: 'Esc', effect: 'Return to Select' },
      ],
      touch: [
        { input: 'Tap', effect: 'Place the Zone in clear space' },
        { input: 'Done', effect: 'Return to Select' },
      ],
    },
  },
  'add-route': {
    id: 'add-route',
    title: 'Add Jump Route',
    summary: 'Connect two Zones with a Jump Route.',
    help: 'routes',
    gestures: {
      mouse: [
        { input: 'Click a Zone', effect: 'Choose the origin', step: 0 },
        { input: 'Click a Zone', effect: 'Choose the destination', step: 1 },
        { input: 'Esc', effect: 'Return to Select' },
      ],
      touch: [
        { input: 'Tap a Zone', effect: 'Choose the origin', step: 0 },
        { input: 'Tap a Zone', effect: 'Choose the destination', step: 1 },
        { input: 'Done', effect: 'Return to Select' },
      ],
    },
  },
  'draw-text': {
    id: 'draw-text',
    title: 'Text',
    summary: 'Anchor a text note on the map.',
    help: 'annotations',
    gestures: twoPointGestures(['Anchor the note'], 'Cancel the note'),
  },
  'draw-line': {
    id: 'draw-line',
    title: 'Line',
    summary: 'Draw a straight line between two points.',
    help: 'annotations',
    gestures: twoPointGestures(['Set the start point', 'Set the end point'], 'Cancel the line'),
  },
  'draw-rectangle': {
    id: 'draw-rectangle',
    title: 'Rectangle',
    summary: 'Draw a rectangle from two opposite corners.',
    help: 'annotations',
    gestures: twoPointGestures(['Set the first corner', 'Set the opposite corner'], 'Cancel the rectangle'),
  },
  'draw-circle': {
    id: 'draw-circle',
    title: 'Circle',
    summary: 'Draw a circle from its center and edge.',
    help: 'annotations',
    gestures: twoPointGestures(['Set the center', 'Set the edge'], 'Cancel the circle'),
  },
  'draw-polygon': {
    id: 'draw-polygon',
    title: 'Polygon',
    summary: 'Draw an area from three or more vertices.',
    help: 'annotations',
    gestures: {
      mouse: [
        { input: 'Click', effect: 'Add a vertex' },
        { input: 'Click the first vertex', effect: 'Close the polygon' },
        { input: 'Undo point', effect: 'Remove the last vertex' },
        { input: 'Esc', effect: 'Cancel the polygon' },
      ],
      touch: [
        { input: 'Tap', effect: 'Add a vertex' },
        { input: 'Tap the first vertex', effect: 'Close the polygon' },
        { input: 'Undo point', effect: 'Remove the last vertex' },
      ],
    },
  },
}

function twoPointGestures(effects: readonly string[], cancel: string): MapGestures {
  return {
    mouse: [...effects.map((effect, step) => ({ input: 'Click', effect, step })), { input: 'Esc', effect: cancel }],
    touch: effects.map((effect, step) => ({ input: 'Tap', effect, step })),
  }
}

/** Live editor state that decides which tool the guide describes. */
export interface MapToolGuideState {
  mapMode: MapInteractionMode
  /** An armed creation intent, which takes precedence over the map mode. */
  add?:
    | { kind: 'object'; typeLabel: string }
    | { kind: 'orbit'; sizing: boolean }
    | { kind: 'zone' }
    | { kind: 'route'; choosingDestination: boolean }
    | null
  /** An unfinished annotation drawing and the number of points already placed. */
  drawing?: { kind: AnnotationKind; points: number } | null
}

export interface ResolvedMapToolGuide {
  guide: MapToolGuide
  /** The title shown for this use of the tool, such as the armed object type. */
  title: string
  /** Current step of a multi-step tool, or null when every row applies. */
  step: number | null
}

/** Chooses the guide for the current tool and, for multi-step tools, the step in progress. */
export function resolveMapToolGuide(state: MapToolGuideState): ResolvedMapToolGuide {
  const drawing = state.drawing
  if (drawing) {
    const id: MapToolGuideId = drawing.kind === 'polyline' ? 'draw-polygon' : `draw-${drawing.kind}`
    const guide = mapToolGuides[id]
    const steps = stepCount(guide)
    return { guide, title: guide.title, step: steps ? Math.min(drawing.points, steps - 1) : null }
  }
  const add = state.add
  if (add?.kind === 'object') {
    return { guide: mapToolGuides['add-object'], title: `Add ${add.typeLabel}`, step: null }
  }
  if (add?.kind === 'orbit') return { guide: mapToolGuides['add-orbit'], title: 'Add Orbit', step: add.sizing ? 1 : 0 }
  if (add?.kind === 'zone') return { guide: mapToolGuides['add-zone'], title: 'Add Zone', step: null }
  if (add?.kind === 'route') {
    return { guide: mapToolGuides['add-route'], title: 'Add Jump Route', step: add.choosingDestination ? 1 : 0 }
  }
  const guide = mapToolGuides[guideIdForMode(state.mapMode)]
  return { guide, title: guide.title, step: null }
}

/** The guide for a dock mode button, independent of any armed creation intent. */
export function mapModeGuide(mode: MapInteractionMode): MapToolGuide {
  return mapToolGuides[guideIdForMode(mode)]
}

function guideIdForMode(mode: MapInteractionMode): MapToolGuideId {
  switch (mode) {
    case 'move': return 'move'
    case 'annotate': return 'annotate'
    case 'move-annotation': return 'move-annotation'
    default: return 'select'
  }
}

function stepCount(guide: MapToolGuide): number {
  return new Set(guide.gestures.mouse.flatMap(gesture => gesture.step ?? [])).size
}
