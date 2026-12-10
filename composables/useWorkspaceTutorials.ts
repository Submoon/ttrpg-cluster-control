import { onScopeDispose, reactive, watch, type Ref } from 'vue'
import type { LocalWorkspace } from '../domain/workspace'
import {
  advanceTutorial, beginTutorial, tutorialInstruction,
  type TutorialGuide, type TutorialRouteDraft, type TutorialTarget, type TutorialTool,
} from '../utils/editor-tutorial'
import { tutorialAddTarget, useTutorialPopover, type TutorialPrompt } from './useTutorialPopover'

const tipContent = {
  inspect: {
    title: 'Inspect and edit an object',
    description: 'Find the object again in Hierarchy. In Inspect, choose Edit, then Apply changes to save or Discard changes to cancel.',
    targets: ['[aria-label="Edit map object"]', '[aria-label="Object inspector"]', '[aria-label="Inspect"]'],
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
    targets: ['[aria-label="Draft visibility"]', '[aria-label="Configured visibility"]', '#route-player-shared', '[aria-label="Inspect"]'],
  },
  annotations: {
    title: 'Draw and edit annotations',
    description: 'Place text, draw shapes, and choose what players can see.',
    targets: ['[aria-label="Annotate map"]'],
  },
} satisfies Record<string, TutorialPrompt>

export type TutorialTip = keyof typeof tipContent
export const tutorialTips = (Object.keys(tipContent) as TutorialTip[]).map(id => ({
  id, label: tipContent[id].title,
}))

export type TutorialRequest =
  | { guide: TutorialGuide; target?: TutorialTarget }
  | { tip: TutorialTip; visibility?: VisibilityTipContext }

export type VisibilityTipContext = 'object-edit' | 'zone-edit' | 'route-edit' | 'route'
const visibilityNotes: Record<VisibilityTipContext, string> = {
  'object-edit': 'Visibility changes take effect after Apply changes. Revealed objects can show Player text. GM notes stay private.',
  'zone-edit': 'Visibility changes take effect after Apply changes. A Zone must be Revealed before its objects can appear in the player chart.',
  'route-edit': 'Shared routes appear when at least one endpoint Zone is present. Private withholds the route. Apply the edit, then check Preview player view.',
  route: 'Shared routes appear when at least one endpoint Zone is present. Private withholds the route. Check Preview player view to see the applied result.',
}

const seenKey = 'ttrpg-cluster-control:tutorial-tips'

/** Coordinates transient guides against committed editor state and browser-local invitations. */
export function useWorkspaceTutorials({ workspace, tool, routeDraft, focusFallback, editorOwnsEscape, openHelp }: {
  workspace: Readonly<Ref<LocalWorkspace | null>>
  tool: () => TutorialTool
  routeDraft: () => TutorialRouteDraft | null
  focusFallback: () => HTMLElement | null
  editorOwnsEscape: () => boolean
  openHelp: () => void
}) {
  const toast = useToast()
  const seen = reactive(new Set<TutorialTip>())
  let run: ReturnType<typeof beginTutorial> | undefined
  let showingTip = false
  let invitation: string | number | undefined
  let lastPrompt = ''
  const popover = useTutorialPopover(focusFallback, editorOwnsEscape, () => {
    run = undefined
    showingTip = false
    lastPrompt = ''
  })

  function removeInvitation() {
    if (invitation === undefined) return
    toast.remove(invitation)
    invitation = undefined
  }

  function dismiss(restoreFocus = true) {
    removeInvitation()
    popover.dismiss(restoreFocus)
  }

  function paintRun(focusEditor = false) {
    if (!run || !workspace.value) return
    const { target } = run
    const zone = workspace.value.cluster.systems.find(zone => zone.id === target.zoneId)
    const unavailable = run.guide !== 'annotations' && (!zone
      || (target.hostId && !zone.objects.some(object => object.id === target.hostId))
      || (target.orbitId && !zone.orbits.some(orbit => orbit.id === target.orbitId))
      || (target.jumpPointId && !zone.objects.some(object => object.id === target.jumpPointId)))
    const instruction = unavailable ? {
      title: 'A tutorial target is missing',
      description: 'Choose an existing target or start its creation chapter from Help.',
      targets: [tutorialAddTarget],
    } : tutorialInstruction(run, tool(), routeDraft(), zone?.name ?? '')
    const key = JSON.stringify(instruction)
    if (key === lastPrompt) return
    lastPrompt = key
    const action = unavailable ? {
      label: 'Open Help',
      run: () => {
        dismiss(false)
        openHelp()
      },
    } : 'done' in instruction ? { label: 'Finish', run: () => dismiss() } : undefined
    void popover.show({ ...instruction, action }, focusEditor)
  }

  function start(request: TutorialRequest) {
    const current = workspace.value
    if (!import.meta.client || !current) return
    dismiss(false)
    if ('tip' in request && request.tip !== 'annotations') {
      showingTip = true
      const tip = tipContent[request.tip]
      const visibility = request.tip === 'visibility' ? request.visibility : undefined
      const note = visibility ? visibilityNotes[visibility] : ''
      void popover.show({
        ...tip,
        description: visibility === 'route' || visibility === 'route-edit' ? note
          : [tip.description, note].filter(Boolean).join(' '),
        targets: [...tip.targets, tutorialAddTarget],
        action: request.tip === 'move' ? { label: 'Next', run: () => {
          void popover.show({
            title: 'Find Undo in the map toolbar',
            description: 'Use Undo in the Edit history group to reverse the applied Orbit edit.',
            targets: ['[aria-label="Edit history"]', tutorialAddTarget],
            action: { label: 'Done', run: () => dismiss() },
          })
        } } : { label: 'Done', run: () => dismiss() },
      })
      return
    }
    const zone = current.cluster.systems[0]
    if (!zone) return
    run = 'tip' in request ? beginTutorial(current, 'annotations', { zoneId: zone.id })
      : beginTutorial(current, request.guide, request.target ?? { zoneId: zone.id })
    paintRun(true)
  }

  function offerFirstTutorial() {
    if (!import.meta.client) return
    removeInvitation()
    const startAction = {
      label: 'Start',
      'aria-label': 'Start stellar-system tutorial',
      onClick: () => start({ guide: 'stellar-system' }),
    }
    invitation = toast.add({
      title: 'Build your first stellar system',
      description: 'Start with a Star, then add a Planet and a Moon on Orbits.',
      icon: 'i-lucide-orbit',
      class: 'editor-tutorial-invitation',
      close: false,
      progress: false,
      duration: 15_000,
      actions: [
        startAction,
        { label: 'Later', color: 'neutral', variant: 'ghost' },
      ],
    }).id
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
    removeInvitation()
    invitation = toast.add({
      title: tipContent[tip].title,
      icon: 'i-lucide-lightbulb',
      class: 'editor-tutorial-invitation',
      duration: 9000,
      progress: false,
      actions: [{ label: 'Show me', onClick: () => start({ tip, visibility }) }],
    }).id
  }

  watch([() => workspace.value?.id, () => workspace.value?.cluster.id], () => dismiss(false))
  watch([workspace, tool, routeDraft], ([current]) => {
    if (!run || !current) return
    run = advanceTutorial(run, current)
    paintRun()
  }, { flush: 'post' })
  onScopeDispose(removeInvitation)
  return { start, dismiss, offerFirstTutorial, canOffer, markOffered, offer, announcement: popover.announcement }
}
