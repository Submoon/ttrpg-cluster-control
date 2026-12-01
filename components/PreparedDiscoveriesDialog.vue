<template>
  <UModal
    :open="props.entry !== null && !props.suspended"
    :title="title"
    :description="description"
    :close="false"
    :dismissible="!busy"
    :transition="false"
    :content="{ onCloseAutoFocus: restoreFocus }"
    :ui="{
      content: view === 'review'
        ? 'w-[min(96vw,72rem)] max-w-none max-h-[calc(100dvh-1rem)]'
        : 'max-h-[calc(100dvh-1rem)]',
      body: 'min-h-0 overflow-y-auto',
      footer: 'shrink-0',
    }"
    @update:open="!$event && !busy && emit('close')"
  >
    <template #body>
      <div v-if="props.entry?.kind === 'stage'" class="grid gap-4">
        <p class="m-0 text-sm font-medium [overflow-wrap:anywhere]">{{ labelFor(props.entry.change) }}</p>
        <UFormField v-if="discoveries.length > 0" label="Discovery">
          <USelect v-model="destinationId" :items="destinations" class="w-full" :disabled="busy" />
        </UFormField>
        <UFormField v-if="destinationId === 'new'" label="Discovery name">
          <UInput v-model="name" class="w-full" :maxlength="maxNameLength" :disabled="busy" />
        </UFormField>
        <UFormField label="Planned visibility">
          <USelect v-model="mode" :items="visibilityItems(props.entry.change)" class="w-full" :disabled="busy" />
        </UFormField>
      </div>

      <div v-else-if="view === 'review' && selected && review" class="grid gap-4" tabindex="-1" ref="viewStart">
        <UAlert
          v-if="review.unavailable.length"
          color="warning"
          variant="soft"
          icon="i-lucide-triangle-alert"
          :title="review.canApply ? 'Unavailable targets will be skipped' : 'There are no available targets to apply'"
        >
          <template #description>
            <ul class="m-0 list-disc pl-5">
              <li v-for="change in review.unavailable" :key="change.id">{{ labelFor(change) }}</li>
            </ul>
          </template>
        </UAlert>
        <UAlert
          v-if="review.withheldObjects.length"
          color="warning"
          variant="soft"
          icon="i-lucide-lock-keyhole"
          title="Objects still withheld by their Zones"
        >
          <template #description>
            <ul class="m-0 list-disc pl-5">
              <li v-for="object in review.withheldObjects" :key="object.id">
                {{ object.objectName }} stays withheld until {{ object.zoneName }} is Revealed.
              </li>
            </ul>
          </template>
        </UAlert>
        <UAlert
          v-if="review.withheldRoutes.length"
          color="warning"
          variant="soft"
          icon="i-lucide-lock-keyhole"
          title="Shared Jump Routes still withheld"
        >
          <template #description>
            <ul class="m-0 list-disc pl-5">
              <li v-for="route in review.withheldRoutes" :key="route.id">
                {{ route.routeName }} stays withheld because
                <template v-if="route.hiddenZoneNames.length === 1">{{ route.hiddenZoneNames[0] }} is Hidden.</template>
                <template v-else>both {{ route.hiddenZoneNames.join(' and ') }} are Hidden.</template>
              </li>
            </ul>
          </template>
        </UAlert>
        <UAlert
          v-if="review.unchangedSettings.length"
          color="neutral"
          variant="soft"
          title="Targets already using their planned settings"
        >
          <template #description>
            <ul class="m-0 list-disc pl-5">
              <li v-for="change in review.unchangedSettings" :key="change.id">{{ labelFor(change) }}</li>
            </ul>
          </template>
        </UAlert>
        <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
          <PlayerDocumentView
            :document="review.document"
            :active="!props.suspended"
            hide-image-exports
            aria-label="Proposed player view"
            heading-level="h2"
          />
          <div class="grid min-w-0 gap-4">
            <PlayerDiscoveryDifferences title="Changes to the current player view" :differences="review.differences" />
            <PlayerDiscoveryDifferences
              v-if="review.sinceLastLink"
              title="Changes since the last generated link"
              :differences="review.sinceLastLink"
            />
          </div>
        </div>
      </div>

      <div v-else-if="view === 'detail' && selected" class="grid gap-4" tabindex="-1" ref="viewStart">
        <form class="flex flex-wrap items-end gap-2" @submit.prevent="rename">
          <UFormField label="Discovery name" class="min-w-0 flex-1">
            <UInput v-model="name" class="w-full" :maxlength="maxNameLength" :disabled="busy" />
          </UFormField>
          <UButton type="submit" color="neutral" variant="outline" :disabled="busy || !name.trim() || name.trim() === selected.name">
            Rename
          </UButton>
        </form>
        <section aria-label="Planned visibility changes" class="grid gap-2">
          <h3 class="m-0 text-base font-semibold">Planned visibility changes</h3>
          <p v-if="selected.changes.length === 0" class="m-0 text-sm text-muted">Add a change from a Zone, object, or Jump Route.</p>
          <ul v-else class="m-0 grid list-none gap-2 p-0">
            <li
              v-for="change in selected.changes"
              :key="change.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-default px-3 py-2"
            >
              <span class="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">
                {{ labelFor(change) }}
                <span v-if="!currentDiscoveryChange(props.workspace, change)" class="block text-xs text-warning">Unavailable</span>
              </span>
              <USelect
                :model-value="visibilityValue(change)"
                :aria-label="`Planned visibility for ${labelFor(change)}`"
                :items="visibilityItems(change)"
                :disabled="busy || !currentDiscoveryChange(props.workspace, change)"
                @update:model-value="adjust(change, $event)"
              />
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                :aria-label="`Remove change for ${labelFor(change)}`"
                :disabled="busy"
                @click="remove(change)"
              />
            </li>
          </ul>
        </section>
      </div>

      <div v-else class="grid gap-3" tabindex="-1" ref="viewStart">
        <p v-if="discoveries.length === 0" class="m-0 text-sm text-muted">No prepared discoveries. Add a change from a Zone, object, or Jump Route.</p>
        <template v-else>
          <UInput v-model="filter" icon="i-lucide-search" aria-label="Find a discovery" placeholder="Find a discovery" />
          <ul v-if="filtered.length" class="m-0 grid list-none gap-1 p-0">
            <li v-for="discovery in filtered" :key="discovery.id">
              <UButton
                block
                color="neutral"
                variant="outline"
                trailing-icon="i-lucide-chevron-right"
                class="justify-between text-left [overflow-wrap:anywhere]"
                @click="openDiscovery(discovery)"
              >{{ discovery.name }}</UButton>
            </li>
          </ul>
          <p v-else class="m-0 text-sm text-muted">No discoveries match your search.</p>
        </template>
      </div>
      <p v-if="error" class="feedback error-text mb-0" role="alert">{{ error }}</p>
      <p v-else-if="notice" class="mb-0 text-sm text-success" role="status">{{ notice }}</p>
    </template>

    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <template v-if="props.entry?.kind === 'stage'">
          <UButton color="neutral" variant="ghost" :disabled="busy" @click="emit('close')">Close</UButton>
          <UButton :loading="busy" :disabled="(destinationId === 'new' && !name.trim()) || saved" @click="stage">Save change</UButton>
        </template>
        <template v-else-if="view === 'review' && selected">
          <UButton color="neutral" variant="ghost" :disabled="busy" @click="openDiscovery(selected)">Back to discovery</UButton>
          <UButton :loading="busy" :disabled="!review?.canApply" @click="apply">Apply discovery</UButton>
        </template>
        <template v-else-if="view === 'detail' && selected">
          <UButton color="neutral" variant="ghost" :disabled="busy" @click="showList">Back to discoveries</UButton>
          <UButton color="error" variant="ghost" :disabled="busy" @click="discard">Discard discovery</UButton>
          <UButton :loading="busy" @click="openReview">Review player result</UButton>
        </template>
        <UButton v-else color="neutral" variant="outline" :disabled="busy" @click="emit('close')">Close</UButton>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import type { usePreparedDiscoveryWorkflows } from '../composables/editor-workflows/usePreparedDiscoveryWorkflows'
import { currentDiscoveryChange } from '../domain/workspace-discoveries'
import type { LocalWorkspace, PreparedDiscovery, PreparedDiscoveryChange, PublicationMode } from '../domain/workspace-model'
import { maxNameLength } from '../domain/workspace-validation'
import { createDialogFocusTarget, restoreDialogFocus } from '../utils/dialog-focus'
import { publicationModes, publicationPresentation } from '../utils/publication-presentation'
import PlayerDiscoveryDifferences from './PlayerDiscoveryDifferences.vue'
import PlayerDocumentView from './PlayerDocumentView.vue'

type Entry = { kind: 'list' } | { kind: 'stage'; change: PreparedDiscoveryChange }
type View = 'list' | 'detail' | 'review'
type VisibilityValue = PublicationMode | 'shared' | 'private'

const props = defineProps<{
  entry: Entry | null
  opener: HTMLElement | SVGElement | null
  fallbackFocusTarget: HTMLElement | null
  workspace: LocalWorkspace
  commands: ReturnType<typeof usePreparedDiscoveryWorkflows>
  suspended: boolean
}>()
const emit = defineEmits<{ close: [] }>()

const { discoveries, busy } = props.commands
const view = ref<View>('list')
const viewStart = useTemplateRef<HTMLElement>('viewStart')
const selectedId = ref<string | null>(null)
const destinationId = ref('new')
const mode = ref<VisibilityValue>('revealed')
const name = ref('')
const filter = ref('')
const notice = ref('')
const error = ref('')
const saved = ref(false)
const selected = computed(() => discoveries.value.find(discovery => discovery.id === selectedId.value))
const review = computed(() => view.value === 'review' && selected.value ? props.commands.review(selected.value.id) : null)
const destinations = computed(() => [
  { label: 'New discovery', value: 'new' },
  ...discoveries.value.map(discovery => ({ label: discovery.name, value: `pending:${discovery.id}` })),
])
const publicationItems = publicationModes.map(value => ({ value, label: publicationPresentation(value).label }))
const routeSharingItems = [
  { value: 'private' as const, label: 'Private' },
  { value: 'shared' as const, label: 'Shared with players' },
]
const filtered = computed(() => discoveries.value.filter(discovery =>
  discovery.name.toLowerCase().includes(filter.value.trim().toLowerCase())))
const title = computed(() => props.entry?.kind === 'stage' ? 'Add to discovery'
  : view.value === 'review' && selected.value ? `Review ${selected.value.name}` : 'Prepared discoveries')
const description = computed(() => props.entry?.kind === 'stage' ? 'Save a visibility change for later.'
  : view.value === 'review' ? 'Review what players would see after applying this discovery.'
  : 'Manage pending changes to player visibility.')

watch(() => props.entry, (entry) => {
  view.value = 'list'
  selectedId.value = null
  destinationId.value = 'new'
  name.value = ''
  filter.value = ''
  saved.value = false
  error.value = ''
  notice.value = ''
  if (entry?.kind === 'stage') mode.value = visibilityValue(entry.change)
}, { immediate: true })
watch([destinationId, mode, name], () => { saved.value = false })

function restoreFocus(event: Event): void {
  event.preventDefault()
  if (props.suspended || props.entry) return
  const opener = props.opener
  void nextTick(() => {
    if (props.entry || props.suspended) return
    restoreDialogFocus(createDialogFocusTarget(opener), createDialogFocusTarget(props.fallbackFocusTarget))
  })
}

function switchView(next: View): void {
  view.value = next
  error.value = ''
  notice.value = ''
  void nextTick(() => viewStart.value?.focus({ preventScroll: true }))
}

function showList(): void {
  selectedId.value = null
  switchView('list')
}

function openDiscovery(discovery: PreparedDiscovery): void {
  selectedId.value = discovery.id
  name.value = discovery.name
  switchView('detail')
}

async function openReview(): Promise<void> {
  const entry = props.entry
  const id = selectedId.value
  const isCurrent = () => props.entry === entry && selectedId.value === id && view.value === 'detail'
  if (id && await props.commands.beginReview(id, isCurrent) && isCurrent()) switchView('review')
}

function visibilityItems(change: PreparedDiscoveryChange): { value: VisibilityValue; label: string }[] {
  return change.kind === 'route' ? routeSharingItems : publicationItems
}

function visibilityValue(change: PreparedDiscoveryChange): VisibilityValue {
  return change.kind === 'route' ? (change.playerShared ? 'shared' : 'private') : change.publication
}

function withVisibility(change: PreparedDiscoveryChange, value: VisibilityValue): PreparedDiscoveryChange | null {
  if (change.kind === 'route') {
    return value === 'shared' || value === 'private' ? { ...change, playerShared: value === 'shared' } : null
  }
  return value === 'shared' || value === 'private' ? null : { ...change, publication: value }
}

function labelFor(change: PreparedDiscoveryChange): string {
  const kindLabels = { zone: 'Zone', object: 'object', route: 'Jump Route' }
  return currentDiscoveryChange(props.workspace, change)?.targetLabel
    ?? change.targetLabel
    ?? `Unavailable ${kindLabels[change.kind]}`
}

type Action = ReturnType<typeof props.commands.apply>

async function run(action: Action, complete: () => void): Promise<void> {
  const submittedEntry = props.entry
  error.value = ''
  notice.value = ''
  const result = await action
  if (props.entry !== submittedEntry) return
  if (result.status === 'rejected') error.value = result.message
  else complete()
}

function stage(): void {
  const entry = props.entry
  if (entry?.kind !== 'stage') return
  const change = withVisibility(entry.change, mode.value)
  if (!change) return
  const destination = destinationId.value === 'new'
    ? { name: name.value }
    : { id: destinationId.value.slice('pending:'.length) }
  void run(
    props.commands.stage(destination, change),
    () => {
      saved.value = true
      notice.value = 'Visibility change saved.'
    },
  )
}

function rename(): void {
  if (!selected.value) return
  void run(props.commands.rename(selected.value.id, name.value), () => {
    name.value = selected.value?.name ?? ''
    notice.value = 'Discovery renamed.'
  })
}

function remove(change: PreparedDiscoveryChange): void {
  if (!selected.value) return
  void run(props.commands.removeChange(selected.value.id, change.id), () => { notice.value = 'Planned change removed.' })
}

function adjust(change: PreparedDiscoveryChange, value: VisibilityValue): void {
  const planned = withVisibility(change, value)
  if (!selected.value || !planned) return
  void run(props.commands.stage({ id: selected.value.id }, planned), () => {
    notice.value = 'Planned visibility updated.'
  })
}

function discard(): void {
  if (!selected.value) return
  void run(props.commands.discard(selected.value.id), () => {
    showList()
    notice.value = 'Discovery discarded.'
  })
}

function apply(): void {
  if (!selected.value || !review.value?.canApply) return
  const entry = props.entry
  const id = selected.value.id
  void run(props.commands.apply(id, () => props.entry === entry && selectedId.value === id && view.value === 'review'), () => {
    showList()
    notice.value = 'Discovery applied.'
  })
}
</script>
