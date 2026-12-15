import { nextTick, useTemplateRef, watch, type ComponentPublicInstance } from 'vue'

/** Only move focus when a control in this panel is being replaced by the mode change. */
export function useInspectorEditFocus(editing: () => boolean, saving: () => boolean, firstFieldId: () => string) {
  const panel = useTemplateRef<HTMLElement>('inspectorElement')
  const edit = useTemplateRef<ComponentPublicInstance>('editButton')
  let completionOwner: Element | null = null

  function rememberCompletionFocus() {
    const owner = document.activeElement
    completionOwner = panel.value?.contains(owner) ? owner : null
  }

  watch([editing, saving], async ([active, busy], [wasActive]) => {
    const owner = document.activeElement
    if (active) {
      if (wasActive || owner !== edit.value?.$el) return
      completionOwner = null
      await nextTick()
      if (editing() && panel.value?.getClientRects().length && (document.activeElement === owner || document.activeElement === document.body)) {
        document.getElementById(firstFieldId())?.focus()
      }
      return
    }

    // Apply may disable its focused button before the session closes. Discard is synchronous.
    if (wasActive && panel.value?.contains(owner)) completionOwner = owner
    if (!completionOwner || busy) return
    await nextTick()
    const previous = completionOwner
    completionOwner = null
    if (previous && !editing() && !saving() && panel.value?.getClientRects().length
      && (document.activeElement === previous || document.activeElement === document.body)) {
      edit.value?.$el?.focus()
    }
  })
  return rememberCompletionFocus
}
