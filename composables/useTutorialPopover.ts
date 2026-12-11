import { onScopeDispose, shallowRef } from 'vue'
import type { AllowedButtons, Driver } from 'driver.js'
import { createDialogFocusTarget, restoreDialogFocus } from '../utils/dialog-focus'

export interface TutorialPrompt {
  title: string
  description: string
  targets: readonly string[]
  revealTarget?: boolean
  action?: { label: string; run: () => void }
  back?: () => void
}

export const tutorialAddTarget = '[data-tutorial="add"]'
const fallbackTargets = [
  tutorialAddTarget,
  '[data-tutorial="annotation-add"]',
  '#workspace-inspector-panel button',
  '#workspace-hierarchy-panel button',
]
const openSelect = '[role="listbox"][data-state="open"]'
const compactFocusScope = '.map-editor-layout.compact-modal-open'
const portalFocusScope = '[role="dialog"][data-state="open"], [role="menu"][data-state="open"]'
const actionableTarget = 'button, input, [role="button"], [role="slider"], [data-orbit-edit-kind]'
const escapeLayers = [
  openSelect,
  '[role="menu"][data-state="open"]',
  '[role="dialog"][aria-modal="true"]:not(.workspace-resizable-panel)[data-state="open"]',
  '[aria-controls="workspace-add-menu"][aria-expanded="true"]',
  '.marker-color-chooser',
].join(', ')

function appearsInViewport(element: HTMLElement | SVGElement): boolean {
  const { left, top, right, bottom } = element.getBoundingClientRect()
  let visibleLeft = Math.max(0, left)
  let visibleTop = Math.max(0, top)
  let visibleRight = Math.min(window.innerWidth, right)
  let visibleBottom = Math.min(window.innerHeight, bottom)
  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const { overflowX, overflowY } = window.getComputedStyle(parent)
    if (overflowX === 'visible' && overflowY === 'visible') continue
    const clip = parent.getBoundingClientRect()
    if (overflowX !== 'visible') {
      visibleLeft = Math.max(visibleLeft, clip.left)
      visibleRight = Math.min(visibleRight, clip.right)
    }
    if (overflowY !== 'visible') {
      visibleTop = Math.max(visibleTop, clip.top)
      visibleBottom = Math.min(visibleBottom, clip.bottom)
    }
  }
  return visibleRight > visibleLeft && visibleBottom > visibleTop
}

function findTarget(selectors: readonly string[], inViewport = true): HTMLElement | SVGElement | null {
  for (const selector of selectors) {
    for (const element of document.querySelectorAll<HTMLElement | SVGElement>(selector)) {
      if (createDialogFocusTarget(element)?.isAvailable() && (!inViewport || appearsInViewport(element))) return element
    }
  }
  return null
}

function escapeDriverText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

/** Owns the client-only Driver layer, leaving map gestures and focus in the editor during actions. */
export function useTutorialPopover(
  fallback: () => HTMLElement | null,
  editorOwnsEscape: () => boolean,
  onDismiss: () => void,
) {
  const announcement = shallowRef('')
  let driver: Driver | undefined
  let prompt: TutorialPrompt | undefined
  let presented: TutorialPrompt | undefined
  let revealedTarget: HTMLElement | SVGElement | null = null
  let target: Element | null = null
  let bounds: DOMRect | undefined
  let observer: MutationObserver | undefined
  let frame = 0
  let generation = 0
  let returnTo: ReturnType<typeof createDialogFocusTarget> = null

  function targetToReveal(current: TutorialPrompt) {
    return current.revealTarget ? findTarget(current.targets.slice(0, 1), false) : null
  }

  function present() {
    if (!prompt || !driver || document.querySelector(openSelect)) return
    const current = prompt
    const reveal = targetToReveal(current)
    if (reveal && (current !== presented || reveal !== revealedTarget) && !appearsInViewport(reveal)) {
      reveal.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
    revealedTarget = reveal
    presented = current
    target?.removeAttribute('data-tutorial-cue')
    target = findTarget(current.targets)
    if (target?.matches(actionableTarget) && !target.matches('[aria-label="Quit Add and return to Select"]')) {
      target.setAttribute('data-tutorial-cue', '')
    }
    bounds = target?.getBoundingClientRect()
    const showButtons: AllowedButtons[] = ['close']
    if (current.back) showButtons.push('previous')
    if (current.action) showButtons.push('next')
    const navigationFocus = document.activeElement?.classList.contains('driver-popover-footer-btn')
    const activeButton = document.activeElement
    driver.highlight({
      element: target ?? undefined,
      popover: {
        title: escapeDriverText(current.title),
        description: escapeDriverText(current.description),
        side: target?.closest('.workspace-dock, .orbital-playback-controls') ? 'top' : undefined,
        showButtons,
        prevBtnText: 'Back',
        onPrevClick: current.back,
        nextBtnText: current.action?.label,
        onNextClick: current.action?.run,
      },
    })
    if (navigationFocus && activeButton && !createDialogFocusTarget(
      activeButton instanceof HTMLElement ? activeButton : null,
    )?.isAvailable()) {
      const next = current.action ? '.driver-popover-next-btn' : '.driver-popover-prev-btn'
      document.querySelector<HTMLElement>(`.editor-tutorial-popover ${next}`)?.focus()
    }
  }

  function trackTargets() {
    if (frame) return
    frame = window.requestAnimationFrame(() => {
      frame = 0
      if (!prompt || document.querySelector(openSelect)) return
      if (prompt !== presented || targetToReveal(prompt) !== revealedTarget || findTarget(prompt.targets) !== target) {
        present()
        return
      }
      const current = target?.getBoundingClientRect()
      if (current && bounds && (
        current.x !== bounds.x || current.y !== bounds.y
        || current.width !== bounds.width || current.height !== bounds.height
      )) {
        bounds = current
        driver?.refresh()
      }
    })
  }

  function onEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !prompt || event.isComposing || event.defaultPrevented
      || editorOwnsEscape() || document.querySelector(escapeLayers)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    dismiss()
  }

  function dismiss(restoreFocus = true) {
    const wasOpen = Boolean(prompt)
    generation += 1
    prompt = undefined
    presented = undefined
    revealedTarget = null
    announcement.value = ''
    observer?.disconnect()
    observer = undefined
    if (frame) window.cancelAnimationFrame(frame)
    frame = 0
    if (wasOpen) window.removeEventListener('keydown', onEscape, true)
    if (wasOpen) window.removeEventListener('scroll', trackTargets, true)
    driver?.destroy()
    driver = undefined
    target?.removeAttribute('data-tutorial-cue')
    target = null
    bounds = undefined
    if (wasOpen && restoreFocus) {
      const fallbackTarget = findTarget(fallbackTargets)
      restoreDialogFocus(returnTo, createDialogFocusTarget(fallbackTarget ?? fallback()))
    }
    returnTo = null
    if (wasOpen) onDismiss()
  }

  async function show(next: TutorialPrompt, focusEditor = false) {
    if (!import.meta.client) return
    const opening = !prompt
    prompt = next
    if (opening) {
      if (focusEditor) createDialogFocusTarget(findTarget(fallbackTargets))?.focus()
      const active = document.activeElement
      returnTo = createDialogFocusTarget(
        (active instanceof HTMLElement || active instanceof SVGElement) && active !== document.body ? active : null,
      )
      window.addEventListener('keydown', onEscape, true)
      window.addEventListener('scroll', trackTargets, { capture: true, passive: true })
    }
    announcement.value = `${next.title}. ${next.description}`
    if (!driver) {
      const request = ++generation
      try {
        const [module] = await Promise.all([import('driver.js'), import('../assets/css/editor-tutorial.css')])
        if (request !== generation || !prompt) return
        driver = module.driver({
          animate: false,
          scrollIntoView: false,
          allowPageInteraction: true,
          overlayOpacity: 0.18,
          focus: 'none',
          allowKeyboardControl: false,
          overlayClickBehavior: 'none',
          closeBtnLabel: 'Close tutorial',
          popoverClass: 'editor-tutorial-popover',
          onCloseClick: () => dismiss(),
          onPopoverRender: ({ wrapper }) => {
            wrapper.setAttribute('aria-modal', 'false')
          },
          onPopoverPositioned: ({ wrapper }) => {
            // Stay inside the modal focus scope, but escape its transform and clipping.
            // Driver reparents on refresh, so restore the top layer each time.
            const scope = target?.closest(portalFocusScope) ?? findTarget([portalFocusScope])
              ?? document.querySelector(compactFocusScope)
            if (scope) {
              if (wrapper.parentElement !== scope) scope.append(wrapper)
              wrapper.setAttribute('popover', 'manual')
              if (!wrapper.matches(':popover-open')) wrapper.showPopover()
            } else {
              if (wrapper.matches(':popover-open')) wrapper.hidePopover()
              wrapper.removeAttribute('popover')
            }
          },
        })
        observer = new MutationObserver(trackTargets)
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-state', 'inert', 'hidden', 'aria-hidden', 'aria-selected', 'aria-pressed', 'aria-expanded', 'disabled', 'transform', 'cx', 'cy', 'rx', 'ry'],
        })
      } catch {
        if (request !== generation) return
        dismiss()
        announcement.value = 'Tutorial could not open. Try again from Help.'
        return
      }
    }
    present()
  }

  onScopeDispose(() => dismiss(false))
  return { show, dismiss, announcement }
}
