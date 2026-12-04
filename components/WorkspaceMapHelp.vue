<template>
  <UModal
    v-model:open="open"
    title="Map editor help"
    :content="dialogContent"
    :ui="{
      content: 'w-[calc(100vw-2rem)] max-w-4xl max-h-[calc(100dvh-2rem)] overflow-hidden',
      body: 'flex min-h-0 overflow-hidden p-0',
    }"
  >
    <UButton
      ref="trigger"
      class="workspace-control"
      color="neutral"
      variant="outline"
      size="sm"
      aria-label="Help"
    >
      Help
    </UButton>

    <template #body>
      <div
        class="grid min-h-0 min-w-0 flex-1"
        :class="props.isCompactViewport ? 'grid-rows-[auto_minmax(0,1fr)]' : 'grid-cols-[11rem_minmax(0,1fr)]'"
      >
        <div
          ref="contentsPanel"
          :class="props.isCompactViewport ? 'min-w-0 border-b border-default px-4 py-2' : 'min-h-0 overflow-y-auto border-e border-default p-3'"
        >
          <UCollapsible
            :open="!props.isCompactViewport || contentsOpen"
            @update:open="contentsOpen = $event"
          >
            <UButton
              v-if="props.isCompactViewport"
              block
              color="neutral"
              variant="subtle"
              class="min-h-11"
              :trailing-icon="contentsOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
              label="Contents"
            />
            <template #content>
              <UNavigationMenu
                aria-label="Help contents"
                orientation="vertical"
                variant="link"
                :items="contents"
                :external-icon="false"
                :class="props.isCompactViewport ? 'mt-2 max-h-[45dvh] overflow-y-auto' : undefined"
                :ui="props.isCompactViewport ? { link: 'min-h-11' } : undefined"
              />
            </template>
          </UCollapsible>
        </div>

        <div
          ref="guide"
          class="min-h-0 min-w-0 overflow-y-auto p-4 text-sm leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:p-6"
          tabindex="0"
          role="region"
          aria-label="Map editor help guide"
        >
          <div class="grid gap-6">
            <section class="grid gap-2" aria-labelledby="map-help-navigation">
              <h3 id="map-help-navigation" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.navigation }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Scroll or pinch to zoom between the Jump Cluster and Zone detail. Drag empty map space with one finger to pan, or right-drag with a mouse. Use <strong>Fit map</strong> to see the whole Cluster.</li>
                <li>Use <strong>Center selected target</strong> to frame the inspected Zone, object, Orbit, or Jump Route.</li>
                <li>Choose <strong>Select</strong> and click an item. Open <strong>Inspect</strong> if its details are hidden.</li>
                <li>Browse <strong>Hierarchy</strong> by Zone or Jump Route. Type an object name in <strong>Search</strong> and select a result to locate it on the map.</li>
                <li>Use map filters to dim objects outside your criteria. Use Search filters to narrow the list of results by Type, visibility, or Field value.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-objects">
              <h3 id="map-help-objects" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.objects }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Choose <strong>Add</strong>, then an object type. Click inside a Zone, on an Orbit, or on a Jump Route. Choose the owning Zone if prompted. Keep clicking to add more of the same type, then choose <strong>Quit Add</strong>.</li>
                <li>Use <strong>Add Orbit</strong> and click an object to host the ring, or click empty space in a Zone to give it an unoccupied center. In <strong>Move</strong>, drag an unoccupied center onto an object to attach it.</li>
                <li>In <strong>Inspect</strong>, choose <strong>Edit</strong> to change an object's details and <strong>Apply changes</strong> to save them.</li>
                <li>Choose <strong>Move</strong> and drag an object. The ghost shows where the object and its hosted branch would land. Drag onto another Zone or a route to transfer the branch, then confirm the placement review if shown. Outside a valid target, an existing object stays on its current route or within its Zone's allowed bounds.</li>
                <li>In <strong>Select</strong>, Shift-click to add or remove objects from the selection. Right-click a selected object, choose <strong>Move selection</strong>, then drag one of the selected objects.</li>
                <li>In <strong>Move</strong>, select a Zone and choose <strong>Move selected Zone on map</strong>. Pick a location and choose <strong>Confirm move</strong>.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-routes">
              <h3 id="map-help-routes" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.routes }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Use <strong>Connect Zones</strong> to choose the two ends of a Jump Route. You can select a local Jump Point as the endpoint in either Zone or use an unknown exit for the destination.</li>
                <li>For example, drag an existing vessel from a Zone onto the route in <strong>Move</strong>, or choose <strong>Place on Jump Route…</strong> in <strong>Inspect</strong>. The vessel keeps its identity and hosted branch.</li>
                <li>Drag the object along the route or edit its <strong>Route position (%)</strong>. The position changes when you move it, so routes can also hold stationary obstacles. Use <strong>Detach…</strong> to place it in a Zone.</li>
                <li>Review the objects listed before confirming the deletion of a Jump Route. Deleting it also removes the objects and branches it carries.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-sharing">
              <h3 id="map-help-sharing" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.sharing }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Right-click a map item and choose <strong>Change Visibility</strong>. <strong>Hidden</strong> hides a location unless it is needed as an anonymous Orbit host. <strong>Unknown presence</strong> shows a marker. <strong>Known type</strong> also shows the type. <strong>Revealed</strong> shows the name.</li>
                <li>Players can open a <strong>Revealed</strong> Zone. Objects inside follow their own visibility settings.</li>
                <li>A <strong>Shared</strong> Jump Route appears when at least one endpoint Zone is visible. Hidden Zones are anonymized and logical Jump Point names stay private. An independently visible object can appear without revealing its private route.</li>
                <li>Choose <strong>Map files → Share with players → Preview player view</strong>. For example, reveal a station, add an entry in its player notes, and share a Field. The preview shows that information while the station's Warden notes stay private.</li>
                <li>Choose <strong>Play orbital animation</strong> at the bottom of the Warden map, player preview, or shared player map. Use the speed selector beside Play to slow down or speed up from <strong>1×</strong>. Objects on shorter Orbits complete a lap sooner. On the Warden map, playback continues while you browse and restores saved positions when you begin an edit, drag, resize, or addition. Enable <strong>Static</strong> in the object inspector to keep an object at its saved position relative to its Orbit.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-settings">
              <h3 id="map-help-settings" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.settings }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>In <strong>Settings → Display</strong>, adjust the minimum zoom for details, label density, and map animations. When opening the map, you can fit it or resume the last view.</li>
                <li>In <strong>Settings → Fields</strong>, review native Fields or add custom Fields. Set their values on objects and use those values as filter criteria.</li>
                <li>New Location keys must be unique across the Cluster, including objects on Jump Routes. Existing duplicate keys from older maps are retained.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-files">
              <h3 id="map-help-files" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.files }}</h3>
              <p>Under <strong>Map files → Export an image</strong>, Warden images can cover the entire Cluster, the current viewport, or one Zone. SVG stays sharp at any size. PNG works as a regular picture. Choose a player export for a public version.</p>
              <p>Under <strong>Map files → Download or back up</strong>, choose <strong>Download private Jump Cluster JSON</strong>. To recover the Cluster from that file, choose <strong>Import or restore → Restore Jump Cluster from JSON</strong> and review the replacement before confirming. If startup offers a local recovery, choose <strong>Restore last valid backup</strong>.</p>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Focus the map or one of its items, then press O for Objects, N for Annotations, S for Select, M for Move, or A to open Add.</li>
                <li>Press Ctrl+K on Windows or Linux, or Cmd+K on Mac, to open Search.</li>
                <li>Use the <strong>Undo</strong> and <strong>Redo</strong> toolbar buttons. Undo with Ctrl+Z or Cmd+Z. Redo with Ctrl+Shift+Z, Cmd+Shift+Z, or Ctrl+Y.</li>
                <li>Focus the map and use the arrow keys to pan. In Add, press Enter or Space to use the focused mark or the center of the view.</li>
                <li>Focus a map or Hierarchy item and press Shift+F10 or the Context Menu key to open its menu. Press Delete to remove an eligible selection, or Escape to cancel a gesture or leave Add.</li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import type { NavigationMenuItem } from '@nuxt/ui'
import type { ModalProps } from '@nuxt/ui/components/Modal.vue'
import { createDialogFocusTarget, restoreDialogFocus } from '../utils/dialog-focus'

const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{
  isCompactViewport: boolean
  externalOpener?: HTMLElement | null
  focusFallback?: () => void
}>()
const emit = defineEmits<{ 'active-change': [active: boolean] }>()
const trigger = ref<{ $el?: HTMLElement } | null>(null)
const contentsPanel = useTemplateRef<HTMLDivElement>('contentsPanel')
const guide = useTemplateRef<HTMLDivElement>('guide')
const contentsOpen = ref(false)
const sectionTitles = {
  navigation: 'Navigation',
  objects: 'Objects and Orbits',
  routes: 'Jump Routes',
  sharing: 'Player sharing',
  settings: 'Settings and Fields',
  files: 'Files and shortcuts',
}
const contents: NavigationMenuItem[] = Object.entries(sectionTitles).map(([section, label]) => ({
  label,
  href: `#map-help-${section}`,
  external: true,
  onClick: (event: MouseEvent) => {
    event.preventDefault()
    void focusSection(section)
  },
}))

async function focusSection(section: string): Promise<void> {
  contentsOpen.value = false
  await nextTick()
  const scrollArea = guide.value
  const heading = scrollArea?.querySelector<HTMLElement>(`#map-help-${section}`)
  if (!scrollArea || !heading) return
  heading.focus({ preventScroll: true })
  scrollArea.scrollTop += heading.getBoundingClientRect().top - scrollArea.getBoundingClientRect().top - 12
}

const dialogContent: ModalProps['content'] & { 'aria-modal': 'true' } = {
  'aria-modal': 'true',
  onCloseAutoFocus: (event) => {
    event.preventDefault()
    const opener = createDialogFocusTarget(props.externalOpener ?? null)
    void nextTick(async () => {
      if (open.value) return
      emit('active-change', false)
      await nextTick()
      if (open.value) return
      const desktopTrigger = createDialogFocusTarget(trigger.value?.$el ?? null)
      if (restoreDialogFocus(opener, desktopTrigger) === 'none') props.focusFallback?.()
    })
  },
}

watch(open, isOpen => {
  if (isOpen) emit('active-change', true)
  else contentsOpen.value = false
}, { flush: 'sync', immediate: true })

watch(() => props.isCompactViewport, async (compact) => {
  const panel = contentsPanel.value
  const active = panel?.ownerDocument.activeElement
  if (!open.value || !panel || !active || !panel.contains(active)) return
  if (compact ? contentsOpen.value : active.matches('a[href]')) return
  await nextTick()
  if (!open.value || props.isCompactViewport !== compact) return
  panel.querySelector<HTMLElement>(compact ? 'button' : 'a[href]')?.focus({ preventScroll: true })
})

onBeforeUnmount(() => {
  if (open.value) emit('active-change', false)
})
</script>
