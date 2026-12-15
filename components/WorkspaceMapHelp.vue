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
                @vue:mounted="restoreContentsFocus"
                :class="props.isCompactViewport ? 'mt-2 max-h-[45dvh] overflow-y-auto' : undefined"
                :ui="{ link: props.isCompactViewport ? 'min-h-11' : undefined, linkLabel: 'whitespace-normal' }"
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
            <slot name="tutorials" />
            <section class="grid gap-2" aria-labelledby="map-help-start">
              <h3 id="map-help-start" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.start }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>On your first visit, enter a Jump Cluster name and a First Zone name, then choose <strong>Create local workspace</strong>. The first Zone starts empty.</li>
                <li>Your current Cluster is saved in this browser. Return here in the same browser to continue. Clearing this site's browser data can remove the local workspace.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-navigation">
              <h3 id="map-help-navigation" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.navigation }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>The <strong>Tool guide</strong> beside the dock lists the gestures of the active tool and how to move around the map. Collapse it, or choose whether it starts shown in <strong>Settings → Display</strong>.</li>
                <li>Scroll or pinch to zoom between the Jump Cluster and Zone detail. Drag empty map space with one finger to pan, or right-drag with a mouse. Use <strong>Fit map</strong> to see the whole Cluster.</li>
                <li>Use <strong>Hierarchy</strong> to browse Zones, Jump Routes, objects, and Orbits. Select an item and open <strong>Inspect</strong> to see its details.</li>
                <li>Type a name in <strong>Search</strong> and select a result to locate it. Map filters dim items on the map; Search filters narrow results. Their type, visibility, and Field criteria are separate.</li>
                <li>Use the <strong>Hierarchy</strong> tab on the left edge of the map and <strong>Inspect</strong> on the right to reopen a closed panel. Close panels from their own headers; drafts are preserved. On a small screen, close the current panel before opening the other. Right-click a map or Hierarchy item with a mouse to open its menu.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-objects">
              <h3 id="map-help-objects" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.objects }}</h3>
              <h4 class="m-0 text-sm font-medium">Create and edit</h4>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Choose <strong>Add → Add Zone</strong> and click clear Cluster space outside existing Zone frames and names. New Zones start as <strong>Revealed</strong>.</li>
                <li>Choose <strong>Add</strong> and an object type, then click in a Zone, on an Orbit, or on a Jump Route. Choose an owning Zone if asked. Add mode stays active until you choose <strong>Done</strong>. New objects start at <strong>Known type</strong>.</li>
                <li>Choose <strong>Add Orbit</strong>, then click an object to host it or clear space in a Zone for an unoccupied center. In Inspect, choose <strong>Edit</strong>, then <strong>Apply changes</strong> or <strong>Discard changes</strong> to complete an object edit.</li>
              </ul>
              <h4 class="m-0 text-sm font-medium">Move and resize</h4>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>In <strong>Move</strong>, drag an object within its Zone, to another Zone, or onto a route. Follow the placement review when one appears.</li>
                <li>On the Cluster map, select a Zone to show its resize handles; drag the Zone name to move it. <strong>Move selected Zone on map</strong> remains available in Move mode.</li>
                <li>In <strong>Select</strong>, Shift-, Ctrl-, or Cmd-click objects to toggle group membership. Drag a rectangle from empty space to select a group, or long-press objects on touch to toggle them. In Select or Move, drag a selected object to move the group, including across Zones.</li>
                <li>Select an Orbit to show its editing handles. Drag the appropriate handle to resize or rotate it. In Move, drag an unoccupied Orbit center onto an object to attach it.</li>
              </ul>
              <h4 class="m-0 text-sm font-medium">Preview orbital motion</h4>
              <p>Choose <strong>Play orbital animation</strong> at the bottom of the Warden map, player preview, or reader. Use the speed selector to change playback speed. Shorter Orbits complete a lap sooner. Warden playback restores saved positions when you begin editing, dragging, resizing, or adding. Enable <strong>Static</strong> in an object's Inspector to keep its position on its Orbit.</p>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-routes">
              <h3 id="map-help-routes" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.routes }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Choose <strong>Add → Add Jump Route</strong>, then the two endpoint Zones; local Jump Points are optional. An unknown exit can be the destination. New routes start <strong>Shared</strong>; review their visibility before sharing.</li>
                <li>In <strong>Move</strong>, drag an object onto a route, or choose <strong>Place on Jump Route…</strong> in Inspect. The object keeps its identity and hosted branch. Use <strong>Detach…</strong> to place it back in a Zone.</li>
                <li>Change a route object's <strong>Route position (%)</strong> to move it along the route. Before deleting a route, review the objects and branches that will be removed with it.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-annotations">
              <h3 id="map-help-annotations" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.annotations }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Choose <strong>Annotations</strong> in the dock, then <strong>Add annotation</strong>. Select a tool and follow its instructions on the map. For a polygon, use <strong>Undo point</strong> to remove the last vertex. Select the first vertex again or choose <strong>Finish polygon</strong> to close it. Set the label and color in Inspect, then save.</li>
                <li>Choose <strong>Edit</strong> in Inspect for the selected annotation. Select a vertex to drag it or move it with arrow keys; click an edge to insert a vertex. Use <strong>Remove vertex</strong> or Delete when the shape has enough vertices left. Edited rectangles become polygons and lines become polylines.</li>
                <li>In Select, use Shift-, Ctrl-, or Cmd-click, an empty-space rectangle, or touch long-press to select annotations. Drag a selected mark to move the group; Move can also drag an unselected mark. Use the context menu to set <strong>Private</strong> or <strong>Shared</strong>. Shared Zone annotations also require a Revealed Zone.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-sharing">
              <h3 id="map-help-sharing" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.sharing }}</h3>
              <h4 class="m-0 text-sm font-medium">Choose what players can see</h4>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Right-click a map or Hierarchy item and choose <strong>Change Visibility</strong>, or use the visibility buttons in <strong>Inspect</strong>. <strong>Hidden</strong> withholds it; <strong>Unknown presence</strong> shows an anonymous marker; <strong>Known type</strong> shows its type; <strong>Revealed</strong> shows its name and, for an object, its player text.</li>
                <li>A Zone's map contents are available only when that Zone is <strong>Revealed</strong>. Inside it, each object's own visibility setting applies. A Hidden object may still appear as an unnamed Orbit host when a visible Orbit occupant depends on it.</li>
                <li>A Shared Jump Route appears when at least one endpoint Zone is visible; a Hidden endpoint stays anonymous, and a route with two Hidden endpoints stays withheld. An independently visible route branch can appear without sharing its route.</li>
                <li><strong>Player text</strong> is public only for a Revealed object. <strong>GM notes</strong> are private and are never included in player views.</li>
                <li>In <strong>Settings → Fields</strong>, enable <strong>Share with players</strong> for a native or custom definition. Use <strong>Hide this value from players</strong> on an object to mask its value.</li>
                <li>From an item context menu, use <strong>Add to discovery</strong> to plan visibility changes. Open <strong>Players → Prepared discoveries</strong>, choose <strong>Review player result</strong>, then <strong>Apply discovery</strong> when ready. The review identifies objects still withheld by a Zone and routes withheld by hidden endpoints.</li>
              </ul>
              <h4 class="m-0 text-sm font-medium">Preview or share</h4>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Use <strong>Players → Preview player view</strong> to check committed public content. <strong>Players → Start presentation</strong> opens a separate window that follows applied public changes; its framing commands direct the player view.</li>
                <li>Under <strong>Players</strong>, <strong>Generate player link</strong> creates an immutable snapshot. Anyone with the link can read and copy its shared data; there is no way to revoke a link. Later Warden edits do not change a link already created.</li>
                <li>The complete URL is limited to 8,192 UTF-8 bytes; messengers may accept less. If a link is too large or compression is unavailable, choose <strong>Export player JSON</strong>. <strong>Open player reader</strong> opens <strong>/player</strong>, where recipients choose <strong>Open player JSON</strong>. Reloading a link restores its snapshot; reloading a file tab requires reopening the file. The hosted app is still needed.</li>
              </ul>
              <p>New Zones start <strong>Revealed</strong> and new objects <strong>Known type</strong>. Review the preview before distributing a link or file. Public documents exclude GM notes and private Fields; private backups and Warden images can include secrets.</p>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-files">
              <h3 id="map-help-files" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.files }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Under <strong>Map files → Download or back up</strong>, choose <strong>Download private Jump Cluster JSON</strong> for a complete editable backup. It contains private Warden notes.</li>
                <li>Under <strong>Map files → Import or restore</strong>, <strong>Restore Jump Cluster from JSON</strong> replaces the active Cluster after review. <strong>Add a Zone from JSON</strong> adds an independent Zone copy instead.</li>
                <li>If startup offers <strong>Restore last valid backup</strong>, it restores one local recovery copy, not an archive of past versions. If saving fails, use the offered retry or JSON recovery action. Download an independent backup regularly; images are not editable backups.</li>
                <li>Under <strong>Export an image</strong>, choose Warden or Player PNG/SVG. Warden images include private content; Player images include only player-visible content. Warden exports can cover the Cluster, current view, or one Zone.</li>
                <li>The local workspace and recovery copy live in this browser. Optional Google Drive and Dropbox backups require provider setup and sign-in; retention targets the ten newest dated backups per provider account across Clusters. Follow cleanup warnings and retain independent JSON copies for longer retention. These backups do not automatically synchronize browsers.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-sessions">
              <h3 id="map-help-sessions" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.sessions }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Open <strong>Encounter table</strong> from a Zone, object, or Jump Route in Inspect. Create a table, add entries, and assign d100 ranges to enable random draws; you can also choose an entry directly.</li>
                <li>Recorded results appear in the session journal, including manual choices and random rolls. Open <strong>Encounter journal</strong> from the toolbar for session results. Reloading or replacing the workspace clears the journal; saved tables stay in private backups.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-settings">
              <h3 id="map-help-settings" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.settings }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>In <strong>Settings → Display</strong>, adjust minimum detail zoom, label density, map animation, and whether the map fits or resumes its last view when opened. These preferences and the remembered camera are stored separately from map backups.</li>
                <li>In <strong>Settings → Fields</strong>, configure native and custom Fields, their choices, and player sharing. Assign Field values in an object's Inspector and use them in map and Search filters.</li>
              </ul>
            </section>

            <section class="grid gap-2" aria-labelledby="map-help-shortcuts">
              <h3 id="map-help-shortcuts" class="m-0 text-base font-semibold" tabindex="-1">{{ sectionTitles.shortcuts }}</h3>
              <ul class="m-0 grid list-disc gap-1.5 pl-5">
                <li>Focus the map or a map item: <strong>O</strong> Objects, <strong>N</strong> Annotations, <strong>S</strong> Select, <strong>M</strong> Move, <strong>A</strong> open Add, and <strong>?</strong> show or hide the tool guide. Text fields and open menus keep their own keys.</li>
                <li>Press <strong>Ctrl+K</strong> on Windows or Linux, or <strong>Cmd+K</strong> on Mac, to open Search. Focus the map and use the arrow keys to pan.</li>
                <li>Use <strong>Undo</strong> and <strong>Redo</strong>, or Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. Ctrl+Y also redoes on Windows and Linux. History is cleared when you reopen the workspace and may be unavailable while a draft is open or a save is pending.</li>
                <li>In Add, press Enter or Space to place on the focused map item or at the view center. Press Shift+F10 or the Context Menu key on a focused map item to open its menu. Press Delete to remove an eligible selection or Escape to cancel a gesture or leave Add.</li>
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
import { mapHelpSections, type MapHelpSection } from '../utils/map-tool-guides'

const open = defineModel<boolean>('open', { required: true })
/** A section to show when Help opens, such as the tool guide's link; cleared once it has been shown. */
const section = defineModel<MapHelpSection | null>('section', { default: null })
const props = defineProps<{
  isCompactViewport: boolean
  externalOpener?: HTMLElement | null
  focusFallback?: () => void
}>()
const emit = defineEmits<{ 'active-change': [active: boolean]; closed: [] }>()
const trigger = ref<{ $el?: HTMLElement } | null>(null)
const contentsPanel = useTemplateRef<HTMLDivElement>('contentsPanel')
const guide = useTemplateRef<HTMLDivElement>('guide')
const contentsOpen = ref(false)
const sectionTitles = mapHelpSections
const contents: NavigationMenuItem[] = (Object.entries(sectionTitles) as [MapHelpSection, string][]).map(([section, label]) => ({
  label,
  href: `#map-help-${section}`,
  external: true,
  onClick: (event: MouseEvent) => {
    event.preventDefault()
    void focusSection(section)
  },
}))

async function focusSection(section: MapHelpSection): Promise<void> {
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
      emit('closed')
    })
  },
}

watch(open, isOpen => {
  if (isOpen) emit('active-change', true)
  else contentsOpen.value = false
}, { flush: 'sync', immediate: true })

watch([open, guide], async ([isOpen, scrollArea]) => {
  const requested = section.value
  if (!isOpen || !scrollArea || !requested) return
  section.value = null
  await focusSection(requested)
})

let pendingContentsFocus: { compact: boolean; panel: HTMLDivElement; opener: Element } | null = null

function restoreContentsFocus(): void {
  const pending = pendingContentsFocus
  if (!pending || !open.value || props.isCompactViewport !== pending.compact
    || contentsPanel.value !== pending.panel) return
  const target = pending.panel.querySelector<HTMLElement>(pending.compact ? 'button' : 'a[href]')
  if (!target) return
  const document = pending.panel.ownerDocument
  const active = document.activeElement
  const dialog = pending.panel.closest('[role="dialog"]')
  if (active && active !== pending.opener && active !== target
    && active !== document.body && active !== dialog) {
    pendingContentsFocus = null
    return
  }
  target.focus({ preventScroll: true })
  if (document.activeElement === target) pendingContentsFocus = null
}

watch([() => props.isCompactViewport, open], async ([compact], _previous, onCleanup) => {
  pendingContentsFocus = null
  const panel = contentsPanel.value
  const active = panel?.ownerDocument.activeElement
  if (!open.value || !panel || !active || !panel.contains(active)) return
  if (compact ? contentsOpen.value : active.matches('a[href]')) return
  const pending = { compact, panel, opener: active }
  pendingContentsFocus = pending
  onCleanup(() => { if (pendingContentsFocus === pending) pendingContentsFocus = null })
  await nextTick()
  // Collapsible may mount its links in a later flush; its menu mount completes this handoff.
  if (pendingContentsFocus === pending) restoreContentsFocus()
})

onBeforeUnmount(() => {
  if (open.value) emit('active-change', false)
})
</script>
