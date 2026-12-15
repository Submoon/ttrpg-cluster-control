<template>
  <FocusScope
    as-child
    :present="props.compactModalOpen"
    :trapped="props.compactModalOpen && !props.overlayOpen"
    :loop="props.compactModalOpen"
    @mount-auto-focus="focusActivePanel"
  >
    <div
      class="map-editor-layout"
      :class="{
        'compact-modal-open': props.compactModalOpen,
        'compact-viewport': props.isCompactViewport,
        'compact-route-session-open': props.compactModalOpen && props.compactPanel === 'inspector' && props.routeSessionActive,
      }"
      @focusin="redirectFocusFromLayoutRoot"
    >
      <div class="map-editor-header-row" :inert="props.compactModalOpen || undefined">
        <slot name="header" />
      </div>

      <UDashboardGroup class="workspace-dashboard-group" data-workspace-dashboard :persistent="false" unit="px">
        <div ref="mapBoard" class="workspace-map-board" data-map-board>
          <div class="workspace-map-canvas-region" :inert="props.compactModalOpen || undefined">
            <slot name="map" />
          </div>
          <div ref="mapChromeRegion" class="workspace-map-chrome-region" :inert="props.compactModalOpen || undefined">
            <slot name="map-chrome" />
          </div>
          <UButton
            v-show="!props.hierarchyVisible && !props.compactModalOpen"
            class="workspace-control workspace-panel-tab workspace-panel-tab-left"
            color="neutral"
            variant="outline"
            icon="i-lucide-network"
            trailing-icon="i-lucide-chevron-right"
            aria-label="Hierarchy"
            aria-controls="workspace-hierarchy-panel"
            :aria-expanded="props.hierarchyVisible"
            data-map-obstruction
            @click="openPanel('hierarchy')"
          >Hierarchy</UButton>
          <UButton
            v-show="!props.inspectorVisible && !props.compactModalOpen"
            class="workspace-control workspace-panel-tab workspace-panel-tab-right"
            color="neutral"
            variant="outline"
            icon="i-lucide-panel-right"
            trailing-icon="i-lucide-chevron-left"
            aria-label="Inspect"
            :aria-description="props.inspectorDraftName ? `Editing ${props.inspectorDraftName}, changes not applied` : undefined"
            aria-controls="workspace-inspector-panel"
            :aria-expanded="props.inspectorVisible"
            data-map-obstruction
            @click="openPanel('inspector')"
          >Inspect<span v-if="props.inspectorDraftName" aria-hidden="true"> · Draft</span></UButton>
          <div ref="bottomControlsRegion" class="workspace-bottom-controls" :inert="props.compactModalOpen || undefined">
            <div class="workspace-feedback-region">
              <slot name="feedback" />
            </div>
            <div ref="dockRegion" class="workspace-dock-region" data-map-obstruction>
              <slot name="dock" />
              <!-- Floats above the dock so it never changes the clearance that panels and map framing reserve. -->
              <slot name="tool-guide" />
            </div>
            <div class="workspace-zoom-region" data-map-obstruction>
              <slot name="zoom" />
            </div>
          </div>
        </div>

        <WorkspaceResizablePanel
          panel-id="workspace-hierarchy-panel"
          :label="props.hierarchyLabel"
          side="left"
          :visible="props.hierarchyVisible"
          :compact="props.compactModalOpen && props.compactPanel === 'hierarchy'"
          :board="mapBoard"
          :inert="props.compactModalOpen && props.compactPanel !== 'hierarchy' || undefined"
          @close="emit('close-panel', 'hierarchy')"
        >
          <template #compact-recovery><slot name="compact-recovery" /></template>
          <slot name="hierarchy" />
        </WorkspaceResizablePanel>

        <WorkspaceResizablePanel
          panel-id="workspace-inspector-panel"
          :label="props.inspectorLabel"
          side="right"
          :visible="props.inspectorVisible"
          :compact="props.compactModalOpen && props.compactPanel === 'inspector'"
          :board="mapBoard"
          :show-close-button="!props.entityInspectorActive"
          :show-compact-recovery="!props.entityInspectorActive"
          :inert="props.compactModalOpen && props.compactPanel !== 'inspector' || undefined"
          @close="emit('close-panel', 'inspector')"
        >
          <template #compact-recovery><slot name="compact-recovery" /></template>
          <slot name="inspector" />
        </WorkspaceResizablePanel>
      </UDashboardGroup>
    </div>
  </FocusScope>
</template>

<script setup lang="ts">
/**
 * Keeps both editor trees mounted across desktop and compact layouts. FocusScope adds compact
 * keyboard containment without moving those trees into a modal that would hide or remount them.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { FocusScope } from 'reka-ui'
import type { WorkspacePanel } from '../composables/editor-workflows/types'
import WorkspaceResizablePanel from './WorkspaceResizablePanel.vue'

const props = withDefaults(defineProps<{
  mode: 'cluster' | 'system'
  hierarchyLabel: string
  inspectorLabel: string
  hierarchyVisible: boolean
  inspectorVisible: boolean
  entityInspectorActive: boolean
  compactModalOpen: boolean
  compactPanel: WorkspacePanel | null
  overlayOpen: boolean
  isCompactViewport: boolean
  routeSessionActive?: boolean
  inspectorDraftName?: string
}>(), {
  routeSessionActive: false,
})

const emit = defineEmits<{
  'open-panel': [panel: WorkspacePanel]
  'close-panel': [panel: WorkspacePanel]
}>()

const mapBoard = ref<HTMLElement | null>(null)
const mapChromeRegion = ref<HTMLElement | null>(null)
const bottomControlsRegion = ref<HTMLElement | null>(null)
const dockRegion = ref<HTMLElement | null>(null)
let canvasBottomControls: HTMLElement | null = null
let clearanceObserver: ResizeObserver | undefined

onMounted(async () => {
  await nextTick()
  canvasBottomControls = mapBoard.value?.querySelector<HTMLElement>('[data-workspace-bottom-controls]') ?? null
  updateMeasuredClearances()
  if (typeof ResizeObserver === 'undefined') return
  clearanceObserver = new ResizeObserver(updateMeasuredClearances)
  if (mapChromeRegion.value) clearanceObserver.observe(mapChromeRegion.value)
  if (bottomControlsRegion.value) clearanceObserver.observe(bottomControlsRegion.value)
  if (canvasBottomControls) clearanceObserver.observe(canvasBottomControls)
  if (dockRegion.value) clearanceObserver.observe(dockRegion.value)
  const hierarchyPanel = document.getElementById('workspace-hierarchy-panel')
  if (hierarchyPanel) clearanceObserver.observe(hierarchyPanel)
})

watch(() => [props.hierarchyVisible, props.isCompactViewport], () => nextTick(updateMeasuredClearances))

onBeforeUnmount(() => {
  clearanceObserver?.disconnect()
  clearanceObserver = undefined
})
type FocusableElement = (HTMLElement | SVGElement) & Pick<HTMLElement, 'focus'>
type FocusReturnTarget = { element: FocusableElement; selector?: string }
let focusBeforeCompact: FocusReturnTarget | null = null
let lastCompactPanel: WorkspacePanel | null = null

function panelContent(panel: WorkspacePanel): HTMLElement | null {
  return document.querySelector<HTMLElement>(panel === 'hierarchy'
    ? '#workspace-hierarchy-panel .workspace-side-panel-content'
    : '#workspace-inspector-panel .workspace-side-panel-content')
}

function panelTab(panel: WorkspacePanel): HTMLElement | null {
  return mapBoard.value?.querySelector<HTMLElement>(`.workspace-panel-tab[aria-controls="workspace-${panel}-panel"]`) ?? null
}

function focusPanel(panel: WorkspacePanel): void {
  panelContent(panel)?.querySelector<HTMLElement>(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
  )?.focus()
}

async function openPanel(panel: WorkspacePanel): Promise<void> {
  emit('open-panel', panel)
  await nextTick()
  if (!props.overlayOpen && (panel === 'hierarchy' ? props.hierarchyVisible : props.inspectorVisible)) focusPanel(panel)
}

// Closing from either the panel header or an entity Inspector must leave a reachable focus owner.
watch(() => [props.hierarchyVisible, props.inspectorVisible] as const, (visible, previous) => {
  if (typeof document === 'undefined' || props.isCompactViewport) return
  const active = document.activeElement
  for (const [index, panel] of (['hierarchy', 'inspector'] as const).entries()) {
    if (!previous[index] || visible[index] || !panelContent(panel)?.contains(active)) continue
    nextTick(() => {
      if (!props.overlayOpen && (document.activeElement === active || document.activeElement === document.body)) {
        restoreFocus(panelTab(panel))
      }
    })
  }
}, { flush: 'sync' })

function updateMeasuredClearances(): void {
  const board = mapBoard.value
  const dashboard = board?.parentElement
  if (!board || !dashboard) return
  const dashboardBounds = dashboard.getBoundingClientRect()
  const chromeBounds = mapChromeRegion.value?.getBoundingClientRect()
  const controlsBounds = bottomControlsRegion.value?.getBoundingClientRect()
  const canvasControlsBounds = canvasBottomControls?.getBoundingClientRect()
  const chromeClearance = chromeBounds ? Math.max(0, chromeBounds.bottom - dashboardBounds.top + 12) : 12
  const controlsTop = Math.min(controlsBounds?.top ?? dashboardBounds.bottom,
    canvasControlsBounds?.top ?? dashboardBounds.bottom)
  const controlsClearance = Math.max(0, dashboardBounds.bottom - controlsTop + 12)
  dashboard.style.setProperty('--workspace-map-chrome-clearance', `${chromeClearance}px`)
  dashboard.style.setProperty('--workspace-bottom-controls-clearance', `${controlsClearance}px`)
  // The tool guide floats above the dock's leading edge; start it after an open Hierarchy panel instead of under it.
  const hierarchyBounds = props.hierarchyVisible && !props.isCompactViewport
    ? document.getElementById('workspace-hierarchy-panel')?.getBoundingClientRect()
    : undefined
  const dockLeft = dockRegion.value?.getBoundingClientRect().left
  const guideInset = hierarchyBounds && dockLeft !== undefined ? Math.max(0, hierarchyBounds.right + 8 - dockLeft) : 0
  dashboard.style.setProperty('--workspace-tool-guide-inset', `${guideInset}px`)
}

function focusReturnTarget(element: Element | null): FocusReturnTarget | null {
  if (element instanceof HTMLElement) return { element }
  if (element instanceof SVGElement && typeof (element as SVGElement & { focus?: unknown }).focus === 'function') {
    const focusable = element as FocusableElement
    const stableAttribute = ['data-object-id', 'data-orbit-id', 'data-route-id', 'data-system-id']
      .find(attribute => element.hasAttribute(attribute))
    const stableId = stableAttribute ? element.getAttribute(stableAttribute) : null
    return {
      element: focusable,
      ...(stableAttribute && stableId ? { selector: `[${stableAttribute}="${CSS.escape(stableId)}"]` } : {}),
    }
  }
  return null
}

function restoreFocus(element: FocusableElement | null | undefined): boolean {
  if (!element || element === document.body || !element.isConnected || element.closest('[inert]')
    || element.matches(':disabled') || !element.getClientRects().length
    || getComputedStyle(element).visibility === 'hidden') return false
  element.focus()
  return document.activeElement === element
}

function focusFirstActivePanelControl(): void {
  if (typeof document === 'undefined') return
  const panel = props.compactPanel
  if (!panel) return
  focusPanel(panel)
}

function focusActivePanel(event: Event): void {
  event.preventDefault()
  nextTick(focusFirstActivePanelControl)
}

function redirectFocusFromLayoutRoot(event: FocusEvent): void {
  if (!props.compactModalOpen || props.overlayOpen || !props.compactPanel || event.target !== event.currentTarget) return
  const layoutRoot = event.currentTarget
  nextTick(() => {
    if (!props.compactModalOpen || props.overlayOpen || document.activeElement !== layoutRoot) return
    focusFirstActivePanelControl()
  })
}

watch(() => props.compactModalOpen, (open, wasOpen) => {
  if (typeof document === 'undefined') return
  if (open && !wasOpen) {
    focusBeforeCompact = focusReturnTarget(document.activeElement)
    lastCompactPanel = props.compactPanel
    nextTick(focusFirstActivePanelControl)
  } else if (!open && wasOpen) {
    const returnTarget = focusBeforeCompact
    const closedPanel = lastCompactPanel
    focusBeforeCompact = null
    lastCompactPanel = null
    nextTick(() => {
      if (props.compactModalOpen || props.overlayOpen || restoreFocus(returnTarget?.element)) return
      if (returnTarget?.selector && restoreFocus(document.querySelector<FocusableElement>(returnTarget.selector))) return
      if (closedPanel) restoreFocus(panelTab(closedPanel))
    })
  }
}, { flush: 'sync' })

watch(() => props.compactPanel, async panel => {
  if (!props.compactModalOpen || !panel) return
  lastCompactPanel = panel
  await nextTick()
  focusPanel(panel)
})
</script>

<style>
.map-editor-layout .workspace-panel-tab {
  position: absolute;
  z-index: 18;
  top: var(--workspace-map-chrome-clearance, 4.8rem);
  min-width: var(--control-size);
  gap: 0.65rem;
  padding: 0.8rem 0.6rem;
  writing-mode: vertical-rl;
  white-space: nowrap;
  background: var(--panel-raised);
  border-color: var(--line);
  color: var(--text-secondary);
  box-shadow: 0 0.3rem 0.8rem rgb(0 0 0 / 16%);
}
.map-editor-layout .workspace-panel-tab:hover {
  background: var(--accent-soft);
  color: var(--accent-hover);
}
.map-editor-layout .workspace-panel-tab-left {
  left: env(safe-area-inset-left, 0px);
  border-left: 0;
  border-radius: 0 0.4rem 0.4rem 0;
}
.map-editor-layout .workspace-panel-tab-right {
  right: env(safe-area-inset-right, 0px);
  border-right: 0;
  border-radius: 0.4rem 0 0 0.4rem;
}
@media (max-height: 450px) {
  .map-editor-layout .workspace-panel-tab {
    min-height: var(--control-size);
    padding: 0.6rem;
    writing-mode: horizontal-tb;
  }
}

.map-editor-layout.compact-modal-open #workspace-inspector-panel {
  display: flex;
  flex-direction: column;
}

.map-editor-layout.compact-modal-open #workspace-inspector-panel > .workspace-panel-surface {
  height: auto;
  min-height: 0;
  flex: 1 1 auto;
}

.map-editor-layout.compact-modal-open #workspace-inspector-panel .workspace-compact-recovery {
  position: relative;
  inset-inline: auto;
  bottom: auto;
  z-index: auto;
  flex: 0 0 auto;
  max-height: min(34dvh, 12rem);
  box-shadow: none;
}

.map-editor-layout.compact-modal-open #workspace-inspector-panel .workspace-side-panel-content-inspector {
  padding-bottom: 0;
}
</style>
