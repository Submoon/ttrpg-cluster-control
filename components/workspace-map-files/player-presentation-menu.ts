import type { DropdownMenuItem } from '@nuxt/ui'

/** Menu presentation only; the existing presentation session still owns the player window. */
export function playerPresentationMenuItems(
  state: { active: boolean; starting: boolean; targetKind: 'zone' | 'route' | 'zone-object' | 'branch-object' | null },
  actions: { start(): void | Promise<unknown>; closeMenu(): Promise<boolean>; frameView(): void; frameElement(): void; openObject(): void },
): DropdownMenuItem[] {
  const afterMenuClose = (action: () => void) => async () => {
    if (await actions.closeMenu()) action()
  }
  return [
    { type: 'label', label: 'Live presentation · updates with your map' },
    { menuValue: 'start-presentation', label: state.starting ? 'Connecting presentation…' : state.active ? 'Presentation active' : 'Start presentation',
      icon: 'i-lucide-monitor-up', disabled: state.starting || state.active, onSelect: () => { void actions.start() } },
    { menuValue: 'frame-view', label: 'Frame on view', icon: 'i-lucide-scan', disabled: !state.active, onSelect: afterMenuClose(actions.frameView) },
    { menuValue: 'frame-element', label: 'Frame on element', icon: state.targetKind === 'route' ? 'i-lucide-route' : 'i-lucide-crosshair',
      disabled: !state.active || !state.targetKind, onSelect: afterMenuClose(actions.frameElement) },
    { menuValue: 'frame-element-details', label: 'Frame on element and open details', icon: 'i-lucide-scan-eye',
      disabled: !state.active || (state.targetKind !== 'zone-object' && state.targetKind !== 'branch-object'), onSelect: afterMenuClose(actions.openObject) },
  ]
}
