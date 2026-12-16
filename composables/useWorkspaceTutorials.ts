import { onScopeDispose, shallowRef, watch, type Ref } from 'vue'
import type { LocalWorkspace } from '../domain/workspace'
import {
  advanceTutorial, beginTutorial, positionTutorial, tutorialInstruction,
  type TutorialGuide, type TutorialPointer, type TutorialRouteDraft, type TutorialTarget, type TutorialTool,
} from '../utils/editor-tutorial'
import { tutorialAddTarget, useTutorialPopover, type TutorialPrompt } from './useTutorialPopover'
import { contextualTutorials } from '../utils/editor-feature-tutorial'
import { tutorialCameraTarget, tutorialProgress } from '../utils/tutorial-guidance'
import type { InspectedMapTarget } from '../stores/editor-ui'

const tipContent = {
  inspect: {
    title: 'Inspect and edit an object',
    description: 'Select an object on the map or in Hierarchy and open Inspect. Choose Edit to change it, then Apply changes or Discard changes.',
    targets: ['[aria-label="Edit map object"]', '[aria-label="Inspect"]', '[aria-label="Object inspector"]'],
  },
  move: {
    title: 'Adjust an Orbit',
    description: 'Select an Orbit to see the handles. The horizontal and vertical handles change its radius. The separate rotation handle turns the path around its center.',
    targets: ['[data-orbit-edit-kind="resize"]', '[aria-label="Move"]'],
  },
  playback: {
    title: 'Preview orbital motion',
    description: 'Adjust the playback speed or pause. In an object’s Inspector, Static holds its position on the Orbit. Playback previews motion and keeps the saved layout.',
    targets: ['[aria-label="Orbital animation"]'],
  },
  visibility: {
    title: 'Control what players see',
    description: 'Hidden withholds an object, Unknown presence shows an anonymous marker, Known type shows its type, and Revealed shows its name. Check Preview player view to see the applied result.',
    targets: ['[aria-label="Current player visibility"]', '[aria-label="Draft visibility"]', '[aria-label="Configured visibility"]', '#route-player-shared', '[aria-label="Inspect"]'],
  },
  annotations: {
    title: 'Draw and edit annotations',
    description: 'Place text, draw shapes, and choose what players can see.',
    targets: ['[aria-label="Annotations"]'],
  },
  encounters: contextualTutorials.encounters[0],
  fields: contextualTutorials.fields[0],
  discoveries: contextualTutorials.discoveries[0],
  search: contextualTutorials.search[0],
  filters: contextualTutorials.filters[0],
} satisfies Record<string, TutorialPrompt>

/** Tips that stay beside the dialog or panel they explain and step through its own instructions. */
type ContextTip = keyof typeof contextualTutorials
const contextLabels: Record<ContextTip, string> = {
  encounters: 'Encounters', fields: 'Fields', discoveries: 'Discoveries', search: 'Search', filters: 'Filters',
}
const isContextTip = (tip: TutorialTip | undefined): tip is ContextTip => tip !== undefined && tip in contextLabels

export type TutorialTip = keyof typeof tipContent
export const tutorialTips = (Object.keys(tipContent) as TutorialTip[]).map(id => ({
  id, label: tipContent[id].title,
}))

export type TutorialRequest =
  | { guide: TutorialGuide; target?: TutorialTarget }
  | { tip: TutorialTip; visibility?: VisibilityTipContext }

export type VisibilityTipContext = 'object-edit' | 'zone-edit' | 'route-edit' | 'route'
const visibilityNotes: Record<VisibilityTipContext, string> = {
  'object-edit': 'Player visibility applies immediately, without Apply changes. Revealed objects can show Player text. GM notes stay private.',
  'zone-edit': 'Visibility changes take effect after Apply changes. A Zone must be Revealed before its objects can appear in the player chart.',
  'route-edit': 'Shared routes appear when at least one endpoint Zone is present. Private withholds the route. Apply the edit, then check Preview player view.',
  route: 'Shared routes appear when at least one endpoint Zone is present. Private withholds the route. Check Preview player view to see the applied result.',
}

const seenKey = 'ttrpg-cluster-control:tutorial-tips'
type TutorialRun = ReturnType<typeof beginTutorial>

export interface TutorialInvitation {
  title: string
  description?: string
  label: string
  actionLabel?: string
  start: () => void
}

/** Coordinates transient guides against committed editor state and browser-local invitations. */
export function useWorkspaceTutorials({ workspace, tool, routeDraft, objectEditing, objectSelected, selectedObjectCount, pointer, frameTarget, focusFallback, editorOwnsEscape, openHelp }: {
  workspace: Readonly<Ref<LocalWorkspace | null>>
  tool: () => TutorialTool
  routeDraft: () => TutorialRouteDraft | null
  objectEditing: () => boolean
  objectSelected: () => boolean
  /** Objects in the current map selection; a group selection completes its chapter without changing saved data. */
  selectedObjectCount: () => number
  /** The primary pointer, so instructions say tap or click like the tool guide. */
  pointer: () => TutorialPointer
  frameTarget: (target: InspectedMapTarget) => boolean
  focusFallback: () => HTMLElement | null
  editorOwnsEscape: () => boolean
  openHelp: () => void
}) {
  const editorState = () => ({ selectedObjectCount: selectedObjectCount() })
  const seen = new Set<TutorialTip>()
  const invitation = shallowRef<TutorialInvitation>()
  const stepsVisited = new Map<number, TutorialRun>()
  let run: TutorialRun | undefined
  let showingTip: TutorialTip | undefined
  let inspectVisibility = false
  let contextIndex = 0
  let invitationTimer: number | undefined
  let lastPrompt = ''
  let framedStep = ''
  let cameraFrame = 0
  let practiceHint = false
  function cancelCamera() {
    if (cameraFrame) window.cancelAnimationFrame(cameraFrame)
    cameraFrame = 0
    window.removeEventListener('pointerdown', cancelCamera, true)
    window.removeEventListener('wheel', cancelCamera, true)
    window.removeEventListener('keydown', cancelCamera, true)
  }
  function frameAction(current: TutorialRun) {
    const target = tutorialCameraTarget(current)
    const key = JSON.stringify([current.index, target])
    if (key === framedStep) return
    cancelCamera()
    framedStep = key
    if (!target) return
    // Let the applied edit and its gesture settle. Real navigation cancels pending framing.
    let attempts = 0
    const frame = () => {
      cameraFrame = 0
      if (frameTarget(target) || ++attempts >= 30) cancelCamera()
      else cameraFrame = window.requestAnimationFrame(frame)
    }
    window.addEventListener('pointerdown', cancelCamera, true)
    window.addEventListener('wheel', cancelCamera, { capture: true, passive: true })
    window.addEventListener('keydown', cancelCamera, true)
    cameraFrame = window.requestAnimationFrame(() => { cameraFrame = window.requestAnimationFrame(frame) })
  }
  const popover = useTutorialPopover(focusFallback, editorOwnsEscape, () => {
    cancelCamera()
    framedStep = ''
    practiceHint = false
    run = undefined
    stepsVisited.clear()
    showingTip = undefined
    lastPrompt = ''
  })

  function removeInvitation() {
    if (invitationTimer !== undefined) window.clearTimeout(invitationTimer)
    invitationTimer = undefined
    invitation.value = undefined
  }

  function invite(offer: TutorialInvitation) {
    removeInvitation()
    invitation.value = offer
    invitationTimer = window.setTimeout(removeInvitation, 15_000)
  }

  function dismiss(restoreFocus = true) {
    removeInvitation()
    popover.dismiss(restoreFocus)
  }

  function paintRun(focusEditor = false) {
    if (!run || !workspace.value) return
    if (run.steps[run.index] === 'inspect-object') markOffered('inspect')
    if (run.steps[run.index] === 'object-visibility') markOffered('visibility')
    const { target } = run
    const zone = workspace.value.cluster.systems.find(zone => zone.id === target.zoneId)
    const needsObject = ['inspect-object', 'hierarchy', 'object-visibility', 'hierarchy-visibility'].includes(run.steps[run.index]!)
    const noObjects = needsObject && !workspace.value.cluster.systems.some(zone => zone.objects.length)
      && !Object.values(workspace.value.cluster.routeContents).some(route => route.objects.length)
    const unavailable = noObjects || run.guide !== 'annotations' && (!zone
      || (target.hostId && !zone.objects.some(object => object.id === target.hostId))
      || (target.orbitId && !zone.orbits.some(orbit => orbit.id === target.orbitId))
      || (target.jumpPointId && !zone.objects.some(object => object.id === target.jumpPointId)))
    const instruction = unavailable ? {
      title: 'A tutorial target is missing',
      description: noObjects ? 'Your map has no objects yet. Open Help and choose Place a Star, then return to this guide.'
        : 'Choose an existing target or start its creation chapter from Help.',
      targets: [tutorialAddTarget],
    } : tutorialInstruction(run, tool(), routeDraft(), zone?.name ?? '', objectSelected(), pointer())
    const practice = run.steps[run.index] === 'practice'
    if (practice && practiceHint) {
      instruction.description = 'Choose Add → Celestial bodies → Planet, then click an Orbit around a Star. If you skipped construction, the Star and Orbit chapters in Help can create the prerequisites.'
      instruction.targets = [...instruction.targets, tutorialAddTarget]
      instruction.cues = instruction.cues?.filter(cue => cue.selector === '[aria-label="Close"]')
    }
    const lastStep = run.index === run.steps.length - 1
    const routeStep = run.steps[run.index] === 'route'
    const completedRouteId = stepsVisited.get(run.index + 1)?.createdRouteId
    const canAdvance = !routeStep || workspace.value.cluster.routes.some(route => route.id === completedRouteId)
    const key = JSON.stringify([run.index, instruction, canAdvance, practiceHint])
    if (key === lastPrompt) return
    lastPrompt = key
    const action = unavailable ? { label: 'Open Help', run: () => {
        dismiss(false)
        openHelp()
      } } : lastStep || practice ? { label: 'Finish', run: () => dismiss() }
        : canAdvance ? { label: 'Next', run: () => navigateRun(1) } : undefined
    const back = run.index > 0 ? () => navigateRun(-1) : undefined
    if (!unavailable) frameAction(run)
    void popover.show({ ...instruction, action, back, progress: tutorialProgress(run),
      secondaryAction: practice && !practiceHint ? { label: 'Hint', run: () => { practiceHint = true; paintRun() } } : undefined,
    }, focusEditor)
  }

  function navigateRun(direction: -1 | 1) {
    if (!run || !workspace.value) return
    const index = run.index + direction
    if (index < 0 || index >= run.steps.length) return
    stepsVisited.set(run.index, run)
    run = positionTutorial(stepsVisited.get(index) ?? run, workspace.value, index, editorState())
    practiceHint = false
    paintRun()
  }

  function visibilityPrompt(visibility?: VisibilityTipContext) {
    const tip = tipContent.visibility
    const note = visibility ? visibilityNotes[visibility] : ''
    return {
      ...tip,
      description: visibility === 'route' || visibility === 'route-edit' ? note
        : [tip.description, note].filter(Boolean).join(' '),
      targets: [...tip.targets, tutorialAddTarget],
    }
  }

  function paintInspect() {
    const showVisibility = (show: boolean) => {
      inspectVisibility = show
      paintInspect()
    }
    if (inspectVisibility) markOffered('visibility')
    void popover.show(inspectVisibility ? {
      ...visibilityPrompt(objectEditing() ? 'object-edit' : undefined),
      back: () => showVisibility(false),
      action: { label: 'Done', run: () => dismiss() },
    } : {
      ...tipContent.inspect,
      action: { label: 'Next', run: () => showVisibility(true) },
    })
  }

  function paintMove(undo: boolean) {
    void popover.show(undo ? {
      title: 'Find Undo in the map toolbar',
      description: 'Use Undo in the Edit history group to reverse the applied Orbit edit. Tools → History lists recent edits so you can step back several at once.',
      targets: ['[aria-label="Edit history"]', tutorialAddTarget],
      back: () => paintMove(false),
      action: { label: 'Done', run: () => dismiss() },
    } : {
      ...tipContent.move,
      action: { label: 'Next', run: () => paintMove(true) },
    })
  }

  function paintContext() {
    if (!isContextTip(showingTip)) return
    const steps: readonly TutorialPrompt[] = contextualTutorials[showingTip]
    const move = (offset: number) => {
      contextIndex += offset
      paintContext()
    }
    void popover.show({
      ...steps[contextIndex]!,
      progress: { label: contextLabels[showingTip], step: contextIndex + 1, total: steps.length },
      revealTarget: true,
      back: contextIndex ? () => move(-1) : undefined,
      action: contextIndex < steps.length - 1
        ? { label: 'Next', run: () => move(1) } : { label: 'Done', run: () => dismiss() },
    })
  }

  function contextOpened(tip: ContextTip, open: boolean) {
    if (!open) {
      if (showingTip === tip) dismiss(false)
      return
    }
    offer(tip)
  }

  function start(request: TutorialRequest) {
    const current = workspace.value
    if (!import.meta.client || !current) return
    dismiss(false)
    if ('tip' in request && request.tip !== 'annotations') {
      showingTip = request.tip
      if (isContextTip(request.tip)) {
        contextIndex = 0
        paintContext()
      } else if (request.tip === 'inspect') {
        inspectVisibility = objectEditing()
        paintInspect()
      } else if (request.tip === 'move') {
        paintMove(false)
      } else {
        void popover.show({
          ...(request.tip === 'visibility' ? visibilityPrompt(request.visibility) : tipContent.playback),
          action: { label: 'Done', run: () => dismiss() },
        })
      }
      return
    }
    const zone = current.cluster.systems[0]
    if (!zone) return
    run = 'tip' in request ? beginTutorial(current, 'annotations', { zoneId: zone.id }, editorState())
      : beginTutorial(current, request.guide, request.target ?? { zoneId: zone.id }, editorState())
    paintRun(true)
  }

  function offerFirstTutorial() {
    if (!import.meta.client) return
    invite({
      title: 'Build your first stellar system',
      description: 'Start with a Star, then add a Planet and a Moon on Orbits.',
      label: 'Start',
      actionLabel: 'Start stellar-system tutorial',
      start: () => start({ guide: 'stellar-system' }),
    })
  }

  function canOffer(tip: TutorialTip): boolean {
    if (!import.meta.client || !workspace.value || run || showingTip || seen.has(tip)) return false
    try {
      return window.localStorage.getItem(`${seenKey}:${tip}`) !== '1'
    } catch {
      return true
    }
  }

  function markOffered(tip: TutorialTip) {
    seen.add(tip)
    try {
      window.localStorage.setItem(`${seenKey}:${tip}`, '1')
    } catch {
      // The in-memory set still prevents repeat invitations during this editor visit.
    }
  }

  function offer(tip: TutorialTip, visibility?: VisibilityTipContext) {
    if (!canOffer(tip)) return
    markOffered(tip)
    if (tip === 'playback' || isContextTip(tip)) {
      start({ tip })
      return
    }
    invite({
      title: tipContent[tip].title,
      label: 'Show me',
      start: () => start({ tip, visibility }),
    })
  }

  function endPlaybackTip() {
    if (showingTip === 'playback') popover.dismiss(false)
  }

  watch([() => workspace.value?.id, () => workspace.value?.cluster.id], () => dismiss(false))
  watch([workspace, tool, routeDraft, objectSelected, selectedObjectCount], ([current]) => {
    if (!run || !current) return
    const next = advanceTutorial(run, current, editorState())
    if (next !== run) {
      stepsVisited.set(run.index, run)
      for (const index of stepsVisited.keys()) {
        if (index >= next.index) stepsVisited.delete(index)
      }
      run = next
    }
    paintRun()
  }, { flush: 'post' })
  watch(objectEditing, editing => {
    if (showingTip !== 'inspect') return
    if (editing) inspectVisibility = true
    if (inspectVisibility) paintInspect()
  }, { flush: 'post' })
  onScopeDispose(removeInvitation)
  return {
    start, dismiss, offerFirstTutorial, canOffer, markOffered, offer, endPlaybackTip, contextOpened,
    invitation, removeInvitation, announcement: popover.announcement,
  }
}
