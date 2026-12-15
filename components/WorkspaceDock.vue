<template>
  <nav class="workspace-dock" role="toolbar" aria-label="Workspace navigation">
    <p v-if="props.emptyMap && !addActive && !annotationMode && !addOpen && !toolGuideOpen" class="workspace-first-object">
      Start with Add, then click inside a Zone to place your first object.
    </p>
    <div class="workspace-dock-tools">
      <div class="workspace-dock-mode workspace-dock-category" role="group" aria-label="Map item category">
        <UTooltip text="Map objects, Orbits, Zones and Routes" :kbds="['o']" :ui="shortcutTooltipUi">
          <UButton
            color="neutral"
            size="sm"
            icon="i-lucide-shapes"
            class="workspace-control workspace-dock-mode-button workspace-map-icon-control"
            :variant="annotationMode ? 'outline' : 'solid'"
            :aria-pressed="!annotationMode"
            aria-label="Objects"
            aria-keyshortcuts="O"
            aria-describedby="workspace-map-tool-shortcut-help"
            @click="commands.map.changeMode('select')"
          ><span>Objects</span></UButton>
        </UTooltip>
        <UTooltip text="Text, lines and areas drawn over the map" :kbds="['n']" :ui="shortcutTooltipUi">
          <UButton
            color="neutral"
            size="sm"
            icon="i-lucide-pencil-ruler"
            class="workspace-control workspace-dock-mode-button workspace-map-icon-control"
            :variant="annotationMode ? 'solid' : 'outline'"
            :aria-pressed="annotationMode"
            aria-label="Annotations"
            aria-keyshortcuts="N"
            aria-describedby="workspace-map-tool-shortcut-help"
            @click="commands.map.changeMode('annotate')"
          ><span>Annotations</span></UButton>
        </UTooltip>
      </div>
      <div class="workspace-dock-mode" role="group" aria-label="Map interaction mode">
        <UTooltip
          v-for="mode in modes"
          :key="mode.value"
          :text="mapModeGuide(mode.value).summary"
          :kbds="[mode.shortcut.toLowerCase()]"
          :ui="shortcutTooltipUi"
        >
          <UButton
            color="neutral"
            :variant="!addActive && store.mapMode === mode.value ? 'solid' : 'outline'"
            size="sm"
            :aria-pressed="!addActive && store.mapMode === mode.value"
            :aria-label="mode.label"
            :aria-keyshortcuts="mode.shortcut"
            aria-describedby="workspace-map-tool-shortcut-help"
            class="workspace-control workspace-dock-mode-button workspace-map-icon-control"
            @click="commands.map.changeMode(mode.value)"
          >
            <UIcon :name="mode.icon" aria-hidden="true" />
            <span>{{ mode.label }}</span>
          </UButton>
        </UTooltip>
      </div>

      <UPopover
        v-if="!props.drawingAnnotation"
        v-model:open="addOpen"
        :modal="false"
        :content="{
          side: 'top',
          align: 'center',
          sideOffset: 8,
          collisionPadding: 12,
          avoidCollisions: true,
          onOpenAutoFocus: focusFirstAddChoice,
          onEscapeKeyDown: consumeChooserEscape,
          onCloseAutoFocus: restoreMapFocusAfterKeyboardAdd,
        }"
        :ui="{ content: annotationMode ? 'workspace-add-popover-content workspace-annotation-popover-content' : 'workspace-add-popover-content workspace-add-catalogue-popover-content' }"
      >
        <UTooltip
          :text="addLabel"
          :kbds="['a']"
          :ui="shortcutTooltipUi"
        >
          <UButton
            class="workspace-control workspace-dock-add workspace-map-icon-control"
            color="primary"
            :variant="addActive ? 'solid' : 'outline'"
            size="sm"
            :aria-label="addLabel"
            :data-tutorial="annotationMode ? 'annotation-add' : 'add'"
            aria-controls="workspace-add-menu"
            aria-describedby="workspace-map-tool-shortcut-help"
            aria-keyshortcuts="A"
            :aria-expanded="addOpen"
            :aria-pressed="addActive"
            ref="addTrigger"
          >
            <UIcon v-if="!addActive" name="i-lucide-plus" aria-hidden="true" />
            <span class="workspace-dock-add-type" :class="{ 'is-idle': !addActive }">{{ addActive ? activeLabel : annotationMode ? 'Add annotation' : 'Add' }}</span>
            <UIcon name="i-lucide-chevron-down" aria-hidden="true" />
          </UButton>
        </UTooltip>
        <template #content>
          <div
            id="workspace-add-menu"
            ref="addMenu"
            class="workspace-add-menu"
            role="group"
            :aria-label="annotationMode ? 'Add annotation' : 'Add to map'"
            :data-map-obstruction="addOpen ? '' : undefined"
            @click.capture="recordChooserActivation"
          >
            <slot name="add" :close="closeAdd" />
          </div>
        </template>
      </UPopover>

      <UButton
        v-if="addActive"
        ref="quitAddTrigger"
        class="workspace-control workspace-map-icon-control"
        color="neutral"
        variant="outline"
        size="sm"
        aria-label="Done, return to Select"
        @click="emit('quit-add')"
      >Done</UButton>

      <UTooltip :text="toolGuideOpen ? 'Hide tool guide' : 'Show tool guide'" :kbds="['?']" :ui="shortcutTooltipUi">
        <UButton
          class="workspace-control workspace-map-icon-control"
          color="neutral"
          :variant="toolGuideOpen ? 'soft' : 'outline'"
          size="sm"
          icon="i-lucide-circle-help"
          aria-label="Tool guide"
          aria-keyshortcuts="Shift+?"
          aria-controls="workspace-tool-guide"
          :aria-expanded="toolGuideOpen"
          @click="toolGuideOpen = !toolGuideOpen"
        />
      </UTooltip>

      <SystemCreationControls
        :session="props.creationSession"
        :type-label="props.creationTypeLabel"
        :selected-system="props.selectedSystem"
        :chooser-open="addOpen"
        @update-input="(key, value) => emit('update-creation-input', key, value)"
        @add-from-inputs="emit('add-from-inputs')"
        @choose-candidate="emit('choose-creation-candidate', $event)"
      />
      <ClusterSystemPlacementControls
        v-if="props.clusterAddLabel === 'Zone' || (props.clusterMoveTargeting && store.inspectedTarget?.kind === 'system')"
        :purpose="props.clusterAddLabel === 'Zone' ? 'add' : 'move'"
        @begin-map-move="emit('begin-cluster-system-map-move')"
      />
      <SystemObjectPlacementControls
        v-if="props.systemObjectMoveAvailable && !addActive"
        :destination="props.systemObjectMoveDestination"
        :destination-options="props.systemObjectMoveDestinationOptions"
        :candidates="props.systemObjectMoveCandidates"
        :candidate-request="props.systemObjectMoveCandidateRequest"
        :preview="props.systemObjectMovePreview"
        :error="props.systemObjectMoveError"
        @update-destination="emit('update-system-object-move-destination', $event)"
        @choose-candidate="emit('choose-system-object-move-candidate', $event)"
        @confirm-position="emit('confirm-system-object-move', $event)"
        @cancel-preview="emit('cancel-system-object-move')"
        @begin-map-move="emit('begin-system-object-map-move')"
      />
      <UnresolvedExitPlacementControls
        v-if="props.unresolvedExitAvailable && store.mapMode === 'move' && !addActive"
        :preview="props.unresolvedExitPreview"
        :error="props.unresolvedExitError"
        @begin="emit('begin-unresolved-exit-move')"
        @confirm="emit('confirm-unresolved-exit-move')"
        @cancel="emit('cancel-unresolved-exit-move')"
      />
      <OrbitCenterPlacementControls
        v-if="props.orbitCenterMoveAvailable && !addActive"
        :available="props.orbitCenterMoveAvailable"
        :targeting="props.orbitCenterMapMoveTargeting"
        :preview="props.orbitCenterMovePreview"
        :error="props.orbitCenterMoveError"
        @begin="emit('begin-orbit-center-move')"
        @confirm="emit('confirm-orbit-center-move', $event)"
        @cancel="emit('cancel-orbit-center-move')"
      />
      <p id="workspace-map-tool-shortcut-help" class="sr-only" role="note">
        Focus the map or a map item to use these shortcuts: O Objects, N Annotations, S Select, M Move, A open Add, and ? show or hide the tool guide.
        Text entry, map controls, and dialogs keep their own keys.
      </p>
      <slot name="placement" />
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { useEditorUiStore } from '../stores/editor-ui'
import { useEditorCommands } from '../composables/editor-workflows/editor-command-context'
import { isAnnotationMode } from '../composables/editor-workflows/types'
import { mapModeGuide } from '../utils/map-tool-guides'
import type {
  SystemObjectMoveCandidate,
  SystemCreationSession,
  SystemObjectMoveDestinationOption,
  SystemObjectMovePreview,
  OrbitCenterMovePreview,
} from '../composables/editor-workflows/types'
import type { StarSystem } from '../domain/workspace'
import ClusterSystemPlacementControls from './ClusterSystemPlacementControls.vue'
import SystemObjectPlacementControls from './SystemObjectPlacementControls.vue'
import SystemCreationControls from './SystemCreationControls.vue'
import UnresolvedExitPlacementControls from './UnresolvedExitPlacementControls.vue'
import OrbitCenterPlacementControls from './OrbitCenterPlacementControls.vue'
import type { UnresolvedExitMovePreview } from '../composables/editor-workflows/useUnresolvedExitPlacement'

const props = withDefaults(defineProps<{
  emptyMap?: boolean
  drawingAnnotation?: boolean
  creationSession?: SystemCreationSession | null
  creationTypeLabel?: string
  clusterAddLabel?: string | null
  clusterMoveTargeting?: boolean
  selectedSystem?: StarSystem
  systemObjectMoveAvailable?: boolean
  systemObjectMoveDestination?: string
  systemObjectMoveDestinationOptions?: SystemObjectMoveDestinationOption[]
  systemObjectMoveCandidates?: SystemObjectMoveCandidate[]
  systemObjectMoveCandidateRequest?: number
  systemObjectMovePreview?: SystemObjectMovePreview | null
  systemObjectMoveError?: string
  unresolvedExitAvailable?: boolean
  unresolvedExitPreview?: UnresolvedExitMovePreview | null
  unresolvedExitError?: string
  orbitCenterMoveAvailable?: boolean
  orbitCenterMapMoveTargeting?: boolean
  orbitCenterMovePreview?: OrbitCenterMovePreview | null
  orbitCenterMoveError?: string
}>(), {
  creationSession: null,
  creationTypeLabel: 'object',
  systemObjectMoveAvailable: false,
  systemObjectMoveDestination: '__free__',
  systemObjectMoveDestinationOptions: () => [{ label: 'Free placement', value: '__free__' }],
  systemObjectMoveCandidates: () => [],
  systemObjectMoveCandidateRequest: 0,
  systemObjectMovePreview: null,
  systemObjectMoveError: '',
  unresolvedExitAvailable: false,
  unresolvedExitPreview: null,
  unresolvedExitError: '',
  orbitCenterMoveAvailable: false,
  orbitCenterMapMoveTargeting: false,
  orbitCenterMovePreview: null,
  orbitCenterMoveError: '',
})

const emit = defineEmits<{
  'quit-add': []
  'update-creation-input': [key: keyof SystemCreationSession['inputs'], value: string]
  'add-from-inputs': []
  'choose-creation-candidate': [key: string]
  'begin-cluster-system-map-move': []
  'update-system-object-move-destination': [value: string]
  'choose-system-object-move-candidate': [key: string]
  'confirm-system-object-move': [token: number]
  'cancel-system-object-move': []
  'begin-system-object-map-move': []
  'begin-unresolved-exit-move': []
  'confirm-unresolved-exit-move': []
  'cancel-unresolved-exit-move': []
  'begin-orbit-center-move': []
  'confirm-orbit-center-move': [token: number]
  'cancel-orbit-center-move': [],
  'keyboard-add-choice': []
  'focus-placement-map': []
}>()

const store = useEditorUiStore()
const commands = useEditorCommands()

const annotationMode = computed(() => isAnnotationMode(store.mapMode))
const modes = computed(() => [
  { value: annotationMode.value ? 'annotate' : 'select', label: 'Select', shortcut: 'S', icon: 'i-lucide-mouse-pointer-2' },
  { value: annotationMode.value ? 'move-annotation' : 'move', label: 'Move', shortcut: 'M', icon: 'i-lucide-move' },
] as const)
const shortcutTooltipUi = {
  content: 'workspace-map-shortcut-tooltip-content',
  text: 'workspace-map-shortcut-tooltip-text',
  kbds: 'inline-flex',
}
const addActive = computed(() => !!(props.creationSession || props.clusterAddLabel))
const activeLabel = computed(() => props.clusterAddLabel ?? props.creationTypeLabel)
const addLabel = computed(() => addActive.value ? `Change type: ${activeLabel.value}` : annotationMode.value ? 'Add annotation' : 'Add to map')
const addOpen = defineModel<boolean>('addOpen', { default: false })
const toolGuideOpen = defineModel<boolean>('toolGuideOpen', { default: false })
const addTrigger = ref<ComponentPublicInstance | null>(null)
const quitAddTrigger = ref<ComponentPublicInstance | null>(null)
const addMenu = ref<HTMLElement | null>(null)
let keyboardOpenedAddChooser = false
let keyboardActivatedChoice = false
let returnFocusToMapAfterClose = false

watch(addActive, async (active, wasActive) => {
  if (active || !wasActive || document.activeElement !== quitAddTrigger.value?.$el) return
  await nextTick()
  if (!addActive.value) addTriggerElement()?.focus()
})

type DismissedAddSequence = {
  pointerId: number | null
  pointerType: string
  origin: EventTarget | null
  touchIdentifier: number | null
}

let dismissedAddSequence: DismissedAddSequence | null = null

const touchCapture: AddEventListenerOptions = { capture: true, passive: false }

function addTriggerElement(): HTMLElement | null {
  const root = addTrigger.value?.$el
  return root instanceof HTMLElement ? root : null
}

function eventIsWithin(event: Event, root: HTMLElement | null): boolean {
  if (!root) return false
  return event.composedPath().some(target => target instanceof Node && (target === root || root.contains(target)))
}

function eventMatchesOrigin(event: Event, origin: EventTarget | null): boolean {
  if (!origin) return false
  if (event.composedPath().includes(origin)) return true
  return origin instanceof Node && event.target instanceof Node
    && (origin.contains(event.target) || event.target.contains(origin))
}

function isInsideHigherModal(): boolean {
  // An active modal owns all outside interactions, including its backdrop.
  return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]'))
    .some(dialog => dialog.getClientRects().length > 0 && !dialog.closest('[inert]'))
}

function isInsideAddUi(event: Event): boolean {
  return eventIsWithin(event, addTriggerElement()) || eventIsWithin(event, addMenu.value)
}

// Only canvas gestures need swallowing; an explicit command should work on its first click.
function dismissOverMap(event: Event): boolean {
  if (event.composedPath().some(node => node instanceof Element && node.classList.contains('workspace-canvas'))) return true
  closeAdd()
  return false
}

function consumeOutsideEvent(event: Event): void {
  if (event.cancelable) event.preventDefault()
  event.stopImmediatePropagation()
}

function dismissAddForPointerDown(event: PointerEvent): void {
  const sequence = dismissedAddSequence
  if (sequence) {
    // A touchstart can precede its compatibility PointerEvent. Keep that same contact consumed.
    if (sequence.pointerId === null && sequence.pointerType === 'touch'
      && event.pointerType === 'touch' && event.isPrimary && eventMatchesOrigin(event, sequence.origin)) {
      sequence.pointerId = event.pointerId
      consumeOutsideEvent(event)
      return
    }
    // A new physical contact starts a fresh sequence; stale compatibility clicks cannot eat it.
    dismissedAddSequence = null
  }

  if (!addOpen.value || !event.isPrimary || event.button < 0
    || isInsideHigherModal() || isInsideAddUi(event)) return

  if (!dismissOverMap(event)) return
  dismissedAddSequence = {
    pointerId: event.pointerId,
    pointerType: event.pointerType,
    origin: event.target,
    touchIdentifier: null,
  }
  closeAdd()
  consumeOutsideEvent(event)
}

function dismissAddForTouchStart(event: TouchEvent): void {
  if (event.changedTouches.length !== 1) return
  const touch = event.changedTouches[0]
  if (!touch) return

  const sequence = dismissedAddSequence
  if (sequence) {
    const isSameContact = sequence.pointerType === 'touch'
      && (sequence.touchIdentifier === touch.identifier
        || sequence.touchIdentifier === null && eventMatchesOrigin(event, sequence.origin))
    if (isSameContact) {
      sequence.touchIdentifier = touch.identifier
      consumeOutsideEvent(event)
      return
    }
    dismissedAddSequence = null
  }

  if (!addOpen.value || isInsideHigherModal() || isInsideAddUi(event)) return
  if (!dismissOverMap(event)) return
  dismissedAddSequence = {
    pointerId: null,
    pointerType: 'touch',
    origin: event.target,
    touchIdentifier: touch.identifier,
  }
  closeAdd()
  consumeOutsideEvent(event)
}

function consumeDismissedPointerEnd(event: PointerEvent): void {
  if (dismissedAddSequence?.pointerId === event.pointerId) consumeOutsideEvent(event)
}

function consumeDismissedTouchEnd(event: TouchEvent): void {
  const identifier = dismissedAddSequence?.touchIdentifier
  if (identifier === null || identifier === undefined || event.changedTouches.length !== 1) return
  if (event.changedTouches[0]?.identifier === identifier) consumeOutsideEvent(event)
}

function consumeDismissedClick(event: MouseEvent): void {
  const sequence = dismissedAddSequence
  if (!sequence || event.detail === 0) return

  const pointerId = 'pointerId' in event ? (event as PointerEvent).pointerId : null
  if (pointerId !== sequence.pointerId && !eventMatchesOrigin(event, sequence.origin)) return
  consumeOutsideEvent(event)
  dismissedAddSequence = null
}

function consumeDismissedContextMenu(event: MouseEvent): void {
  const sequence = dismissedAddSequence
  // Keyboard context-menu activation reports button 0/detail 0; leave that action alone.
  if (!sequence || (event.detail === 0 && event.button === 0)) return

  const pointerId = 'pointerId' in event ? (event as PointerEvent).pointerId : null
  if (pointerId !== sequence.pointerId && !eventMatchesOrigin(event, sequence.origin)) return
  consumeOutsideEvent(event)
}

function installAddDismissalAdapter(): void {
  document.addEventListener('pointerdown', dismissAddForPointerDown, true)
  document.addEventListener('pointerup', consumeDismissedPointerEnd, true)
  document.addEventListener('pointercancel', consumeDismissedPointerEnd, true)
  document.addEventListener('touchstart', dismissAddForTouchStart, touchCapture)
  document.addEventListener('touchend', consumeDismissedTouchEnd, touchCapture)
  document.addEventListener('touchcancel', consumeDismissedTouchEnd, touchCapture)
  document.addEventListener('click', consumeDismissedClick, true)
  document.addEventListener('auxclick', consumeDismissedClick, true)
  document.addEventListener('contextmenu', consumeDismissedContextMenu, true)
}

function removeAddDismissalAdapter(): void {
  document.removeEventListener('pointerdown', dismissAddForPointerDown, true)
  document.removeEventListener('pointerup', consumeDismissedPointerEnd, true)
  document.removeEventListener('pointercancel', consumeDismissedPointerEnd, true)
  document.removeEventListener('touchstart', dismissAddForTouchStart, true)
  document.removeEventListener('touchend', consumeDismissedTouchEnd, true)
  document.removeEventListener('touchcancel', consumeDismissedTouchEnd, true)
  document.removeEventListener('click', consumeDismissedClick, true)
  document.removeEventListener('auxclick', consumeDismissedClick, true)
  document.removeEventListener('contextmenu', consumeDismissedContextMenu, true)
  dismissedAddSequence = null
}

onMounted(installAddDismissalAdapter)
onBeforeUnmount(removeAddDismissalAdapter)

watch(() => [
  store.activeView,
  store.selectedSystemId,
  store.clusterSelectedSystemId,
  store.mapMode,
  store.hierarchyPanelOpen,
  store.inspectorPanelOpen,
  store.compactPanel,
], () => closeAdd())

function closeAdd(): void {
  addOpen.value = false
  keyboardOpenedAddChooser = false
}

function consumeChooserEscape(event: KeyboardEvent): void {
  event.preventDefault()
  event.stopPropagation()
  returnFocusToMapAfterClose = keyboardOpenedAddChooser
  keyboardActivatedChoice = false
  closeAdd()
}

function recordChooserActivation(event: MouseEvent): void {
  const button = event.target instanceof Element ? event.target.closest('button') : null
  keyboardActivatedChoice = event.detail === 0 && !!button
    && !button.matches('.object-palette-category-button, .object-catalogue-back')
  if (keyboardActivatedChoice) emit('keyboard-add-choice')
}

watch(addOpen, open => {
  if (!open && (keyboardOpenedAddChooser || keyboardActivatedChoice)) {
    returnFocusToMapAfterClose = !!addMenu.value?.contains(document.activeElement) && !isInsideHigherModal()
    keyboardOpenedAddChooser = false
  }
  keyboardActivatedChoice = false
}, { flush: 'sync' })

function restoreMapFocusAfterKeyboardAdd(event: Event): void {
  if (!returnFocusToMapAfterClose) return
  returnFocusToMapAfterClose = false
  const activeElement = document.activeElement
  const focusStillBelongsToChooser = activeElement === document.body
    || addTriggerElement()?.contains(activeElement) === true
    || addMenu.value?.contains(activeElement) === true
  event.preventDefault()
  if (addOpen.value || !focusStillBelongsToChooser || !document.hasFocus()) return
  emit('focus-placement-map')
}

function preferredChoice() {
  const buttons = Array.from(addMenu.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
    .filter(button => button.getClientRects().length > 0)
  return buttons.find(button => button.matches('.object-catalogue-type[aria-pressed="true"]'))
    ?? buttons.find(button => addActive.value && button.textContent?.trim().toLowerCase() === `add ${activeLabel.value}`.toLowerCase())
    ?? buttons.find(button => button.matches('.object-catalogue-type'))
    ?? buttons.find(button => button.matches('.object-palette-category-button[aria-pressed="true"]'))
    ?? buttons[0]
}

function focusFirstAddChoice(event: Event): void {
  if (!addOpen.value || !addMenu.value) return
  const firstChoice = preferredChoice()
  if (!firstChoice) return
  event.preventDefault()
  firstChoice.focus({ preventScroll: true })
}

function openAddChooserFromKeyboard(): void {
  if (props.drawingAnnotation) return
  const focusOwner = document.activeElement
  keyboardOpenedAddChooser = true
  returnFocusToMapAfterClose = false
  addOpen.value = true
  void nextTick(() => {
    if (!addOpen.value || !keyboardOpenedAddChooser || !addMenu.value || !document.hasFocus()) return
    const activeElement = document.activeElement
    const focusStillBelongsToMapOrChooser = activeElement === focusOwner || addMenu.value.contains(activeElement)
    if (!focusStillBelongsToMapOrChooser) return
    const firstChoice = preferredChoice()
    firstChoice?.focus({ preventScroll: true })
  })
}

defineExpose({ openAddChooserFromKeyboard })
</script>

<style scoped>
.workspace-dock-tools,
.workspace-dock-mode {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.workspace-dock-tools {
  flex-wrap: wrap;
}

.workspace-dock-mode {
  flex-wrap: wrap;
}

.workspace-dock-category {
  flex-wrap: nowrap;
  border-inline-end: 1px solid var(--line-strong);
  padding-inline-end: 0.65rem;
  margin-inline-end: 0.15rem;
}

/* Compact docks keep one row of tools; the category buttons keep their accessible names and tooltips. */
@media (max-width: 760px) {
  .workspace-dock-category span { display: none; }
}

/* Keyboard hints have no actions. On touch they must not intercept taps on nearby map controls. */
@media (pointer: coarse) and (hover: none) {
  :global([data-reka-popper-content-wrapper]:has(.workspace-map-shortcut-tooltip-content)),
  :global(.workspace-map-shortcut-tooltip-content) { pointer-events: none; }
}

:global(.workspace-map-shortcut-tooltip-content) {
  box-sizing: border-box;
  height: auto;
  max-width: min(22rem, calc(100vw - 2rem));
}

:global(.workspace-map-shortcut-tooltip-text) {
  display: block;
  max-width: 100%;
  overflow-wrap: anywhere;
  text-overflow: clip;
  white-space: normal;
}

.workspace-dock-add {
  flex: 0 0 auto;
  min-width: var(--control-size);
  min-height: var(--control-size);
  justify-content: center;
}

.workspace-dock-mode-button {
  min-width: var(--control-size);
  min-height: var(--control-size);
  justify-content: center;
  padding-inline: 0.55rem;
}

.workspace-dock-add-type {
  display: inline-block;
  min-width: 0;
  font-size: 0.875rem;
  white-space: nowrap;
}

/* Phones keep the dock on one row: Select and Move show their icons; names stay in the accessible label and tooltip. */
@media (max-width: 480px) {
  .workspace-dock-mode-button > span:not([aria-hidden]) { display: none; }
  .workspace-dock-tools, .workspace-dock-mode { gap: .25rem; }
  .workspace-dock-add-type { max-width: 17ch; white-space: normal; overflow-wrap: anywhere; }
}

/* The smallest phones keep the idle Add command as its plus and chevron; an armed type keeps its name. */
@media (max-width: 400px) {
  .workspace-dock-add-type.is-idle { display: none; }
}

.workspace-add-menu {
  display: grid;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  gap: 0.35rem;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 0.35rem;
  background: var(--panel-bg);
  color: var(--text-primary);
  box-shadow: 0 0.7rem 2rem rgb(0 0 0 / 35%);
}

:global(.workspace-add-popover-content) {
  box-sizing: border-box;
  width: min(34rem, var(--reka-popover-content-available-width, calc(100vw - 1.5rem)));
  min-width: min(15rem, var(--reka-popover-content-available-width, calc(100vw - 1.5rem)));
  max-width: min(34rem, var(--reka-popover-content-available-width, calc(100vw - 1.5rem)));
  max-height: min(38rem, var(--reka-popover-content-available-height, calc(100vh - 1.5rem)));
  overflow: auto;
}

:global(.workspace-add-popover-content .object-palette) {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: 100%;
}

:global(.workspace-add-catalogue-popover-content) {
  width: min(34rem, var(--reka-popover-content-available-width, calc(100vw - 1.5rem)));
  max-width: min(34rem, var(--reka-popover-content-available-width, calc(100vw - 1.5rem)));
}

:global(.workspace-annotation-popover-content) {
  width: min(20rem, var(--reka-popover-content-available-width, calc(100vw - 1.5rem)));
}

:global(.workspace-add-popover-content .object-palette-heading) {
  min-width: 0;
  flex-wrap: wrap;
}

:global(.workspace-add-popover-content .object-palette-hint) {
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}

:global(.workspace-add-popover-content .object-palette-controls) {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.35rem;
}

:global(.workspace-add-popover-content .object-palette-orbit) {
  white-space: normal;
}
</style>
