import { nextTick, useTemplateRef, watch, type ComponentPublicInstance } from 'vue'

/** Only move focus when a control in this panel is being replaced by the mode change. */
export function useInspectorEditFocus(editing: () => boolean, firstFieldId: () => string) {
  const panel = useTemplateRef<HTMLElement>('inspectorElement')
  const edit = useTemplateRef<ComponentPublicInstance>('editButton')
  watch(editing, async active => {
    const owner = document.activeElement
    if (!panel.value?.contains(owner) || (active && owner !== edit.value?.$el)) return
    await nextTick()
    if (!panel.value?.getClientRects().length || editing() !== active
      || (document.activeElement !== owner && document.activeElement !== document.body)) return
    const target = active ? document.getElementById(firstFieldId()) : edit.value?.$el
    if (target instanceof HTMLElement) target.focus()
  })
}
