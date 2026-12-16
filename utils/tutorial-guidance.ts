import type { InspectedMapTarget } from '../stores/editor-ui'
import type { TutorialPointer, TutorialRun, TutorialTool } from './editor-tutorial'

export type TutorialGesture = 'click' | 'drag' | 'resize' | 'rectangle'
export interface TutorialCue {
  selector: string
  description: string
  gesture?: TutorialGesture
}
export interface TutorialProgress {
  label: string
  step: number
  total: number
  chapters?: readonly string[]
  chapter?: number
}

const chapters = [
  { label: 'Build', steps: ['star', 'star-orbit', 'planet', 'planet-orbit', 'moon'] },
  { label: 'Manipulate', steps: ['resize-orbit', 'move-object', 'select-group', 'resize-zone', 'move-zone'] },
  { label: 'Connect', steps: ['zone', 'jump-point', 'route', 'route-object'] },
  { label: 'Share', steps: ['inspect-object', 'hierarchy', 'object-visibility', 'hierarchy-visibility', 'backup', 'player-preview', 'player-link', 'presentation', 'practice', 'practice-complete'] },
]

export function tutorialProgress(run: TutorialRun): TutorialProgress {
  const step = run.steps[run.index]!
  if (run.guide !== 'stellar-system') return { label: 'Guide', step: run.index + 1, total: run.steps.length }
  const chapter = chapters.findIndex(chapter => chapter.steps.includes(step))
  const group = chapters[chapter]!
  return { label: group.label, step: group.steps.indexOf(step) + 1, total: group.steps.length,
    chapters: chapters.map(chapter => chapter.label), chapter }
}

/** Supplies a camera destination without selecting or editing that entity. */
const nonObjectTools: ReadonlySet<TutorialTool> = new Set<TutorialTool>([
  'orbit', 'orbit-size', 'zone', 'route', 'annotations', 'annotation-placement', 'annotation-label', 'annotation-save',
])
/** Whether Add is placing a catalogue object, which can then land in a Zone or on a Jump Route. */
export const placesObject = (tool: TutorialTool): boolean => tool !== null && !nonObjectTools.has(tool)

export function tutorialCameraTarget(run: TutorialRun): InspectedMapTarget | undefined {
  const step = run.steps[run.index]
  const { zoneId: systemId, hostId, orbitId } = run.target
  if (step === 'zone' || step === 'route' || step === 'move-zone') return { kind: 'cluster' }
  if (step === 'route-object' && run.createdRouteId) return { kind: 'route', routeId: run.createdRouteId }
  if ((step === 'star-orbit' || step === 'planet-orbit' || step === 'move-object') && hostId) {
    return { kind: 'object', systemId, objectId: hostId }
  }
  if ((step === 'planet' || step === 'moon' || step === 'resize-orbit') && orbitId) {
    return { kind: 'orbit', systemId, orbitId }
  }
  if (['star', 'jump-point', 'resize-zone', 'select-group', 'annotation', 'practice'].includes(step ?? '')) return { kind: 'system', systemId }
}

export function tutorialActionCues(run: TutorialRun, tool: TutorialTool, pointer: TutorialPointer = 'mouse'): TutorialCue[] {
  const step = run.steps[run.index]
  const click = pointer === 'touch' ? 'Tap' : 'Click'
  const id = (value?: string) => CSS.escape(value ?? '')
  const object = `.continuous-warden-object[data-object-id="${id(run.target.hostId)}"]`
  const orbit = `.continuous-warden-orbit-target[data-orbit-id="${id(run.target.orbitId)}"]`
  const zone = `.continuous-warden-name-target[data-system-id="${id(run.target.zoneId)}"]`
  const cue = (selector: string, description: string, gesture?: TutorialGesture): TutorialCue => ({ selector, description, gesture })
  const cues: TutorialCue[] = [
    cue('[aria-label="Done, return to Select"]', 'You are still placing elements. Choose Done to finish placement.', 'click'),
    cue('[aria-label="Select"]', 'Choose Select to select and edit map elements.', 'click'),
    cue('[aria-label="Objects"]', 'Switch the dock back to map objects to select and edit them.', 'click'),
    cue('[data-tutorial="add"]', 'Open Add to choose what to place.', 'click'),
    cue('[data-tutorial-family]', 'Open this category to find the object type.', 'click'),
    cue('[data-tutorial-add]', 'Choose this tool to begin placement.', 'click'),
  ]
  if (step === 'practice') cues.unshift(cue('[aria-label="Close"]', 'Close the player-link dialog, then try adding another Planet to a stellar Orbit.', 'click'))
  if (step === 'resize-orbit') cues.unshift(
    cue('[data-orbit-edit-kind="resize"]', 'Drag this handle outward to enlarge the Orbit.', 'resize'),
    cue(orbit, 'Select this Orbit to reveal its resize handles.', 'click'),
  )
  if (step === 'move-object') cues.unshift(
    cue(`${object}[aria-pressed="true"]`, 'Drag the selected object to move it. Undo reverses the move.', 'drag'),
    cue(object, 'Select this object first, then drag it.', 'click'),
  )
  if (step === 'select-group') cues.unshift(
    cue(`${object}[aria-pressed="true"]`, pointer === 'touch' ? 'Long-press another object to add it to the selection.'
      : 'Shift-click another object, or drag a rectangle across empty space, to select a group.'),
    cue(object, `${click} this object to start the selection.`, 'click'),
  )
  if (step === 'move-zone') cues.unshift(cue(`${zone}`, 'Select the Zone name, then drag it to move the whole Zone.', 'drag'))
  if (step === 'route-object') cues.unshift(
    ...placesObject(tool) ? [cue('.cluster-route', `${click} the Jump Route to place the object along it.`, 'click')] : [],
    cue('[data-tutorial-family="Vessel"]', 'Open Vessels to find the Vessel type.', 'click'),
    cue('[data-tutorial="add"]', `${run.completed === 'route' ? 'Your Zones are connected. ' : ''}Open Add to place a vessel in transit on the Jump Route.`, 'click'),
  )
  if (step === 'resize-zone') cues.unshift(
    cue('[data-system-resize-handle]', 'Drag this corner to resize the Zone frame.', 'resize'),
    cue(zone, 'Select the Zone name to reveal its corner handles.', 'click'),
  )
  if ((step === 'star-orbit' || step === 'planet-orbit') && tool !== 'orbit-size') cues.unshift(cue(object, `${click} this object to center the new Orbit on it.`, 'click'))
  if (step === 'planet' || step === 'moon') cues.unshift(cue(orbit, `${click} this Orbit to place the ${step === 'planet' ? 'Planet' : 'Moon'} on its path.`, 'click'))
  if (step === 'annotation') cues.unshift(
    cue('#annotation-label', 'Enter a short label for your rectangle.'),
    cue('[data-tutorial="annotation-save"]', 'Save the annotation to keep it on your map.', 'click'),
    cue('[data-tutorial="annotation-placement"]', `${click} two opposite corners to draw a rectangle.`, 'rectangle'),
    cue('[data-tutorial="annotation-add"]', 'Open Add to choose a shape.', 'click'),
    cue('[aria-label="Annotations"]', 'Switch the dock to annotation tools.', 'click'),
  )
  if (step === 'inspect-object') cues.unshift(
    cue('[aria-label="Edit map object"]', 'Choose Edit to change the selected object.', 'click'),
    cue('[data-tutorial="object-apply"]', 'Change a detail, such as the name, then Apply changes to save it. Discard changes cancels the edit. Either one continues.', 'click'),
  )
  if (step === 'hierarchy') cues.unshift(
    cue('[role="treeitem"][aria-selected="false"][data-object-id]', 'Select another object in the tree to continue. The map and Inspect follow your selection.', 'click'),
    cue('[role="treeitem"][aria-expanded="false"]', 'Expand this Zone to see its objects, then select one.', 'click'),
  )
  if (step === 'object-visibility') cues.unshift(
    cue('[aria-label="Current player visibility"]', 'Choose another level to continue: Hidden, Unknown presence, Known type or Revealed. It applies immediately; the parent Zone must also be Revealed.'),
  )
  if (step === 'hierarchy-visibility') cues.unshift(
    cue('button[aria-haspopup="menu"]', 'Open the selected object’s actions.', 'click'),
    cue('[role="menuitem"]', 'Open Change Visibility.', 'click'),
    cue('[role="menu"]:has([role="menuitemcheckbox"])', 'Choose another visibility level to continue.'),
  )
  if (step === 'backup') cues.unshift(
    cue('[aria-label="Map files"]', 'Open Map files. Your edits are already saved automatically in this browser.', 'click'),
    cue('[role="menuitem"]:has([data-workspace-map-files-item="download"])', 'Open Download or back up.', 'click'),
    cue('[role="menuitem"]:has([data-workspace-map-files-item="private-cluster-json"])', 'Download the full editable map as a backup to continue. Import or restore can reopen it later.', 'click'),
  )
  if (step === 'player-preview' || step === 'player-link') cues.unshift(
    cue('[aria-label="Players"]', 'Open Players to preview or share what players can see.', 'click'),
    cue('[role="menuitem"]:has([data-workspace-map-files-item="preview-player-view"])', 'Open the player preview to check what is visible.', 'click'),
    cue('[aria-label="Warden-side player preview"]', 'This is what players can see. Hidden content and GM notes stay private. Close the preview when you are ready.'),
    cue('[aria-label="Close player preview"]', 'Close the preview to continue.', 'click'),
    cue('[data-tutorial="player-link-error"]', 'The link could not be generated. Read the error here; if nothing is public, reveal a Zone and try again.'),
    cue('[role="menuitem"]:has([data-workspace-map-files-item="generate"])', 'Generate a player link from the current published map to continue.', 'click'),
  )
  if (step === 'presentation') cues.unshift(
    cue('[data-tutorial="player-link"]', 'Copy this snapshot link for your players, then close the dialog. Generate a new link after changing what you share.'),
    cue('[aria-label="Players"]', 'Open Players to start a live presentation.', 'click'),
    cue('[role="menuitem"]:has([data-workspace-map-files-item="start-presentation"])', 'Start presentation to continue: a player window follows your map. Move it to the screen your players see.', 'click'),
    cue('[role="menuitem"]:has([data-workspace-map-files-item="frame-element"])', 'Show the selected element in the player window.', 'click'),
  )
  cues.push(
    cue('[aria-label="Inspect"]', 'Open Inspect to see the selected object’s details.', 'click'),
    cue('[aria-label="Hierarchy"]', 'Open Hierarchy to find the selected object in the tree.', 'click'),
  )
  if (tool === 'star' || tool === 'jump-point') cues.unshift(cue(zone, `${click} clear space inside this Zone to place the ${tool === 'star' ? 'Star' : 'Jump Point'}.`))
  return cues
}
