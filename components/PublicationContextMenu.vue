<template>
  <UDropdownMenu
    :open="Boolean(menuRequest)"
    :items="items"
    :modal="true"
    :content="contentOptions"
    :ui="{ content: 'publication-menu-surface min-w-48' }"
    @update:open="onOpenChange"
  >
    <template #default>
      <span class="pointer-events-none sr-only" tabindex="-1">Map item actions</span>
    </template>
    <template #content-top="{ sub }">
      <span v-if="!sub" :ref="captureMenuContent" class="hidden" aria-hidden="true" />
    </template>
    <template #item-label="{ item }">
      <span v-if="'onSelect' in item && item.onSelect === visibilityHelpItem.onSelect" @vue:mounted="emit('visibility-help-shown')">{{ item.label }}</span>
      <span v-else :data-tutorial="item.label === 'Change Visibility' ? 'change-visibility' : undefined">{{ item.label }}</span>
    </template>
  </UDropdownMenu>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { useFilter } from '@nuxt/ui/composables'
import type { PublicationMode } from '../domain/workspace'
import type { DiscoveryMenuDestination, PublicationMenuView } from '../composables/editor-workflows/publication-types'
import { useDialogCloseFocusBarrier } from '../composables/useDialogCloseFocusBarrier'
import { publicationModes, publicationPresentation } from '../utils/publication-presentation'

const props = defineProps<{
  request: PublicationMenuView | null
  clipboardRequest?: Pick<PublicationMenuView, 'clientPoint' | 'restoreFocus'> | null
  copyAvailable?: boolean
  pasteAvailable?: boolean
  deleteLabel?: string
  currentMode: PublicationMode | null
  routeShared?: boolean
  emptyOrbit?: boolean
  lastSystem?: boolean
  saving?: boolean
  busy?: boolean
  moveSelectionAvailable?: boolean
  allowVisibilityHelp?: () => boolean
  discoveries: ReadonlyArray<{ id: string; name: string }>
}>()

const emit = defineEmits<{
  select: [mode: PublicationMode]
  'share-route': [shared: boolean]
  'stage-discovery': [destination: DiscoveryMenuDestination]
  edit: []
  delete: []
  'move-selection': []
  copy: []
  paste: []
  dismiss: []
  'visibility-help-shown': []
  'visibility-help': []
}>()

const menuRequest = computed(() => props.request ?? props.clipboardRequest ?? null)
const closeFocus = useDialogCloseFocusBarrier(computed(() => menuRequest.value !== null))
const { filter: filterDiscoveries } = useFilter()
const discoveryQuery = ref('')
const matchingDiscoveries = computed(() => filterDiscoveries([...props.discoveries].reverse(), discoveryQuery.value, ['name']))
let discoveryFilterInput: HTMLInputElement | null = null
let resetDiscoveryInputOnFocus = true

function onDiscoveryFilterInput(event: Event): void {
  if (!(event.target instanceof HTMLInputElement)) return
  discoveryFilterInput = event.target
  discoveryQuery.value = event.target.value
}

function onDiscoveryFilterKeydown(event: KeyboardEvent): void {
  // Nuxt UI clears its filter model on Escape without emitting a native input event.
  if (event.key === 'Escape' && !event.isComposing) discoveryQuery.value = ''
}

function onDiscoveryFilterFocus(event: FocusEvent): void {
  if (!(event.target instanceof HTMLInputElement)) return
  discoveryFilterInput = event.target
  if (!resetDiscoveryInputOnFocus) return
  resetDiscoveryInputOnFocus = false
  discoveryFilterInput.value = ''
  discoveryFilterInput.dispatchEvent(new Event('input', { bubbles: true }))
}

function resetDiscoveryFilter(): void {
  discoveryQuery.value = ''
  resetDiscoveryInputOnFocus = true
  // Nuxt UI owns the nested input model; use its native input event to reset it on reopening.
  if (!discoveryFilterInput?.isConnected) return
  resetDiscoveryInputOnFocus = false
  discoveryFilterInput.value = ''
  discoveryFilterInput.dispatchEvent(new Event('input', { bubbles: true }))
}

defineExpose({ whenClosingFocusSettled: closeFocus.whenClosingFocusSettled })

const virtualAnchor = computed(() => ({
  getBoundingClientRect() {
    const point = menuRequest.value?.clientPoint ?? { x: 0, y: 0 }
    return new DOMRect(point.x, point.y, 0, 0)
  },
}))

const contentOptions = computed(() => ({
  reference: virtualAnchor.value,
  side: 'bottom' as const,
  align: 'start' as const,
  sideOffset: 0,
  collisionPadding: 8,
  onCloseAutoFocus,
}))

const requestByContent = new WeakMap<Element, NonNullable<typeof menuRequest.value>>()
const contentAnchor = shallowRef<Element | null>(null)
const showVisibilityHelp = ref(false)

function rememberContent(content: Element, request: NonNullable<typeof menuRequest.value>): void {
  requestByContent.set(content, request)
  // Reka dispatches close autofocus from the Popper wrapper, outside the inner menu element.
  const scope = content.closest('[data-reka-popper-content-wrapper]')
  if (scope) requestByContent.set(scope, request)
}

function captureMenuContent(value: unknown): void {
  const anchor = value instanceof Element ? value : null
  contentAnchor.value = anchor
  const request = menuRequest.value
  const content = anchor?.closest('[role="menu"]')
  if (request && content) rememberContent(content, request)
}

watch(menuRequest, (request) => {
  showVisibilityHelp.value = Boolean(props.request && props.allowVisibilityHelp?.())
  resetDiscoveryFilter()
  const content = contentAnchor.value?.closest('[role="menu"]')
  if (request && content) rememberContent(content, request)
}, { flush: 'sync' })

const visibilityHelpItem = {
  label: 'Show me how visibility works',
  icon: 'i-lucide-lightbulb',
  onSelect: () => emit('visibility-help'),
}

const publicationItems = computed(() => [
  {
    label: 'Edit',
    icon: 'i-lucide-pencil',
    disabled: props.busy,
    onSelect: () => emit('edit'),
  },
  ...(props.moveSelectionAvailable ? [{
    label: 'Move selection',
    icon: 'i-lucide-move',
    disabled: props.busy,
    onSelect: () => emit('move-selection'),
  }] : []),
  {
    label: 'Change Visibility',
    icon: 'i-lucide-eye',
    disabled: props.busy || props.emptyOrbit,
    content: {
      prioritizePosition: true,
      collisionPadding: 8,
    },
    children: [
      ...(showVisibilityHelp.value ? [visibilityHelpItem] : []),
      ...(props.request?.target.kind === 'route'
      ? [false, true].map(shared => ({
          type: 'checkbox' as const,
          checked: props.routeShared === shared,
          label: shared ? 'Shared with players' : 'Private',
          icon: shared ? 'i-lucide-eye' : 'i-lucide-eye-off',
          onUpdateChecked: () => undefined,
          onSelect: () => emit('share-route', shared),
        }))
      : [
          ...(props.request?.target.kind === 'orbit'
            ? [{ type: 'label' as const, label: 'Objects on this Orbit and its branches' }]
            : []),
          ...publicationModes.map((mode) => {
            const presentation = publicationPresentation(mode)
            return {
              type: 'checkbox' as const,
              checked: props.currentMode === mode,
              label: presentation.label,
              icon: presentation.icon,
              onUpdateChecked: () => undefined,
              onSelect: () => emit('select', mode),
            }
          }),
        ]),
    ],
  },
  ...(props.request && props.request.target.kind !== 'orbit' ? [{
    label: 'Add to discovery',
    icon: 'i-lucide-list-plus',
    disabled: props.busy,
    content: { prioritizePosition: true, collisionPadding: 8, onOpenAutoFocus: resetDiscoveryFilter },
    filter: props.discoveries.length > 0 && {
      placeholder: 'Filter discoveries…',
      icon: 'i-lucide-search',
      onInput: onDiscoveryFilterInput,
      onKeydown: onDiscoveryFilterKeydown,
      onFocus: onDiscoveryFilterFocus,
    },
    ignoreFilter: true,
    children: [
      [{
        label: 'New discovery…',
        icon: 'i-lucide-plus',
        onSelect: () => emit('stage-discovery', { kind: 'new' }),
      }],
      matchingDiscoveries.value.length
        ? matchingDiscoveries.value.map(discovery => ({
            label: discovery.name,
            icon: 'i-lucide-list',
            onSelect: () => emit('stage-discovery', { kind: 'existing', id: discovery.id }),
          }))
        : discoveryQuery.value ? [{ type: 'label' as const, label: 'No matching discoveries.' }] : [],
    ],
  }] : []),
])

const items = computed(() => [
  ...(props.request ? publicationItems.value : []),
  ...(props.copyAvailable ? [{ label: 'Copy', icon: 'i-lucide-copy', onSelect: () => emit('copy') }] : []),
  ...(props.pasteAvailable ? [{ label: 'Paste', icon: 'i-lucide-clipboard-paste', onSelect: () => emit('paste') }] : []),
  ...(props.deleteLabel ? [{
    label: props.deleteLabel,
    description: props.lastSystem ? 'A Jump Cluster must keep at least one Zone.' : undefined,
    icon: 'i-lucide-trash-2',
    color: 'error' as const,
    disabled: props.busy || props.lastSystem || props.saving,
    onSelect: () => emit('delete'),
  }] : []),
])

function onOpenChange(open: boolean): void {
  if (!open) emit('dismiss')
}

async function onCloseAutoFocus(event: Event): Promise<void> {
  event.preventDefault()
  const content = event.target instanceof Element ? event.target : null
  const request = content ? requestByContent.get(content) : null
  try {
    if (request) await request.restoreFocus(content)
  } finally {
    await nextTick()
    closeFocus.settleClosingFocus()
  }
}
</script>
