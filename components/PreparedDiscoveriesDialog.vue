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
        ? 'h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-h-none max-w-none sm:max-w-none'
        : 'max-h-[calc(100dvh-1rem)]',
      body: view === 'review' ? 'flex min-h-0 flex-col overflow-hidden p-3 sm:p-4' : 'min-h-0 overflow-y-auto',
      footer: 'shrink-0',
    }"
    @update:open="!$event && !busy && emit('close')"
  >
    <template #body>
      <div v-if="props.entry?.kind === 'stage'" class="grid gap-4">
        <p class="m-0 text-sm font-medium [overflow-wrap:anywhere]">{{ labelFor(props.entry.change) }}</p>
        <UFormField v-if="discoveries.length > 0 && props.entry.destination?.kind !== 'new'" label="Discovery">
          <USelectMenu
            v-model="destinationId"
            :items="destinations"
            value-key="value"
            placeholder="Choose a discovery"
            :search-input="{ placeholder: 'Filter discoveries…' }"
            class="w-full"
            :disabled="busy"
          />
        </UFormField>
        <UFormField v-if="destinationId === 'new'" label="Discovery name">
          <UInput v-model="name" class="w-full" :maxlength="maxNameLength" :disabled="busy" />
        </UFormField>
        <UFormField label="Planned visibility">
          <USelect v-model="mode" :items="visibilityItems(props.entry.change)" class="w-full" :disabled="busy" />
        </UFormField>
      </div>

      <div v-else-if="view === 'review' && selected && review" ref="viewStart" class="min-h-0 flex-1" tabindex="-1">
        <PreparedDiscoveryReview :review="review" :active="!props.suspended" :label-for="labelFor" />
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

      <div v-else class="grid gap-3" tabindex="-1" ref="viewStart" data-tutorial="discovery-list">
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
          <UButton :loading="busy" :disabled="!destinationId || (destinationId === 'new' && !name.trim())" data-tutorial="discovery-stage" @click="stage">Save change</UButton>
        </template>
        <template v-else-if="view === 'review' && selected">
          <UButton color="neutral" variant="ghost" :disabled="busy" @click="openDiscovery(selected)">Back to discovery</UButton>
          <UButton :loading="busy" :disabled="!review?.canApply" data-tutorial="discovery-apply" @click="apply">Apply discovery</UButton>
        </template>
        <template v-else-if="view === 'detail' && selected">
          <UButton color="neutral" variant="ghost" :disabled="busy" @click="showList">Back to discoveries</UButton>
          <UButton color="error" variant="ghost" :disabled="busy" @click="discard">Discard discovery</UButton>
          <UButton :loading="busy" data-tutorial="discovery-review" @click="openReview">Review player result</UButton>
        </template>
        <UButton v-else color="neutral" variant="outline" :disabled="busy" @click="emit('close')">Close</UButton>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import type { PreparedDiscoveriesEntry } from '../composables/editor-workflows/publication-types'
import type { usePreparedDiscoveryWorkflows } from '../composables/editor-workflows/usePreparedDiscoveryWorkflows'
import { currentDiscoveryChange } from '../domain/workspace-discoveries'
import type { LocalWorkspace, PreparedDiscovery, PreparedDiscoveryChange, PublicationMode } from '../domain/workspace-model'
import { maxNameLength } from '../domain/workspace-validation'
import { createDialogFocusTarget, restoreDialogFocus } from '../utils/dialog-focus'
import { publicationModes, publicationPresentation } from '../utils/publication-presentation'
import PreparedDiscoveryReview from './PreparedDiscoveryReview.vue'

type View = 'list' | 'detail' | 'review'
type VisibilityValue = PublicationMode | 'shared' | 'private'

const props = defineProps<{
  entry: PreparedDiscoveriesEntry | null
  opener: HTMLElement | SVGElement | null
  fallbackFocusTarget: HTMLElement | null
  workspace: LocalWorkspace
  commands: ReturnType<typeof usePreparedDiscoveryWorkflows>
  suspended: boolean
}>()
const emit = defineEmits<{ close: []; view: [view: View] }>()
const toast = useToast()

const { discoveries, busy } = props.commands
const view = ref<View>('list')
watch(view, current => emit('view', current), { immediate: true })
const viewStart = useTemplateRef<HTMLElement>('viewStart')
const selectedId = ref<string | null>(null)
const destinationId = ref('new')
const mode = ref<VisibilityValue>('revealed')
const name = ref('')
const filter = ref('')
const notice = ref('')
const error = ref('')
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
  const destination = entry?.kind === 'stage' ? entry.destination : undefined
  destinationId.value = destination?.kind === 'existing' ? `pending:${destination.id}` : 'new'
  name.value = ''
  filter.value = ''
  error.value = ''
  notice.value = ''
  if (entry?.kind === 'stage') mode.value = visibilityValue(entry.change)
}, { immediate: true })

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
  if (entry?.kind !== 'stage' || !destinationId.value) return
  const change = withVisibility(entry.change, mode.value)
  if (!change) return
  const destination = destinationId.value === 'new'
    ? { name: name.value }
    : { id: destinationId.value.slice('pending:'.length) }
  void run(
    props.commands.stage(destination, change),
    () => {
      emit('close')
      toast.add({ title: 'Visibility change saved', color: 'success', icon: 'i-lucide-check' })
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
