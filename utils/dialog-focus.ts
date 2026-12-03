export interface DialogFocusTarget {
  isAvailable(): boolean
  focus(): boolean | void
}

/** Wraps a DOM target with checks for removal, disabled state, and hidden modal backgrounds. */
export function createDialogFocusTarget(element: HTMLElement | SVGElement | null): DialogFocusTarget | null {
  if (!element) return null
  return {
    isAvailable: () => {
      if (!element.isConnected
        || element.matches(':disabled')
        || element.closest('[inert], [aria-hidden="true"], [aria-disabled="true"], .sr-only')
        || element.getClientRects().length === 0) return false
      const style = window.getComputedStyle(element)
      return style.display !== 'none' && style.visibility !== 'hidden'
    },
    focus: () => {
      element.focus({ preventScroll: true })
      return element.ownerDocument.activeElement === element
    },
  }
}

/** Returns focus to a usable opener or, when it was removed, to the supplied page fallback. */
export function restoreDialogFocus(
  opener: DialogFocusTarget | null,
  fallback: DialogFocusTarget | null,
): 'opener' | 'fallback' | 'none' {
  if (opener?.isAvailable() && opener.focus() !== false) return 'opener'
  if (fallback?.isAvailable() && fallback.focus() !== false) return 'fallback'
  return 'none'
}
